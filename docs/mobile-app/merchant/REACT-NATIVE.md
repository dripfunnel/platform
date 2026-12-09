# mobile-app/merchant: React Native with Expo

The technology decisions for the merchant mobile app, which is the merchant portal as a native
iOS and Android app in each partner's look:

- why React Native, and why Expo rather than bare React Native;
- why it shares no code with the web apps;
- how it signs in, how it formats money and dates, and which Expo SDK it runs on.

How builds, partners and store accounts work is in
[BUILDS-AND-STORE-ACCOUNTS.md](BUILDS-AND-STORE-ACCOUNTS.md).

**Status: the project is set up (#496), its foundations are built (#497: the API client, formatting on Hermes, messages and the partner's look) and so are getting in and My profile (#498), the shell (#499), Products (#500), Collections (#501) and Import & export (#505).** The other screens are placeholders. The Hermes check has passed on Android; iOS is still to run (§6).

Last updated: 2026-12-10 (Continue with Google with no account starts a sign-up at the store step, §5.1). Before: 2026-11-16 (#1509: built, the two-step screen and My profile's phone set-up say where the code went and offer "Send again on WhatsApp" and "Send by SMS instead" after 20 seconds, §5.1). Before: 2026-11-16 (a 2-factor code arrives by WhatsApp first; "Send by SMS instead" comes on #1509, §5.1). Before: 2026-11-02 (#1008: no Owner is held at `enrol`, §sign-in). Before: 2026-10-23 (#853: the foundations move to `@dripfunnel/mobile-shared`, §1–§2, §6). Before: 2026-10-16 (#505: the status line names Import & export). Before: 2026-10-15 (#501: the status line names Collections). Before: 2026-10-14 (#500: the status line names the shell and Products). Before: 2026-10-13 (#498: what the app's sign-in does, §5.1). Before: 2026-10-13 (#497: the Hermes check's result and the polyfills the app loads, §6). Before: 2026-10-12 (#496: the app's project exists at `apps/ui/mobile-app/merchant`). Before: 2026-10-09 (#493: no shared code with the SPAs).

---

## 1. Decisions

| Decision | Rejected | Why |
|---|---|---|
| **React Native with Expo** for the merchant mobile app (decided 2026-10-08) | Flutter; bare React Native without a framework; separate native apps (Swift and Kotlin); the web portal wrapped in a web view | Same language, React and toolchain as the rest of the platform, typed from the same `apps/api/schema/` (§2). React Native's own docs recommend a framework and name Expo, and Expo turns "one build per partner" into configuration instead of native file edits (§3). Flutter's strengths matter little for a portal of forms, lists and dashboards (§4). |
| **The app signs in with the portal's own session, carried as a bearer token** (decided 2026-10-08, §5) | Keeping the portal's cookie in the app | The app would have to fake `Origin` on every write to pass the CSRF check, and the cookie would sit outside the phone's secure storage. A token in secure storage, on the same `user_session` row, changes nothing else about sessions. |
| **Hermes, with FormatJS polyfills filling the gaps in its `Intl`** (decided 2026-10-08, §6) | Switching to JavaScriptCore; writing the apps' formatting on a date or number library | Hermes is React Native's and Expo's default engine. FormatJS is pure JavaScript, works the same on Android and iOS, and replaces only what Hermes lacks, so the shared `format/` (`@dripfunnel/mobile-shared`) is written on standard `Intl`. |
| **No shared code with the SPAs.** The app imports nothing from `apps/ui/shared` (`@dripfunnel/shared`) or `apps/ui/store`. Its API client, formatting, messages and validation are typed only from `apps/api/schema/`, and nothing moves into `shared/` for it (decided 2026-10-09, §2). The mobile apps share `@dripfunnel/mobile-shared` among themselves (#853, §2) | Reusing `@dripfunnel/shared` and moving code from `apps/ui/store` into `shared/` | Decided on #493. The cost is that the app writes and keeps its own versions of those parts (§2). |
| **Start on the current Expo SDK; take patch updates on a schedule, and a new SDK only when it improves the app** (decided 2026-10-08, §3) | Following every new SDK as it ships | Every new Expo SDK can break things; patch updates within an SDK don't. A new SDK is worth that work only for a real gain, such as performance. |
| **The app lives in this repo**, at `apps/ui/mobile-app/merchant`, inside the pnpm workspace and the turbo gates | A separate mobile repo | One repo is the platform's rule (ARCHITECTURE.md §1): a change can go from the GraphQL schema to the mobile screen in one pull request. The pull request that scaffolds the app adds it to ARCHITECTURE.md §1–§3. The `dev` and `prod` pipelines don't deploy it; its builds and submissions are manual ([BUILDS-AND-STORE-ACCOUNTS.md](BUILDS-AND-STORE-ACCOUNTS.md) §2). |

---

## 2. Nothing is reused from the SPAs

The app shares no code with the SPAs (decided 2026-10-09, §1). It imports nothing from
`@dripfunnel/shared` or `apps/ui/store`, and nothing moves into `apps/ui/shared/` for it.

**The mobile apps share `@dripfunnel/mobile-shared`** (`apps/ui/mobile-app/shared`, built in #853;
../README.md §2): the API client (`graphql/`), formatting (`format/`), the Intl polyfills (`intl/`),
the theme tokens and provider (`theme/`) and the secure-storage helpers (`storage/`). The app passes in
what differs: the host and the path `/api/`, the sign-out path, the brand's theme overrides and how its
saved last store is read. ESLint lets a mobile app import only this package, and the package import no app.

The app writes its own:

- **session and API wiring** (`src/graphql/`, `src/session/`): the partner's host from the build, the
  acting store and supplier, and the bearer token (§5), over the shared client and storage;
- **auth**: the session from the bearer token (§5);
- **validation** (zod) and **messages** (`messages/`);
- **brand loading**: the brand query turned into a React Native theme, with values that match the
  `--df-*` tokens.

Its only link to the rest of the repo is its types, generated from `apps/api/schema/`
(ARCHITECTURE.md §3).

---

## 3. Why Expo

- **Per-partner builds from configuration.** `app.config.ts` reads the partner's portal domain,
  app name, bundle id, icon and splash at build time, and each partner is a build profile
  ([BUILDS-AND-STORE-ACCOUNTS.md](BUILDS-AND-STORE-ACCOUNTS.md) §2).
- **Builds and submits to many store accounts.** EAS Build and EAS Submit keep each partner's
  signing credentials and store keys separate.
- **Over-the-air fixes.** EAS Update can push a JavaScript fix to every partner's app without a
  store release. Apple allows this only when the update doesn't change the app's primary purpose
  (App Review Guideline 2.5.2), so new features still go through review.
- **No Mac needed.** iOS builds run in EAS's cloud, so the team can build and ship from Windows.

**Why Expo instead of bare React Native** (decided 2026-10-08):

React Native's own documentation recommends a framework, and names Expo
([reactnative.dev, "Get started"](https://reactnative.dev/docs/environment-setup), checked
2026-10-08):

> "most developers benefit from using a React Native Framework like Expo. Expo provides features
> like file-based routing, high-quality universal libraries, and the ability to write plugins
> that modify native code without having to manage native files."

Without a framework, the same page warns, "you'll either have to write your own solutions to
implement core features, or you'll have to piece together a collection of pre-existing
libraries to create a skeleton of a Framework." It recommends that path only for apps with
unusual constraints.

Expo is made by a third party (Expo, open source), not by the React Native team. That is what
the React Native team recommends, and it matters more for us than for most apps:

| Need | Bare React Native | Expo |
|---|---|---|
| **One build per partner** | The `ios/` and `android/` folders are committed and edited by hand in Xcode and Gradle. A partner's bundle id, name and icon mean native file changes per partner. | The native folders are generated from `app.config.ts` at build time. A partner is an env file, not native edits (CONFIGURATION.md). |
| **iOS builds from Windows** | Needs a Mac with Xcode, or our own macOS CI | EAS Build in the cloud |
| **Submitting to each partner's store accounts** | Our own fastlane scripts per partner | EAS Submit with per-partner credentials |
| **Over-the-air fixes** | Microsoft's CodePush was retired with App Center in 2025, so we would run our own | EAS Update, one channel per partner |
| **Navigation, secure storage, splash, localisation** | Choose, wire and upgrade each library ourselves | Expo Router and Expo's maintained modules, tested together per SDK |
| **Upgrading React Native** | By hand, through native diffs | One Expo SDK at a time, with an upgrade guide (see below) |

**Not a lock-in.** Custom native code is still possible through config plugins and development
builds. If we ever left Expo, `expo prebuild` writes out the native folders and the app carries
on as bare React Native.

**What it costs.** EAS's cloud services have a free tier with limits and paid plans above it.
Many partners and manual builds may need a paid plan; check the build count against the plan
before a busy release.

**SDK version and upgrades** (decided 2026-10-08):

- The app starts on the **current Expo SDK when it is scaffolded**: SDK 57 (`expo@57.0.27`) on
  2026-10-08. The version is pinned in the app's `package.json`.
- Every Expo SDK is its own major version (55, 56, 57…), tied to one React Native version.
  Updates within an SDK (57.0.x) are patches without breaking changes, and they are **taken on a
  schedule**.
- A **new SDK** can carry breaking changes. It is **not taken by default**, only when it improves
  the app, for example its performance. The upgrade is then its own card.
- **The stores can force a new SDK.** Google Play requires apps to target a recent Android API
  level every year, and Apple requires builds made with a recent Xcode and iOS SDK. An old Expo
  SDK can't meet those, and the stores then refuse updates to the app. Watch both deadlines and
  plan the new-SDK card before they arrive.

---

## 4. Why not the alternatives

| Alternative | What it would cost |
|---|---|
| **Flutter** | A second language (Dart) and a toolchain outside pnpm and turbo. GraphQL types regenerated with Dart codegen. Over-the-air updates only through a paid third party, and iOS builds need macOS CI. In return: smoother animations and pixel-identical rendering, which a merchant portal barely needs. |
| **Separate native apps (Swift, Kotlin)** | Two more codebases and two more languages, with every screen built three times. |
| **The web portal in a web view** | It feels like a website, gets no real native features (push, camera for barcodes), and risks rejection under App Review Guideline 4.2 (minimum functionality). The portal's cookie sessions don't carry into the app either. |

---

## 5. Native sign-in (decided 2026-10-08)

Portal sessions are `__Host-` cookies with an `Origin` check on every mutation (ACCESS.md §4).
A native app sends no `Origin` and keeps cookies outside the phone's secure storage, so the app
gets the **same session as a bearer token**:

- Sign-in, 2-factor, invitations and reset use the existing Store API routes on
  `https://<portal host>/api/`. The session comes back in the response body only to a request
  with **no `Origin` header and no session cookie**, which is what the app sends. Browsers
  always send `Origin` on a POST, so no web page can get a token, and no flag or header lets a
  client ask for one. These routes keep the sign-in rate limits. The rule lives in ACCESS.md §4.
- It is the same `user_session` row, so everything else in ACCESS.md §4 holds unchanged: the
  idle and absolute bounds, "Remember me", 2-factor, the store chooser, `X-Store` and
  `X-Supplier`, sign-out, "where you're signed in", a password change ending other sessions,
  and a session working only on its own partner's host.
- The app keeps the token in the phone's secure storage (Keychain or Keystore, through Expo
  SecureStore) and sends it as `Authorization: Bearer <token>`. It is never logged or shown.
- A request authenticated by a bearer token skips the `Origin` check, because a browser never
  attaches that header on its own, so there is nothing to forge. Cookie requests keep the check.
- **A bearer token is accepted only on a request with no session cookie**; a request carrying
  both is refused. The rule lives in ACCESS.md §4.
- No new table, endpoint or screen: the change is in the sign-in response and in how the API
  reads a session.

Only the screens that call the Store API wait for this to be built; the project setup and
loading the partner's look don't.

### 5.1 Built in #498

- **No cookie, ever.** Every call is made with `credentials: 'omit'` and no `Origin`, so the API answers a
  sign-in with the session as `token` in the body. A password opens a *pending* session when the person has a
  second factor or an Owner has none yet; the pending token is held in memory only, so an app that is killed
  there wakes up signed out.
- **The 2-factor code arrives by WhatsApp first** while the partner's WhatsApp is on (decided 2026-11-16, ACCESS.md §4;
  #1506). Built on #1509, as the web portal's (#1507): the two-step screen and My profile's phone set-up say where the
  code went ("We sent a code to WhatsApp on •••• 1234", "Sent by SMS to •••• 1234", never the number) and, after
  **20 seconds**, offer **Send again on WhatsApp** and, only while the answer's `codeChannels.sms` is open, **Send by
  SMS instead**. The countdown is not read out each second: its start and its end are announced once each, queued
  behind what a screen reader is saying. `TOO_SOON` waits the `seconds` the API gives; `CHANNEL_OFF` drops that link
  and says to use the other, or, with neither left, a backup code (sign-in) or the authenticator app (My profile); no
  answer says to check the connection and keeps the links. A resend in My profile sends the password again, as every
  start needs it. With neither channel open for the person's number, My profile offers only the authenticator app,
  and a phone-method person reads that phone codes are paused. With the partner's WhatsApp and SMS both off the
  server answers `done` for a phone-method person, so the app opens the session as for no 2-factor. The set-up a
  team requiring 2-factor holds people at (`EnrolScreen`) is unchanged (#1509: that requirement isn't built).
- **Where the token lives.** Only a full session is saved, with the last store, in Expo SecureStore
  (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), keyed by the portal host. Sign-out and an answer of `UNAUTHENTICATED` wipe
  both. If the keystore fails or gives no answer in 5 s, the app treats that as no saved session and a failed
  save lasts until the app closes (seen on the Android emulator, whose keystore reports errors). A sign-out
  that cannot remove the token tries twice, then marks the device signed out in AsyncStorage, so the next start
  does not use the token it left behind and tries the removal again; a new sign-in replaces it and clears the mark.
- **After the password:** `done` opens the session; `second-factor` asks for the code (an authenticator app's,
  or one sent to the phone as the step opens), a backup code stands in for it; `enrol` holds a session at set-up by text
  message, then shows the ten backup codes once before the session opens; no Owner is held there since #1008
  (2-factor is optional), so it serves only a team that requires it (ACCESS.md §14.4).
- **The stores.** `myStores` after sign-in: none is refused ("This account doesn't belong to a store here"),
  one opens directly, several show the chooser with the last store first. This is read at every start, so a person
  in several stores sees the chooser each time, as ARCHITECTURE.md §4 step 5 says. A last store that is no longer
  held shows "its owner removed you".
- **Forgot password** asks for the email and says "check your email"; the link in it opens the web portal in the
  browser, where the new password is chosen, and the person then signs in here. Sign-up by email and password is
  not in the app.
  **Continue with Google** is on Sign in only (built on #1048): Google's native sign-in gives an ID token for the
  partner's web client, which `/api/auth/google/token` turns into a session (ACCESS.md §2), while the partner's
  Google sign-in is on and the build has its client IDs (CONFIGURATION.md §2). For an address with no account it
  starts a Google sign-up instead (decided 2026-12-10): PortalAuth su3 (store name, web address, country), then su4
  (the number's code) while the partner's WhatsApp is on, then "Setting up" while the API makes the store, and the
  Owner's session opens (`features/auth/SignUpScreen.tsx`, the sign-up token held in memory only, as a half-open
  sign-in's is). The prototype's "Create a store" link and "Create another store" stay out.
- **The prototype's expired-session message** says "after 12 hours without activity"; the idle limit is 2 hours
  (ACCESS.md §4), so the app says "after a while without activity".
- **Left out, each for a reason:** My profile's Appearance (light or dark: the app stays light until a card adds
  it), "Contact support" on the locked and backup-code screens (it needs the partner's support contact from the
  brand query), "My activity", and the toast that says how many backup codes are left (the app has no toasts until
  the shell, #499; the count shows in My profile).

---

## 6. Formatting on Hermes (decided 2026-10-08)

Hermes builds `Intl` on the phone's own APIs, not the full ICU library browsers have, so parts
of the app's formatting (`apps/ui/mobile-app/shared/format/`) could fail or come out differently: `Intl.PluralRules` and
`Intl.ListFormat` have been missing, `NumberFormat`'s `unit` style is partial, and
`timeZoneName` may differ.

- **The app keeps Hermes and fills the gaps with FormatJS.** FormatJS is pure JavaScript, so it
  runs the same on Android and iOS with no native code or Expo config.
- At startup, before anything formats, the app imports each FormatJS polyfill first thing in
  `app/_layout.tsx` (`apps/ui/mobile-app/shared/intl/`). Each `polyfill.js` replaces its `Intl` member only where its own
  `shouldPolyfill` check says the engine lacks it, so only what Hermes lacks is replaced. Locale data
  is loaded only for the languages the portal ships (English), and registers only for a polyfill that
  is active.
- `@formatjs/intl-datetimeformat` and its time-zone data are added only if the zone names fail
  the check below. They did not (§6.1), so it is not installed.
- **The check:** #497 runs the inputs from the `shared/format/` tests on
  Hermes on iOS and on Android and compares the output with the expected strings. Tests on Node don't prove
  Hermes. Currency digits in money formatting matter most: money is stored in minor units, so a
  wrong digit count stores a wrong price.

### 6.1 The check's result (#497)

How to run it: start the app in a development build or Expo Go (`pnpm dev:mobile`) and open
`/hermes-check`, which exists only in development builds. It runs every input in
`shared/format/cases.ts` on the phone, shows each match or difference, and prints a report (lines starting
`HERMES_CHECK`) to the log. The same inputs run on Node in the Jest tests.

| Where | Engine | Inputs matching | FormatJS installed | Date |
|---|---|---|---|---|
| Android emulator (Pixel 7, API 34), Expo Go | Hermes for RN 0.86.2 | **24 of 24**, every currency-digit case included (INR 2, USD 2, JPY 0, KWD 3) | `locale`, `pluralrules`, `numberformat`, `listformat` | 2026-10-13 |
| iOS | | **Not run yet.** It needs a Mac simulator or an iPhone through an EAS development build; none was available. Run `/hermes-check` there and paste its output on #497 | | |

What Hermes on Android needed: **`Intl.PluralRules`, `Intl.ListFormat`, `Intl.NumberFormat` and
`Intl.Locale` came from FormatJS**; `Intl.getCanonicalLocales` and `Intl.DateTimeFormat` are Hermes' own.
Time-zone names ("GMT+5:30", "EDT", "GMT+1") matched without `@formatjs/intl-datetimeformat`, so it is not
installed. Locale data is for English only: a regional locale such as `en-IN` would need its own data
file (for example `locale-data/en-IN.js`) when one ships.
