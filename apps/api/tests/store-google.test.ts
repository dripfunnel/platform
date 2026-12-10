import { graphql, type GraphQLSchema } from 'graphql'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { platformSchema } from '#apis/platform/schema'
import type { StoreContext } from '#apis/store/access'
import { handleStoreAuth } from '#apis/store/auth'
import { handleStoreGoogle, type StoreGoogleDeps } from '#apis/store/google'
import { storeSchema } from '#apis/store/schema'
import { SignInFailed } from '#auth/oidc'
import { partnerContextOf, type PartnerCaller } from '#auth/partnerCaller'
import type { PartnerRole } from '#auth/partnerPermissions'
import { hashPassword } from '#auth/password'
import { secretBox, type SecretBox } from '#auth/secretBox'
import { resolveStoreStanding } from '#auth/storeCaller'
import type { GoogleClaims, GoogleSignIn } from '#integrations/google/provider'
import { selectGoogleSignIn } from '#db/scoped/googleSignIn'
import { withScope } from '#db/scoped/index'
import { activityLog } from '#saas/activity/index'
import { createGoogleSignInService } from '#saas/googleSignIn/index'
import { testCodeChannels } from './support/codeChannels'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// Card #1046: each partner's own Google client, set on Integrations, and "Continue with Google" on its portal host.

let db: TestDatabase
let t: Tenants
let secrets: SecretBox
const now = new Date('2026-10-30T09:00:00Z')
const host = 'store.partner-a.example'
const hostB = 'store.partner-b.example'
// Built, not written out: GitHub's push protection reads a literal in Google's shape as a leaked credential.
const googleClient = (prefix: string) => [prefix, 'apps', 'googleusercontent', 'com'].join('.')
const clientA = googleClient('111-a')
const clientB = googleClient('222-b')
const secretA = ['GOCSPX', 'a'.repeat(28)].join('-')
const facts = { requestId: 'r', ip: '203.0.113.9', userAgent: 'test' }

/** Google, as far as the routes can tell: codes and ID tokens stand for claims, each for one client. */
const codes = new Map<string, { claims: GoogleClaims; clientId: string }>()
const exchanged: { clientSecret: string; codeVerifier: string; redirectUri: string }[] = []
const google: GoogleSignIn = {
  authorizeUrl: ({ clientId, redirectUri, state, nonce, codeChallenge }) => `https://accounts.example/auth?${new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, state, nonce, code_challenge: codeChallenge })}`,
  exchange: async ({ client, code, codeVerifier, redirectUri }) => {
    exchanged.push({ clientSecret: client.clientSecret, codeVerifier, redirectUri })
    const found = codes.get(code)
    if (!found || found.clientId !== client.clientId) throw new SignInFailed('bad_claims')
    return found.claims
  },
  verify: async (idToken, clientId) => {
    const found = codes.get(idToken)
    if (!found || found.clientId !== clientId) throw new SignInFailed('bad_claims')
    return found.claims
  },
}

const callerOf = (partnerId: string, role: PartnerRole = 'partner-owner', impersonating = false): PartnerCaller => ({
  role,
  user: { id: crypto.randomUUID(), name: 'Maya Chen', email: 'maya@northstar.example' },
  staff: impersonating ? { id: crypto.randomUUID(), name: 'Priya Shah', email: 'priya@dripfunnel.example', session: { kind: 'impersonation', id: crypto.randomUUID(), expiresAt: new Date('2026-10-30T11:00:00Z') } } : null,
  partner: { id: partnerId, name: 'Northstar Commerce', product: 'Northstar Shops', host: null, state: 'live' },
})

/** Through the Platform API's own access checks, as the given caller: the answer, or the refusal's code. */
const platformAs = async <T,>(source: string, caller: PartnerCaller, variables: Record<string, unknown> = {}) => {
  const googleSignIn = createGoogleSignInService({ sql: db.sql, caller, facts, activity: activityLog, secrets, now: () => now })
  const result = await graphql({ schema: platformSchema as GraphQLSchema, source, variableValues: variables, contextValue: { caller, googleSignIn } })
  const error = result.errors?.[0]
  if (error && error.extensions['code'] === undefined) throw error
  return { data: (result.data ?? null) as T | null, code: error?.extensions['code'] as string | undefined }
}

