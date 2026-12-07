import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handlePlatformAuth, type PlatformAuthDeps } from '#apis/platform/auth'
import { mintInvitationToken } from '#auth/partnerTokens'
import { maxSmsCodeAttempts, smsCodeMs } from '#auth/storeCodes'
import { withScope, withSystemScope } from '#db/scoped/index'
import { partnerSignUpDeliverer } from '#jobs/queues/deliverers/partnerSignUp'
import { defaultRelayOptions, relayDue } from '#jobs/queues/outbox-relay'
import { insertPartner, insertPlan } from '#db/scoped/partners'
import { defaultEntitlements } from '#db/scoped/planKeys'
import { activityLog } from '#saas/activity/index'
import { prepareEmail } from '#saas/email/compose'
import { partnerSignUpRequestKind } from '#saas/partners/index'
import { createTestDatabase, type TestDatabase } from './support/database'

// Partner sign-up on the platform host and its job (SAAS.md §3.2).

let db: TestDatabase
let now = new Date('2026-12-06T09:00:00Z')
const host = 'platform.dripfunnel.test'
const hosts = { adminHost: 'admin.dripfunnel.test', platformHost: host, shopDomain: null }
const spent = new Set<string>()
// Whether DripFunnel's WhatsApp sends codes: the number's code step only then (SAAS.md §3.2).
let whatsapp = false

const deps = (): PlatformAuthDeps => ({
  sql: db.sql,
  activity: activityLog,
  platformHost: host,
  secrets: null,
  now: () => now,
  allowStaffRead: async () => true,
  allowAttempt: async (k) => !spent.has(k),
  codeChannels: { forPartner: async () => ({ whatsapp, sms: whatsapp }), switchedOff: async () => false, smsCodesOnly: async () => false },
  codeCheck: undefined,
})

const post = (path: string, body: unknown) =>
  handlePlatformAuth(
    new Request(`https://${host}/api/auth/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { origin: `https://${host}`, 'cf-connecting-ip': '203.0.113.9', 'content-type': 'application/json' },
    }),
    deps(),
  )

const signUp = (body: unknown) => post('sign-up', body)

const relay = () => relayDue(db.sql, { [partnerSignUpRequestKind]: partnerSignUpDeliverer(db.sql) }, { ...defaultRelayOptions, now: () => new Date(Date.now() + 1000) })

// Each request a second apart: a sign-up's partner is found again by its email and the request's time.
const later = () => {
  now = new Date(now.getTime() + 1000)
}

const form = (over: Record<string, string> = {}) => ({ company: 'Lumen Partners', name: 'Asha Rao', email: 'asha@lumen.example', country: 'IN', phone: '+919812345678', ...over })

let housePlanId = ''
let houseId = ''

// A held sign-up's token and the code its number was sent.
const heldWithCode = async (n: string, phone: string) => {
  later()
  const { token } = (await (await signUp(form({ company: `Held ${n}`, email: `held${n}@example.test`, phone }))).json()) as { token: string }
  await post('sign-up/send-code', { token })
  const [text] = await db.sql<{ payload: { code: string } }[]>`select payload from outbox where kind = 'whatsapp' and payload->>'to' = ${phone} order by created_at desc limit 1`
  return { token, code: text?.payload.code ?? '' }
}

const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000')

