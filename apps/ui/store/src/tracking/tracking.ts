// Ad attribution and GTM on www.shopevy.com only (#1986, docs/ui/store/README.md §6).

const trackedHost = 'www.shopevy.com'
const collectorSrc = 'https://funnel-collect.dripfunnel-dev.workers.dev/s.js'
const collectorKey = 'pk_gQcRGkglZTWEr8XS'
const gtmSrc = 'https://www.googletagmanager.com/gtm.js?id=GTM-MFMTTRCQ'
const choiceKey = 'df-tracking'
const staffKey = 'df-untracked'
const indianTimeZones = ['Asia/Kolkata', 'Asia/Calcutta']

export type Choice = 'granted' | 'denied'
/** off: never on this tab; on: load now; ask: wait for the consent bar. */
export type Decision = 'off' | 'on' | 'ask'

export type Visit = { hostname: string; pathname: string; timeZone: string; choice: Choice | null; staffTab: boolean }

const isStaffEntry = (pathname: string) => /^\/(support|impersonate)\//.test(pathname)

/** India is granted by default; elsewhere the visitor chooses. Staff tabs are never tracked. */
export const decide = (visit: Visit): Decision => {
  if (visit.hostname !== trackedHost || visit.staffTab || isStaffEntry(visit.pathname)) return 'off'
  if (visit.choice) return visit.choice === 'granted' ? 'on' : 'off'
  return indianTimeZones.includes(visit.timeZone) ? 'on' : 'ask'
}

const read = (storage: () => Storage, key: string): string | null => {
  try {
    return storage().getItem(key)
  } catch {
    return null
  }
}
const write = (storage: () => Storage, key: string, value: string) => {
  try {
    storage().setItem(key, value)
  } catch {
    // A blocked store only means the bar asks again next visit.
  }
}

const savedChoice = (): Choice | null => {
  const saved = read(() => localStorage, choiceKey)
  return saved === 'granted' || saved === 'denied' ? saved : null
}

export const currentVisit = (): Visit => ({
  hostname: location.hostname,
  pathname: location.pathname,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  choice: savedChoice(),
  staffTab: read(() => sessionStorage, staffKey) === '1',
})

type Queued = [string, unknown[]]
type Stub = { q: Queued[] } & Record<'identify' | 'track' | 'consent', (...args: unknown[]) => void>
type TrackingWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }

/** s.js replays funnel.q on load, so calls made before it arrives aren't lost. */
const installStub = () => {
  if (window.funnel) return
  const q: Queued[] = []
  const queue = (name: string) => (...args: unknown[]) => void q.push([name, args])
  const stub: Stub = { q, identify: queue('identify'), track: queue('track'), consent: queue('consent') }
  window.funnel = stub
}

const addScript = (src: string, data: Record<string, string> = {}) => {
  const script = document.createElement('script')
  script.async = true
  script.src = src
  Object.assign(script.dataset, data)
  document.head.appendChild(script)
}

let loaded = false
const loadScripts = () => {
  if (loaded) return
  loaded = true
  installStub()
  addScript(collectorSrc, { key: collectorKey, consent: 'granted' })
  const w = window as TrackingWindow
  const layer = (w.dataLayer ??= [])
  layer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  w.gtag = (...args: unknown[]) => void layer.push(args)
  w.gtag('js', new Date())
  addScript(gtmSrc)
}

/** Run once before the app renders; returns whether the consent bar should show. */
export const startTracking = (visit: Visit = currentVisit()): Decision => {
  if (isStaffEntry(visit.pathname)) write(() => sessionStorage, staffKey, '1')
  const decision = decide(visit)
  if (decision === 'on') loadScripts()
  return decision
}

const consentModes = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'] as const

/** Loaded scripts can't be unloaded: a change of mind reaches the collector and GTM's consent mode instead. */
export const chooseTracking = (choice: Choice) => {
  write(() => localStorage, choiceKey, choice)
  if (!loaded) {
    if (choice === 'granted') loadScripts()
    return
  }
  window.funnel?.consent(choice)
  ;(window as TrackingWindow).gtag?.('consent', 'update', Object.fromEntries(consentModes.map((mode) => [mode, choice])))
}

/** What the app itself sends: nothing once the visitor has said no, even with the collector still on the page. */
const funnelIfAllowed = () => (savedChoice() === 'denied' ? undefined : window.funnel)

/** Whether this tab may offer the choice at all: the tracked host, never a staff tab. */
export const offersChoice = (visit: Visit = currentVisit()) => visit.hostname === trackedHost && !visit.staffTab && !isStaffEntry(visit.pathname)

/** The choice in force: the saved one, else India's default (decide). */
export const choiceInForce = (visit: Visit = currentVisit()): Choice | null => visit.choice ?? (decide(visit) === 'on' ? 'granted' : null)

let identified = ''
/** Sent again only when the person, email or plan changes; the shell's loader runs on every navigation. */
export const identifyOnce = (id: string, email: string, plan: string | undefined) => {
  const key = [id, email, plan ?? ''].join('\n')
  const funnel = funnelIfAllowed()
  if (!funnel || key === identified) return
  identified = key
  funnel.identify(id, plan ? { email, plan } : { email })
}

export const trackSignup = () => funnelIfAllowed()?.track('signup')

/** The funnel's Activated stage (#1986): a user's first new product, sent once per user. */
export const trackActivated = (userId: string) => {
  const key = `df-activated:${userId}`
  const funnel = funnelIfAllowed()
  if (!funnel || read(() => localStorage, key)) return
  funnel.track('activated', { feature: 'first_product' })
  write(() => localStorage, key, '1')
}

export const resetTrackingForTests = () => {
  loaded = false
  identified = ''
}