const platform = async <T,>(source: string, partnerId: string, variables: Record<string, unknown> = {}) => (await platformAs<T>(source, callerOf(partnerId), variables)).data as T

const save = `mutation($clientId: String!, $clientSecret: String!) { savePartnerGoogleSignIn(clientId: $clientId, clientSecret: $clientSecret) { ok reason } }`
const status = `{ partnerGoogleSignIn { enabled clientId secretHint redirectUri } }`

const user = async (partnerId: string, email: string, name: string, extra: { status?: string; twoFactor?: 'sms' } = {}) => {
  const [row] = await db.sql<{ id: string }[]>`
    insert into "user" (partner_id, email, name, status, password_hash, two_factor_method, two_factor_enrolled_at, phone)
    values (${partnerId}, ${email}, ${name}, ${extra.status ?? 'active'}, ${extra.status === 'invited' ? null : await hashPassword('correct horse battery')}, ${extra.twoFactor ?? null}, ${extra.twoFactor ? now : null}, ${extra.twoFactor ? '+919800000001' : null})
    returning id`
  return row?.id ?? ''
}

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  secrets = await secretBox(Buffer.alloc(32, 7).toString('base64'))
  await db.sql`insert into partner_domain (partner_id, kind, host, status, record_type, expected) values (${t.partnerA}, 'portal', ${host}, 'live', 'CNAME', 'x'), (${t.partnerB}, 'portal', ${hostB}, 'live', 'CNAME', 'x')`
  await db.sql`update partner set state = 'live' where id in (${t.partnerA}, ${t.partnerB})`
  const [plan] = await db.sql<{ id: string }[]>`insert into plan (partner_id, name, status) values (${t.partnerA}, 'Basic', 'live') returning id`
  await db.sql`insert into plan_price (plan_id, partner_id, version, currency, monthly_amount) values (${plan?.id ?? ''}, ${t.partnerA}, 1, 'INR', 99900)`
  const owner = await user(t.partnerA, 'owner@a.example', 'Olivia Owner')
  const staff = await user(t.partnerA, 'staff@a.example', 'Sam Staff')
  const twoStep = await user(t.partnerA, 'two@a.example', 'Tara Two', { twoFactor: 'sms' })
  await user(t.partnerA, 'invited@a.example', 'Ivy Invited', { status: 'invited' })
  await user(t.partnerA, 'suspended@a.example', 'Sid Suspended', { status: 'suspended' })
  await user(t.partnerB, 'owner@b.example', 'Bea Owner')
  await db.sql`insert into membership (user_id, store_id, role_key, status) values (${owner}, ${t.storeA1}, 'owner', 'active'), (${staff}, ${t.storeA1}, 'staff', 'active'), (${twoStep}, ${t.storeA1}, 'staff', 'active')`
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

const deps = (overrides: Partial<StoreGoogleDeps> = {}): StoreGoogleDeps => ({ sql: db.sql, activity: activityLog, partnerId: t.partnerA, host, secrets, now: () => now, allowAttempt: async () => true, codeChannels: testCodeChannels, codeCheck: '0', google, local: false, ...overrides })

const cookieValues = (response: Response) => Object.fromEntries(response.headers.getSetCookie().map((c) => c.split(';')[0]?.split('=') ?? []).filter((kv) => kv.length === 2))

const get = async (path: string, cookie = '', d = deps()) => {
  const response = await handleStoreGoogle(new Request(`https://${d.host}${path}`, { headers: { 'cf-connecting-ip': '203.0.113.7', ...(cookie ? { cookie } : {}) } }), d)
  return { status: response.status, location: response.headers.get('location') ?? '', cookies: cookieValues(response) }
}

/** Start, then come back from "Google" as `email` with the state Google was given. */
const through = async (intent: 'sign-in' | 'sign-up', claims: GoogleClaims, d = deps(), clientId = clientA) => {
  const started = await get(`/api/auth/google/start?intent=${intent}`, '', d)
  const state = new URL(started.location).searchParams.get('state') ?? ''
  const code = crypto.randomUUID()
  codes.set(code, { claims, clientId })
  return get(`/api/auth/google/callback?state=${state}&code=${code}`, `__Host-df_google=${started.cookies['__Host-df_google'] ?? ''}`, d)
}