beforeAll(async () => {
  db = await createTestDatabase()
  // DripFunnel's default plan, which may remove "Powered by" under the house partner's contract; a copy may not.
  const house = await withSystemScope(db.sql, (tx) => insertPartner(tx, { name: 'DripFunnel', isHouse: true, state: 'live' }))
  houseId = house
  await db.sql`insert into partner_contract (partner_id, fee_currency, powered_by_removable) values (${house}, 'USD', true)`
  housePlanId = await withSystemScope(db.sql, (tx) =>
    insertPlan(tx, {
      partnerId: house,
      name: 'Business',
      description: 'For growing stores',
      status: 'live',
      trialDays: 10,
      prices: [{ currency: 'USD', monthly: 2900, yearly: 29000 }, { currency: 'INR', monthly: 99900, yearly: null }],
      entitlements: { ...defaultEntitlements(), powered_by_removal: true },
    }),
  )
  await db.sql`update partner set default_plan_id = ${housePlanId} where id = ${house}`
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

describe('partner sign-up', () => {
  it('answers every valid request alike and queues it; refuses a bad form or a spent email, queuing nothing', async () => {
    const first = await signUp(form())
    expect([first.status, await first.json()]).toEqual([200, { ok: true, step: 'done' }])
    expect(await db.sql`select 1 from outbox where kind = ${partnerSignUpRequestKind}`).toHaveLength(1)

    for (const bad of [form({ country: 'XX' }), form({ email: 'not-an-email' }), form({ company: ' ' }), form({ phone: '98123 45678' }), { ...form(), extra: 'x' }]) {
      const refused = await signUp(bad)
      expect([refused.status, await refused.json()]).toEqual([400, { ok: false, code: 'SIGN_UP_INVALID' }])
    }
    spent.add('signup:spent@lumen.example')
    const limited = await signUp(form({ email: ' Spent@Lumen.example ' }))
    expect([limited.status, await limited.json()]).toEqual([429, { ok: false, code: 'RATE_LIMITED' }])
    expect(await db.sql`select 1 from outbox where kind = ${partnerSignUpRequestKind}`).toHaveLength(1)
  })

  it('makes a Draft partner with its invited Owner and number, the company item, DripFunnel’s default plan, the invitation email and its entries', async () => {
    await relay()
    const [partner] = await db.sql<{ id: string; state: string; country: string }[]>`select id, state, country from partner where name = 'Lumen Partners'`
    expect(partner).toMatchObject({ state: 'draft', country: 'IN' })
    const partnerId = partner?.id ?? ''
    expect(await db.sql`select email, name, role_key, status, phone, phone_verified_at from partner_user where partner_id = ${partnerId}`).toEqual([
      { email: 'asha@lumen.example', name: 'Asha Rao', role_key: 'partner-owner', status: 'invited', phone: '+919812345678', phone_verified_at: null },
    ])
    const [plan] = await db.sql<{ id: string; name: string; status: string; trial_days: number; is_default: boolean }[]>`
      select p.id, p.name, p.status, p.trial_days, pa.default_plan_id = p.id as is_default from plan p join partner pa on pa.id = p.partner_id where p.partner_id = ${partnerId}`
    expect(plan).toMatchObject({ name: 'Business', status: 'live', trial_days: 10, is_default: true })
    expect(await db.sql`select currency, monthly_amount, yearly_amount from plan_price where plan_id = ${plan?.id ?? ''} order by currency`).toEqual([
      { currency: 'INR', monthly_amount: 99900, yearly_amount: null },
      { currency: 'USD', monthly_amount: 2900, yearly_amount: 29000 },
    ])
    const values = await db.sql<{ key: string; enabled: boolean | null; amount: number | null }[]>`select key, enabled, amount from plan_entitlement where plan_id = ${plan?.id ?? ''}`
    const house = await db.sql<{ key: string; enabled: boolean | null; amount: number | null }[]>`select key, enabled, amount from plan_entitlement where plan_id = ${housePlanId}`
    // Every setting as DripFunnel's, but "Powered by" stays: only a contract may remove it (0013).
    expect(values.find((v) => v.key === 'powered_by_removal')?.enabled).toBe(false)
    expect(values.filter((v) => v.key !== 'powered_by_removal').sort((a, b) => a.key.localeCompare(b.key))).toEqual(house.filter((v) => v.key !== 'powered_by_removal').sort((a, b) => a.key.localeCompare(b.key)))
    expect(await db.sql`select status, done_by_kind, done_by_label from partner_setup_item where partner_id = ${partnerId} and item = 'company'`).toEqual([
      { status: 'done', done_by_kind: 'partner_user', done_by_label: 'Asha Rao' },
    ])
    const [invitation] = await db.sql<{ id: string; sent_at: Date | null; invited_by_kind: string }[]>`select id, sent_at, invited_by_kind from partner_invitation where partner_id = ${partnerId}`
    expect(invitation).toMatchObject({ sent_at: now, invited_by_kind: 'self' })
    // The invitation page words it as the person's own sign-up.
    const token = await withSystemScope(db.sql, (tx) => mintInvitationToken(tx, invitation?.id ?? '', now))
    const page = await handlePlatformAuth(
      new Request(`https://${host}/api/auth/invitation`, { method: 'POST', body: JSON.stringify({ token }), headers: { origin: `https://${host}`, 'cf-connecting-ip': '203.0.113.9', 'content-type': 'application/json' } }),
      deps(),
    )
    expect(await page.json()).toMatchObject({ ok: true, invitation: { partner: 'Lumen Partners', role: 'partner-owner', signedUp: true } })
    const emails = await db.sql<{ payload: Record<string, unknown> }[]>`select payload from outbox where kind = 'email' and partner_id = ${partnerId}`
    expect(emails.map((e) => e.payload)).toEqual([{ template: 'partner-sign-up', partnerInvitationId: invitation?.id, to: 'asha@lumen.example', partnerName: 'Lumen Partners' }])
    // A write keeps no address (LOGGING.md §4).
    expect(await db.sql`select action, category, actor_kind, actor_label, ip from activity_log where partner_id = ${partnerId} order by action`).toEqual([
      { action: 'partner.created', category: 'write', actor_kind: 'partner_user', actor_label: 'Asha Rao <asha@lumen.example>', ip: null },
      { action: 'plan.created', category: 'write', actor_kind: 'job', actor_label: null, ip: null },
    ])
  })

  it('makes nothing twice when the relay delivers a request again', async () => {
    await signUp(form({ company: 'Twice Ltd', email: 'twice@example.test' }))
    const [request] = await db.sql<{ id: string; payload: Record<string, unknown> }[]>`select id, payload from outbox where kind = ${partnerSignUpRequestKind} and delivered_at is null`
    const effect = { id: request?.id ?? '', kind: partnerSignUpRequestKind, idempotencyKey: 'k', payload: request?.payload, partnerId: null, storeId: null, attempt: 1 }
    const deliverer = partnerSignUpDeliverer(db.sql)
    await deliverer.deliver(effect, new AbortController().signal)
    await deliverer.deliver(effect, new AbortController().signal)
    expect(await db.sql`select 1 from partner where name like 'Twice Ltd%'`).toHaveLength(1)
    await relay()
  })

  it('gives a taken name the first free "(2)", and makes nothing for an email already on three teams', async () => {
    await signUp(form({ email: 'other@lumen.example' }))
    await relay()
    expect(await db.sql`select name from partner where name like 'Lumen Partners%' order by name`).toEqual([{ name: 'Lumen Partners' }, { name: 'Lumen Partners (2)' }])

    for (const n of [1, 2, 3]) {
      later()
      await signUp(form({ company: `Busy ${n}`, email: 'busy@example.test' }))
    }
    await relay()
    later()
    await signUp(form({ company: 'Busy 4', email: 'busy@example.test' }))
    await relay()
    expect(await db.sql`select name from partner where name like 'Busy %' order by name`).toEqual([{ name: 'Busy 1' }, { name: 'Busy 2' }, { name: 'Busy 3' }])
    expect(await db.sql`select 1 from outbox where kind = ${partnerSignUpRequestKind} and delivered_at is null`).toHaveLength(0)
  })

  it('words the invitation as the person’s own sign-up, linking to the accept-invite page', async () => {
    const [row] = await db.sql<{ payload: unknown; partner_id: string }[]>`select payload, partner_id from outbox where payload->>'template' = 'partner-sign-up' and payload->>'to' = 'asha@lumen.example'`
    const prepared = await withSystemScope(db.sql, (tx) => prepareEmail(tx, { payload: row?.payload, partnerId: row?.partner_id ?? null }, hosts, now))
    expect(prepared).toMatchObject({ send: true, to: ['asha@lumen.example'], content: { subject: 'Finish setting up Lumen Partners on DripFunnel' } })
    expect(prepared.send && prepared.content.action?.url).toMatch(new RegExp(`^https://${host}/accept-invite\\?token=`))
  })

  it('holds the sign-up at the number’s code while DripFunnel’s WhatsApp sends codes, and queues it once the code is right', async () => {
    whatsapp = true
    later()
    const phone = '+14155550123'
    const started = await signUp(form({ company: 'Coded Co', email: 'coded@example.test', country: 'US', phone }))
    const { token, ...rest } = (await started.json()) as { token: string }
    expect(rest).toEqual({ ok: true, step: 'phone' })
    expect(await db.sql`select 1 from outbox where payload->'input'->>'email' = 'coded@example.test'`).toHaveLength(0)

    const sent = await post('sign-up/send-code', { token })
    expect(await sent.json()).toEqual({ ok: true, hint: '•••• 0123', channel: 'whatsapp', codeChannels: { whatsapp: true, sms: true } })
    const [text] = await db.sql<{ payload: { code: string; to: string } }[]>`select payload from outbox where kind = 'whatsapp' and payload->>'to' = ${phone}`
    // SMS only 20 seconds after the WhatsApp code (ACCESS.md §4).
    const early = await post('sign-up/send-code', { token, channel: 'sms' })
    expect([early.status, await early.json()]).toEqual([400, { ok: false, code: 'TOO_SOON', seconds: 20 }])

    const wrong = await post('sign-up/verify', { token, code: text?.payload.code === '000000' ? '111111' : '000000' })
    expect([wrong.status, await wrong.json()]).toEqual([401, { ok: false, code: 'WRONG_CODE', triesLeft: 4 }])
    const right = await post('sign-up/verify', { token, code: text?.payload.code })
    expect(await right.json()).toEqual({ ok: true, step: 'done' })
    expect(await db.sql`select 1 from partner_signup`).toHaveLength(0)
    const again = await post('sign-up/verify', { token, code: text?.payload.code })
    expect([again.status, await again.json()]).toEqual([400, { ok: false, code: 'SIGN_UP_EXPIRED' }])

    await relay()
    expect(await db.sql`select u.phone, u.phone_verified_at from partner_user u join partner p on p.id = u.partner_id where p.name = 'Coded Co'`).toEqual([{ phone, phone_verified_at: now }])
    whatsapp = false
  })

  it('sends a number three codes a day at most', async () => {
    whatsapp = true
    const phone = '+14155550199'
    for (const n of [1, 2, 3, 4]) {
      later()
      const { token } = (await (await signUp(form({ company: `Texted ${n}`, email: `texted${n}@example.test`, phone }))).json()) as { token: string }
      const sent = await post('sign-up/send-code', { token })
      expect(sent.status).toBe(n <= 3 ? 200 : 429)
    }
    whatsapp = false
  })

  it('refuses a code past its ten minutes or its tries, and a sign-up past its day', async () => {
    whatsapp = true
    const late = await heldWithCode('late', '+14155550201')
    now = new Date(now.getTime() + smsCodeMs)
    const tooLate = await post('sign-up/verify', { token: late.token, code: late.code })
    expect([tooLate.status, await tooLate.json()]).toEqual([401, { ok: false, code: 'CODE_EXPIRED' }])

    const tried = await heldWithCode('tried', '+14155550202')
    for (let n = 0; n < maxSmsCodeAttempts; n++) await post('sign-up/verify', { token: tried.token, code: wrongFor(tried.code) })
    const spentTries = await post('sign-up/verify', { token: tried.token, code: tried.code })
    expect([spentTries.status, await spentTries.json()]).toEqual([401, { ok: false, code: 'CODE_EXPIRED' }])

    const old = await heldWithCode('old', '+14155550203')
    now = new Date(now.getTime() + 24 * 60 * 60 * 1000)
    for (const [path, body] of [['sign-up/send-code', { token: old.token }], ['sign-up/verify', { token: old.token, code: old.code }]] as const) {
      const expired = await post(path, body)
      expect([expired.status, await expired.json()]).toEqual([400, { ok: false, code: 'SIGN_UP_EXPIRED' }])
    }
    expect(await db.sql`select 1 from outbox where payload->'input'->>'email' in ('heldlate@example.test', 'heldtried@example.test', 'heldold@example.test')`).toHaveLength(0)
    whatsapp = false
  })

  it('sends 200 sign-up codes an hour at most, every number together', async () => {
    whatsapp = true
    later()
    await db.sql`insert into signup_text (partner_id, signup_id, phone, channel, sent_at)
      select ${houseId}, null, '+1415555' || lpad(n::text, 4, '0'), 'whatsapp', ${now} from generate_series(1, 200) n`
    const { token } = (await (await signUp(form({ company: 'Capped Co', email: 'capped@example.test', phone: '+14155550299' }))).json()) as { token: string }
    const capped = await post('sign-up/send-code', { token })
    expect([capped.status, await capped.json()]).toEqual([429, { ok: false, code: 'RATE_LIMITED' }])
    whatsapp = false
  })

  it('tells active Super admins and Partner managers when a partner goes Live, nobody else', async () => {
    const staff = (email: string, role: string, status = 'active') =>
      db.sql`insert into staff_user (sso_subject, email, name, role_key, status) values (${crypto.randomUUID()}, ${email}, ${email}, ${role}, ${status})`
    await staff('super@dripfunnel.test', 'staff-super-admin')
    await staff('manager@dripfunnel.test', 'staff-partner-manager')
    await staff('gone@dripfunnel.test', 'staff-partner-manager', 'suspended')
    await staff('support@dripfunnel.test', 'staff-support')
    const [partner] = await db.sql<{ id: string }[]>`select id from partner where name = 'Lumen Partners'`
    const partnerId = partner?.id ?? ''
    const payload = { template: 'partner-went-live', partnerId, partnerName: 'Lumen Partners', host: 'store.lumen.example' }
    const prepared = await withSystemScope(db.sql, (tx) => prepareEmail(tx, { payload, partnerId }, hosts, now))
    expect(prepared).toMatchObject({ send: true, content: { subject: 'Lumen Partners is live', action: { url: `https://admin.dripfunnel.test/partners/${partnerId}` } } })
    expect(prepared.send && [...prepared.to].sort()).toEqual(['manager@dripfunnel.test', 'super@dripfunnel.test'])
    // A row filed under another partner never names this one.
    expect(await withSystemScope(db.sql, (tx) => prepareEmail(tx, { payload, partnerId: crypto.randomUUID() }, hosts, now))).toEqual({ send: false, reason: 'tenant_mismatch' })
  })

  it('lets a partner move itself Awaiting approval → Live, never Draft → Live or out of Paused', async () => {
    const [partner] = await db.sql<{ id: string }[]>`select id from partner where name = 'Lumen Partners'`
    const partnerId = partner?.id ?? ''
    const [owner] = await db.sql<{ id: string }[]>`select id from partner_user where partner_id = ${partnerId}`
    const asPartner = (statement: string) =>
      withScope(db.sql, { caller: { kind: 'partner-user', partnerUserId: owner?.id ?? '' }, partnerId }, (tx) => tx.unsafe(statement.replaceAll('$id', partnerId)))
    await expect(asPartner(`update partner set state = 'live', approved_at = now() where id = '$id'`)).rejects.toThrow(/may only submit itself and go live/)
    await asPartner(`update partner set state = 'awaiting', submitted_at = now() where id = '$id'`)
    await asPartner(`update partner set state = 'live', approved_at = now() where id = '$id'`)
    expect(await db.sql`select state from partner where id = ${partnerId}`).toEqual([{ state: 'live' }])
    await db.sql`update partner set state = 'paused', paused_at = now(), pause_reason = 'Checking' where id = ${partnerId}`
    await expect(asPartner(`update partner set state = 'live', paused_at = null, pause_reason = null where id = '$id'`)).rejects.toThrow(/may only submit itself and go live/)
  })
})
