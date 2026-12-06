import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handlePlatformAuth, type PlatformAuthDeps } from '#apis/platform/auth'
import { mintInvitationToken } from '#auth/partnerTokens'
import { withScope, withSystemScope } from '#db/scoped/index'
import { partnerSignUpDeliverer } from '#jobs/queues/deliverers/partnerSignUp'
import { defaultRelayOptions, relayDue } from '#jobs/queues/outbox-relay'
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

const deps = (): PlatformAuthDeps => ({
  sql: db.sql,
  activity: activityLog,
  platformHost: host,
  secrets: null,
  now: () => now,
  allowStaffRead: async () => true,
  allowAttempt: async (k) => !spent.has(k),
})

const signUp = (body: unknown) =>
  handlePlatformAuth(
    new Request(`https://${host}/api/auth/sign-up`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { origin: `https://${host}`, 'cf-connecting-ip': '203.0.113.9', 'content-type': 'application/json' },
    }),
    deps(),
  )

const relay = () => relayDue(db.sql, { [partnerSignUpRequestKind]: partnerSignUpDeliverer(db.sql) }, { ...defaultRelayOptions, now: () => new Date(Date.now() + 1000) })

// Each request a second apart: a sign-up's partner is found again by its email and the request's time.
const later = () => {
  now = new Date(now.getTime() + 1000)
}

const form = (over: Record<string, string> = {}) => ({ company: 'Lumen Partners', name: 'Asha Rao', email: 'asha@lumen.example', country: 'IN', ...over })

beforeAll(async () => {
  db = await createTestDatabase()
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

describe('partner sign-up', () => {
  it('answers every valid request alike and queues it; refuses a bad form or a spent email, queuing nothing', async () => {
    const first = await signUp(form())
    expect([first.status, await first.json()]).toEqual([200, { ok: true }])
    expect(await db.sql`select 1 from outbox where kind = ${partnerSignUpRequestKind}`).toHaveLength(1)

    for (const bad of [form({ country: 'XX' }), form({ email: 'not-an-email' }), form({ company: ' ' }), { ...form(), extra: 'x' }]) {
      const refused = await signUp(bad)
      expect([refused.status, await refused.json()]).toEqual([400, { ok: false, code: 'SIGN_UP_INVALID' }])
    }
    spent.add('signup:spent@lumen.example')
    const limited = await signUp(form({ email: ' Spent@Lumen.example ' }))
    expect([limited.status, await limited.json()]).toEqual([429, { ok: false, code: 'RATE_LIMITED' }])
    expect(await db.sql`select 1 from outbox where kind = ${partnerSignUpRequestKind}`).toHaveLength(1)
  })

  it('makes a Draft partner with its invited Owner, the company item, the invitation email and one entry', async () => {
    await relay()
    const [partner] = await db.sql<{ id: string; state: string; country: string }[]>`select id, state, country from partner where name = 'Lumen Partners'`
    expect(partner).toMatchObject({ state: 'draft', country: 'IN' })
    const partnerId = partner?.id ?? ''
    expect(await db.sql`select email, name, role_key, status from partner_user where partner_id = ${partnerId}`).toEqual([{ email: 'asha@lumen.example', name: 'Asha Rao', role_key: 'partner-owner', status: 'invited' }])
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
    expect(await db.sql`select action, category, actor_kind, actor_label, ip from activity_log where partner_id = ${partnerId}`).toEqual([
      { action: 'partner.created', category: 'write', actor_kind: 'partner_user', actor_label: 'Asha Rao <asha@lumen.example>', ip: null },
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