const lastRefusal = async () => (await db.sql<{ reason: string }[]>`select reason from activity_log where action = 'person.sign_in_refused' order by occurred_at desc, id desc limit 1`)[0]?.reason

describe('the partner’s Google client on Integrations', () => {
  it('offers no Google until the partner saves its client, and shows the address to register', async () => {
    const before = await platform<{ partnerGoogleSignIn: Record<string, unknown> }>(status, t.partnerA)
    expect(before.partnerGoogleSignIn).toEqual({ enabled: false, clientId: null, secretHint: null, redirectUri: `https://${host}/api/auth/google/callback` })
    expect((await get('/api/auth/google/start?intent=sign-in')).location).toBe('/sign-in?outcome=unavailable')
  })

  it('refuses a client id or secret that isn’t Google’s shape', async () => {
    const bad = await platform<{ savePartnerGoogleSignIn: unknown }>(save, t.partnerA, { clientId: 'not-a-client', clientSecret: secretA })
    expect(bad.savePartnerGoogleSignIn).toEqual({ ok: false, reason: 'INVALID_INPUT' })
  })

  it('saves the client sealed, shows the secret only by its ends, and logs it', async () => {
    expect((await platform<{ savePartnerGoogleSignIn: unknown }>(save, t.partnerA, { clientId: clientA, clientSecret: secretA })).savePartnerGoogleSignIn).toEqual({ ok: true, reason: null })
    const after = await platform<{ partnerGoogleSignIn: Record<string, unknown> }>(status, t.partnerA)
    expect(after.partnerGoogleSignIn).toMatchObject({ enabled: true, clientId: clientA, secretHint: 'GOCSPX-…aaaa' })
    const [row] = await db.sql<{ secret_enc: string }[]>`select secret_enc from partner_google_sign_in where partner_id = ${t.partnerA}`
    expect(row?.secret_enc).not.toContain(secretA)
    expect((await db.sql`select 1 from activity_log where action = 'partner.google_sign_in_saved' and partner_id = ${t.partnerA}`).length).toBe(1)
  })

  it('tells the portal whether Google is on, per partner', async () => {
    await platform(save, t.partnerB, { clientId: clientB, clientSecret: secretA })
    await platform(`mutation { turnOffPartnerGoogleSignIn { ok } }`, t.partnerB)
    const brand = async (partnerId: string) => {
      const request = new Request(`https://${partnerId === t.partnerA ? host : hostB}/api/`)
      const standing = await resolveStoreStanding(db.sql, request, partnerId, now, activityLog, facts)
      const contextValue: StoreContext = { standing, partnerId, sql: db.sql, activity: activityLog, facts, now: () => now }
      return ((await graphql({ schema: storeSchema as GraphQLSchema, source: '{ brand { googleSignIn } }', contextValue })).data as { brand: { googleSignIn: boolean } }).brand.googleSignIn
    }
    expect(await brand(t.partnerA)).toBe(true)
    expect(await brand(t.partnerB)).toBe(false)
    expect((await get('/api/auth/google/start?intent=sign-in', '', deps({ partnerId: t.partnerB, host: hostB }))).location).toBe('/sign-in?outcome=unavailable')
  })
})

describe('signing in with Google', () => {
  it('sends the browser to the partner’s client with PKCE, and exchanges with its secret and the verifier', async () => {
    const started = await get('/api/auth/google/start?intent=sign-in')
    const sent = new URL(started.location).searchParams
    expect(sent.get('client_id')).toBe(clientA)
    expect(sent.get('redirect_uri')).toBe(`https://${host}/api/auth/google/callback`)
    expect(sent.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    await through('sign-in', { email: 'staff@a.example', name: 'Sam' })
    const last = exchanged.at(-1)
    expect(last?.clientSecret).toBe(secretA)
    expect(last?.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('signs in an account with no second step, and logs it as Google’s', async () => {
    const back = await through('sign-in', { email: 'STAFF@a.example', name: 'Sam' })
    expect(back.location).toBe('/')
    expect(back.cookies['__Host-portal_session']).toMatch(/.+/)
    const [entry] = await db.sql<{ reason: string }[]>`select reason from activity_log where action = 'person.signed_in' order by occurred_at desc, id desc limit 1`
    expect(entry?.reason).toBe('google')
  })

  it('still asks for the second factor, and lets an Owner without one straight in (#1008)', async () => {
    expect((await through('sign-in', { email: 'two@a.example', name: 'Tara' })).location).toBe('/sign-in?step=second-factor&method=sms')
    expect((await through('sign-in', { email: 'owner@a.example', name: 'Olivia' })).location).toBe('/')
  })

  it('starts a sign-up at the store step for an address with no account here, another partner’s included', async () => {
    for (const email of ['nobody@a.example', 'owner@b.example']) {
      const back = await through('sign-in', { email, name: 'X' })
      expect(back.location).toBe('/sign-up?step=store')
      expect(back.cookies['__Host-portal_signup']).toMatch(/.+/)
      expect(back.cookies['__Host-portal_session']).toBeUndefined()
    }
  })

  it('refuses an invitation not yet accepted, which Google never accepts and a sign-up would collide with', async () => {
    const back = await through('sign-in', { email: 'invited@a.example', name: 'X' })
    expect(back).toMatchObject({ location: '/sign-in?outcome=no-account', cookies: { '__Host-df_google': '' } })
    expect(back.cookies['__Host-portal_session']).toBeUndefined()
    expect(back.cookies['__Host-portal_signup']).toBeUndefined()
    expect(await lastRefusal()).toBe('google_no_account')
    expect((await through('sign-up', { email: 'invited@a.example', name: 'X' })).location).toBe('/sign-in?outcome=no-account')
  })

  it('refuses a suspended account the same way, from either button, and starts no sign-up', async () => {
    for (const intent of ['sign-in', 'sign-up'] as const) {
      const back = await through(intent, { email: 'SUSPENDED@a.example', name: 'X' })
      expect(back.location).toBe('/sign-in?outcome=no-account')
      expect(back.cookies['__Host-portal_session']).toBeUndefined()
      expect(back.cookies['__Host-portal_signup']).toBeUndefined()
    }
    expect(await lastRefusal()).toBe('google_no_account')
    expect((await db.sql`select 1 from signup where lower(email) = 'suspended@a.example'`).length).toBe(0)
  })

  it('refuses a callback whose state isn’t the one it sent, and says when the person cancelled', async () => {
    const started = await get('/api/auth/google/start?intent=sign-in')
    const handshake = `__Host-df_google=${started.cookies['__Host-df_google'] ?? ''}`
    expect((await get('/api/auth/google/callback?state=forged&code=x', handshake)).location).toBe('/sign-in?outcome=refused')
    const state = new URL(started.location).searchParams.get('state') ?? ''
    expect((await get(`/api/auth/google/callback?state=${state}&error=access_denied`, handshake)).location).toBe('/sign-in?outcome=cancelled')
    expect((await get('/api/auth/google/callback?state=x&code=x')).location).toBe('/sign-in?outcome=refused')
  })

  it('refuses what Google’s answer doesn’t prove, and logs it', async () => {
    const started = await get('/api/auth/google/start?intent=sign-in')
    const state = new URL(started.location).searchParams.get('state') ?? ''
    expect((await get(`/api/auth/google/callback?state=${state}&code=unknown`, `__Host-df_google=${started.cookies['__Host-df_google'] ?? ''}`)).location).toBe('/sign-in?outcome=refused')
    expect(await lastRefusal()).toBe('google_refused')
  })

  it('never takes another partner’s client’s answer on this host', async () => {
    expect((await through('sign-in', { email: 'staff@a.example', name: 'Sam' }, deps(), clientB)).location).toBe('/sign-in?outcome=refused')
  })
})

describe('signing up with Google', () => {
  it('starts at the store step with Google’s name and address and no password, then makes an account without one', async () => {
    const back = await through('sign-up', { email: 'farhan@gmail.example', name: 'Farhan Ali' })
    expect(back.location).toBe('/sign-up?step=store')
    const signup = back.cookies['__Host-portal_signup'] ?? ''
    const post = async (path: string, body: unknown) => {
      const response = await handleStoreAuth(new Request(`https://${host}${path}`, { method: 'POST', headers: { origin: `https://${host}`, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', cookie: `__Host-portal_signup=${signup}` }, body: JSON.stringify(body) }), deps())
      return (await response.json()) as Record<string, unknown>
    }
    const resumed = await handleStoreGoogle(new Request(`https://${host}/api/auth/sign-up/resume`, { method: 'POST', headers: { origin: `https://${host}`, 'cf-connecting-ip': '203.0.113.7', cookie: `__Host-portal_signup=${signup}` } }), deps())
    expect(await resumed.json()).toMatchObject({ ok: true, step: 'store', name: 'Farhan Ali', email: 'farhan@gmail.example', countries: [{ code: 'IN' }] })
    // The partner's WhatsApp is off, so the store step makes the store with no number (#1506).
    expect(await post('/api/auth/sign-up/store', { storeName: 'Juniper & Co.', subdomain: 'juniper-google', country: 'IN' })).toMatchObject({ ok: true, step: 'done' })
    const [made] = await db.sql<{ password_hash: string | null; password_changed_at: Date | null; email_verified_at: Date | null }[]>`select password_hash, password_changed_at, email_verified_at from "user" where email = 'farhan@gmail.example'`
    expect(made).toEqual({ password_hash: null, password_changed_at: null, email_verified_at: now })
  })

  it('signs an address that already has an account into it, rather than starting a second', async () => {
    expect((await through('sign-up', { email: 'staff@a.example', name: 'Sam' })).location).toBe('/')
  })

  it('is closed while the partner isn’t Live', async () => {
    await db.sql`update partner set state = 'awaiting' where id = ${t.partnerA}`
    try {
      expect((await through('sign-up', { email: 'late@gmail.example', name: 'Late' })).location).toBe('/sign-up?outcome=closed')
    } finally {
      await db.sql`update partner set state = 'live' where id = ${t.partnerA}`
    }
  })
})

describe('the merchant app’s Google token', () => {
  const exchange = async (idToken: string, d = deps()) => {
    const response = await handleStoreGoogle(new Request(`https://${d.host}/api/auth/google/token`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' }, body: JSON.stringify({ idToken }) }), d)
    return { status: response.status, body: (await response.json()) as Record<string, unknown> }
  }

  it('opens a session in the body for a token issued for the partner’s client', async () => {
    codes.set('token-staff', { claims: { email: 'staff@a.example', name: 'Sam' }, clientId: clientA })
    expect(await exchange('token-staff')).toMatchObject({ status: 200, body: { ok: true, step: 'done', token: expect.any(String) } })
  })

  it('starts a sign-up the app carries as a bearer through to a new store and a session in the body', async () => {
    codes.set('token-new', { claims: { email: 'nadia@gmail.example', name: 'Nadia Khan' }, clientId: clientA })
    const started = await exchange('token-new')
    expect(started).toMatchObject({ status: 200, body: { ok: true, step: 'sign-up', signupToken: expect.any(String) } })
    const bearer = { authorization: `Bearer ${String(started.body['signupToken'])}`, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' }
    const resumed = await handleStoreGoogle(new Request(`https://${host}/api/auth/sign-up/resume`, { method: 'POST', headers: bearer }), deps())
    expect(await resumed.json()).toMatchObject({ ok: true, step: 'store', name: 'Nadia Khan', email: 'nadia@gmail.example', countries: [{ code: 'IN' }] })
    const made = await handleStoreAuth(new Request(`https://${host}/api/auth/sign-up/store`, { method: 'POST', headers: bearer, body: JSON.stringify({ storeName: 'Nadia’s', subdomain: 'nadia-google', country: 'IN' }) }), deps())
    expect(made.headers.getSetCookie()).toEqual([])
    expect(await made.json()).toMatchObject({ ok: true, step: 'done', storeId: expect.any(String), token: expect.any(String) })
  })

  describe('while the partner’s WhatsApp is on', () => {
    const phone = '+919845033441'
    const appStart = async (email: string, subdomain: string) => {
      codes.set(`token-${email}`, { claims: { email, name: 'Wanda' }, clientId: clientA })
      const token = String((await exchange(`token-${email}`)).body['signupToken'])
      const call = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
        const response = await handleStoreAuth(new Request(`https://${host}${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers }, body: JSON.stringify(body) }), deps())
        return { cookies: response.headers.getSetCookie(), body: (await response.json()) as Record<string, unknown> }
      }
      expect((await call('/api/auth/sign-up/store', { storeName: 'Wanda', subdomain, country: 'IN' })).body).toMatchObject({ ok: true, step: 'phone' })
      return call
    }
    const sentCode = async () =>
      (await db.sql<{ payload: { code?: string; vars?: { code: string } } }[]>`select payload from outbox where kind in ('sms', 'whatsapp') and payload->>'to' = ${phone} order by created_at desc limit 1`).map((r) => r.payload.code ?? r.payload.vars?.code ?? '')[0] ?? ''

    beforeAll(async () => {
      await db.sql`update partner set whatsapp_enabled = true where id = ${t.partnerA}`
    })
    afterAll(async () => {
      await db.sql`update partner set whatsapp_enabled = false where id = ${t.partnerA}`
    })

    it('takes the bearer through the number’s code to a store and a session in the body', async () => {
      const call = await appStart('wanda@gmail.example', 'wanda-google')
      expect((await call('/api/auth/sign-up/send-phone', { phone })).body).toMatchObject({ ok: true, channel: 'whatsapp' })
      const made = await call('/api/auth/sign-up/verify-phone', { code: await sentCode() })
      expect(made.cookies).toEqual([])
      expect(made.body).toMatchObject({ ok: true, step: 'done', storeId: expect.any(String), token: expect.any(String) })
    })

    it('never takes a bearer from a browser on the number’s routes', async () => {
      const call = await appStart('bea@gmail.example', 'bea-google')
      const browser = { origin: `https://${host}` }
      expect((await call('/api/auth/sign-up/send-phone', { phone }, browser)).body).toMatchObject({ ok: false, code: 'SIGNUP_EXPIRED' })
      expect((await call('/api/auth/sign-up/verify-phone', { code: '000000' }, browser)).body).toMatchObject({ ok: false, code: 'SIGNUP_EXPIRED' })
    })

    it('answers STEP_SKIPPED over the bearer when WhatsApp goes off at the number', async () => {
      const call = await appStart('stella@gmail.example', 'stella-google')
      await db.sql`update partner set whatsapp_enabled = false where id = ${t.partnerA}`
      try {
        expect((await call('/api/auth/sign-up/send-phone', { phone })).body).toMatchObject({ ok: false, code: 'STEP_SKIPPED' })
        expect((await call('/api/auth/sign-up/verify-phone', { code: '000000' })).body).toMatchObject({ ok: false, code: 'STEP_SKIPPED' })
      } finally {
        await db.sql`update partner set whatsapp_enabled = true where id = ${t.partnerA}`
      }
    })
  })

  it('never reads a sign-up cookie on the app’s routes, nor a bearer from a browser', async () => {
    codes.set('token-cookie', { claims: { email: 'cora@gmail.example', name: 'Cora' }, clientId: clientA })
    const token = String((await exchange('token-cookie')).body['signupToken'])
    const store = (headers: Record<string, string>) => handleStoreAuth(new Request(`https://${host}/api/auth/sign-up/store`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...headers }, body: JSON.stringify({ storeName: 'Cora', subdomain: 'cora-google', country: 'IN' }) }), deps())
    expect(await (await store({ cookie: `__Host-portal_signup=${token}` })).json()).toMatchObject({ ok: false, code: 'SIGNUP_EXPIRED' })
    expect(await (await store({ origin: `https://${host}`, authorization: `Bearer ${token}` })).json()).toMatchObject({ ok: false, code: 'SIGNUP_EXPIRED' })
  })

  it('refuses a token for another client, an invited address, and a browser', async () => {
    codes.set('token-other', { claims: { email: 'staff@a.example', name: 'Sam' }, clientId: clientB })
    expect(await exchange('token-other')).toEqual({ status: 401, body: { ok: false, code: 'GOOGLE_REFUSED' } })
    codes.set('token-invited', { claims: { email: 'invited@a.example', name: 'Ivy' }, clientId: clientA })
    expect(await exchange('token-invited')).toEqual({ status: 401, body: { ok: false, code: 'NO_ACCOUNT' } })
    codes.set('token-suspended', { claims: { email: 'suspended@a.example', name: 'Sid' }, clientId: clientA })
    expect(await exchange('token-suspended')).toEqual({ status: 401, body: { ok: false, code: 'NO_ACCOUNT' } })
    const browser = await handleStoreGoogle(new Request(`https://${host}/api/auth/google/token`, { method: 'POST', headers: { origin: `https://${host}`, 'cf-connecting-ip': '203.0.113.7' }, body: '{}' }), deps())
    expect(browser.status).toBe(403)
  })
})

describe('who may change Google sign-in', () => {
  const turnOff = `mutation { turnOffPartnerGoogleSignIn { ok reason } }`
  const rowOf = async (partnerId: string) => (await db.sql<{ client_id: string; enabled: boolean; set_at: Date }[]>`select client_id, enabled, set_at from partner_google_sign_in where partner_id = ${partnerId}`)[0]
  const audits = async (partnerId: string) => (await db.sql`select 1 from activity_log where partner_id = ${partnerId} and action like 'partner.google_sign_in_%'`).length

  it('refuses Support, Finance and Read-only on the server, and their refused calls write nothing', async () => {
    const before = { row: await rowOf(t.partnerA), audits: await audits(t.partnerA) }
    for (const role of ['partner-support', 'partner-finance', 'partner-read-only'] as const) {
      const caller = callerOf(t.partnerA, role)
      expect((await platformAs(status, caller)).code).toBe('FORBIDDEN')
      expect((await platformAs(save, caller, { clientId: clientB, clientSecret: secretA })).code).toBe('FORBIDDEN')
      expect((await platformAs(turnOff, caller)).code).toBe('FORBIDDEN')
    }
    expect({ row: await rowOf(t.partnerA), audits: await audits(t.partnerA) }).toEqual(before)
  })

  it('lets an Admin change it', async () => {
    const caller = callerOf(t.partnerA, 'partner-admin')
    expect((await platformAs<{ savePartnerGoogleSignIn: unknown }>(save, caller, { clientId: clientA, clientSecret: secretA })).data?.savePartnerGoogleSignIn).toEqual({ ok: true, reason: null })
  })

  it('refuses both writes to an impersonation, which writes nothing, and still lets it read', async () => {
    const caller = callerOf(t.partnerA, 'partner-owner', true)
    const before = { row: await rowOf(t.partnerA), audits: await audits(t.partnerA) }
    expect((await platformAs(save, caller, { clientId: clientB, clientSecret: secretA })).code).toBe('BLOCKED_WHILE_IMPERSONATING')
    expect((await platformAs(turnOff, caller)).code).toBe('BLOCKED_WHILE_IMPERSONATING')
    expect({ row: await rowOf(t.partnerA), audits: await audits(t.partnerA) }).toEqual(before)
    expect((await platformAs<{ partnerGoogleSignIn: { clientId: string } }>(status, caller)).data?.partnerGoogleSignIn.clientId).toBe(clientA)
  })

  it('keeps each partner to its own client: one never reads or overwrites the other’s', async () => {
    expect((await platform<{ partnerGoogleSignIn: { clientId: string } }>(status, t.partnerB)).partnerGoogleSignIn.clientId).toBe(clientB)
    const a = await rowOf(t.partnerA)
    await platform(save, t.partnerB, { clientId: googleClient('333-c'), clientSecret: secretA })
    expect(await rowOf(t.partnerA)).toEqual(a)
    await platform(turnOff, t.partnerB)
    expect((await rowOf(t.partnerA))?.enabled).toBe(true)
    // Below the service too: partner A's scope sees no row but its own (row-level security, migration 0377).
    expect(await withScope(db.sql, partnerContextOf(callerOf(t.partnerA)), (tx) => selectGoogleSignIn(tx, t.partnerB))).toBeNull()
  })
})

describe('the secret’s hint', () => {
  it('shows only Google’s fixed prefix and the last 4, and the last 4 alone for a legacy secret', async () => {
    const legacy = 'L'.repeat(20) + 'wxyz'
    await platform(save, t.partnerB, { clientId: clientB, clientSecret: legacy })
    expect((await platform<{ partnerGoogleSignIn: { secretHint: string } }>(status, t.partnerB)).partnerGoogleSignIn.secretHint).toBe('…wxyz')
    await platform(save, t.partnerB, { clientId: clientB, clientSecret: secretA })
    expect((await platform<{ partnerGoogleSignIn: { secretHint: string } }>(status, t.partnerB)).partnerGoogleSignIn.secretHint).toBe('GOCSPX-…aaaa')
    await platform(`mutation { turnOffPartnerGoogleSignIn { ok } }`, t.partnerB)
  })
})
