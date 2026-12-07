import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { handleStoreAuth, type StoreAuthDeps } from '#apis/store/auth'
import { createRiderAuth } from '#auth/riderAuth'
import { secretBox } from '#auth/secretBox'
import { mintStoreInvitationToken } from '#auth/storeTokens'
import { activeRider } from '#db/scoped/dispatch'
import { withSystemScope } from '#db/scoped/index'
import { selectOwnDeliveryParts } from '#db/scoped/shipping'
import { activityLog } from '#saas/activity/index'
import { keepWithinPlan } from '#saas/storeBilling/index'
import { testCodeChannels } from './support/codeChannels'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'
import { seedStoreWorld, type StoreWorld } from './support/storeWorld'

// Card #1841: a smaller plan pauses the staff, suppliers and riders over its limits, never deletes them, the Owner
// chooses who stays, and an upgrade brings them back (SAAS §6.2, ACCESS, DELIVERY §9).

let db: TestDatabase
let t: Tenants
let w: StoreWorld
const now = new Date('2026-12-07T09:00:00Z')
const later = new Date('2026-12-20T00:00:00Z')
const host = 'store.partner-a.example'
const plans = { full: '', basic: '' }
const ids = { nia: '', mo: '', sam: '', ravi: '', meena: '', sunil: '', third: '', suspendedRider: '', invitedRider: '', b1Staff: '' }

const entitle = async (planId: string, partnerId: string, values: Record<string, number | boolean>) => {
  for (const [key, value] of Object.entries(values)) {
    await db.sql`delete from plan_entitlement where plan_id = ${planId} and key = ${key}`
    await db.sql`insert into plan_entitlement (plan_id, partner_id, version, key, enabled, amount)
      values (${planId}, ${partnerId}, 1, ${key}, ${typeof value === 'boolean' ? value : null}, ${typeof value === 'number' ? value : null})`
  }
}
const one = async (rows: Promise<{ id: string }[]>) => (await rows)[0]?.id ?? ''

/** The plan the store is on takes effect, as billing applies it, then the keep step runs. */
const onPlan = async (storeId: string, planId: string) => {
  await db.sql`update store set plan_id = ${planId} where id = ${storeId}`
  await db.sql`update store_subscription set plan_id = ${planId}, plan_version = 1, next_plan_id = null, next_plan_version = null, change_at = null where store_id = ${storeId}`
  await withSystemScope(db.sql, (tx) => keepWithinPlan(tx, activityLog, storeId, now))
}
const schedule = async (storeId: string, planId: string) => {
  await db.sql`update store_subscription set next_plan_id = ${planId}, next_plan_version = 1, change_at = ${later} where store_id = ${storeId}`
}
const paused = async (table: 'membership' | 'seller' | 'rider', storeId: string) =>
  (await db.sql<{ id: string }[]>`select id from ${db.sql(table)} where store_id = ${storeId} and paused_by = 'plan'`).map((r) => r.id).sort()
const logged = (storeId: string, action: string) =>
  db.sql<{ actor_kind: string; actor_label: string; reason: string }[]>`select actor_kind, actor_label, reason from activity_log where store_id = ${storeId} and action = ${action}`

const AREA = 'limit total paused kept always next people { id name always paused kept }'
const KEEP = `plan { name } from staff { ${AREA} } suppliers { ${AREA} } riders { ${AREA} }`
type Area = { limit: number; total: number; paused: number; kept: string[]; always: string[]; next: number | null; people: { id: string; name: string; always: boolean; paused: boolean; kept: boolean }[] } | null
type Keep = { plan: { name: string }; from: string | null; staff: Area; suppliers: Area; riders: Area }
const keptIn = (area: Area) => (area?.people ?? []).filter((p) => p.kept).map((p) => p.id).sort()

const authDeps = async (): Promise<StoreAuthDeps> => ({
  sql: db.sql,
  activity: activityLog,
  partnerId: t.partnerA,
  host,
  secrets: await secretBox(btoa('k'.repeat(32))),
  now: () => now,
  allowAttempt: async () => true,
  codeChannels: testCodeChannels,
})
const post = async (path: string, body: unknown) => {
  const response = await handleStoreAuth(
    new Request(`https://${host}${path}`, { method: 'POST', headers: { origin: `https://${host}`, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' }, body: JSON.stringify(body) }),
    await authDeps(),
  )
  return (await response.json()) as Record<string, unknown>
}
const riderSignIn = async (phone: string) => {
  const auth = createRiderAuth({ sql: db.sql, storeId: t.storeA1, partnerId: t.partnerA, activity: activityLog, facts: { requestId: 'r', ip: '203.0.113.7', userAgent: null }, allowAttempt: async () => true, now: () => now })
  const sent = await withSystemScope(db.sql, (tx) => auth.makeCode(tx, phone))
  return sent ? auth.signIn(phone, sent.code) : { ok: false as const, reason: 'NO_CODE' }
}

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  w = await seedStoreWorld(db.sql, t, { now: () => now, secrets: null, lookup: null })
  await db.sql`update partner set state = 'live' where id in (${t.partnerA}, ${t.partnerB})`
  await db.sql`insert into partner_domain (partner_id, kind, host, status, record_type, expected) values (${t.partnerA}, 'portal', ${host}, 'live', 'CNAME', 'x')`
  const [a1] = await db.sql<{ plan_id: string }[]>`select plan_id from store where id = ${t.storeA1}`
  plans.full = a1?.plan_id ?? ''
  plans.basic = await one(db.sql`insert into plan (partner_id, name, status) values (${t.partnerA}, 'Basic', 'live') returning id`)
  const people = { own_delivery: true, suppliers_enabled: true, products: 100 }
  await entitle(plans.full, t.partnerA, { ...people, staff: 10, suppliers: 10, riders: 10 })
  await entitle(plans.basic, t.partnerA, { ...people, staff: 1, suppliers: 1, riders: 1 })

  // A1's staff: Mo and Sam from the world, then Nia, added last.
  ids.mo = await one(db.sql`select id from membership where user_id = ${w.people.manager}`)
  ids.sam = await one(db.sql`select id from membership where user_id = ${w.people.staff}`)
  const nia = await one(db.sql`insert into "user" (partner_id, email, name, status) values (${t.partnerA}, 'nia@a.example', 'Nia', 'active') returning id`)
  ids.nia = await one(db.sql`insert into membership (user_id, store_id, role_key, status, created_at) values (${nia}, ${t.storeA1}, 'staff', 'active', now() + interval '1 day') returning id`)

  // A1's suppliers: the first has the world's supplier user; the second has an order waiting to ship.
  const warehouse = await one(db.sql`insert into warehouse (store_id, name, is_default) values (${t.storeA1}, 'Depot', false) returning id`)
  const order = async (sellerId: string | null) => {
    const id = await one(db.sql`insert into "order" (store_id, state, number, currency, payment_method, payment_state, fulfilment_state, shipping_option, delivery_warehouse_id, total_amount, placed_at, shipping_address)
      values (${t.storeA1}, 'placed', ${crypto.randomUUID()}, 'INR', 'cod', 'pending', 'unfulfilled', 'own_delivery', ${warehouse}, 10000, now(), '{"city":"Jaipur"}') returning id`)
    if (sellerId) {
      const product = await one(db.sql`insert into product (store_id, seller_id, name, slug, visibility) values (${t.storeA1}, ${sellerId}, 'Supplied', ${crypto.randomUUID()}, 'visible') returning id`)
      const version = await one(db.sql`insert into product_version (store_id, product_id, sku, position) values (${t.storeA1}, ${product}, ${crypto.randomUUID()}, 0) returning id`)
      await db.sql`insert into order_line (order_id, store_id, seller_id, version_id, product_id, name, sku, quantity, fulfilled_quantity, unit_amount, line_total_amount, position)
        values (${id}, ${t.storeA1}, ${sellerId}, ${version}, ${product}, 'Supplied', 'S-1', 1, 0, 500, 500, 0)`
    }
    return id
  }
  await order(t.sellerA1Second)

  // A1's riders: Ravi first, Meena on a delivery, Sunil; one suspended and one invited, neither ranked.
  const rider = (name: string, phone: string, status = 'active') => one(db.sql`insert into rider (store_id, name, phone, status) values (${t.storeA1}, ${name}, ${phone}, ${status}) returning id`)
  ids.ravi = await rider('Ravi', '+919811100001')
  ids.meena = await rider('Meena', '+919811100002')
  ids.sunil = await rider('Sunil', '+919811100003')
  ids.suspendedRider = await rider('Kiran', '+919811100004', 'suspended')
  ids.invitedRider = await rider('Lata', '+919811100005', 'invited')
  await db.sql`insert into delivery (store_id, order_id, warehouse_id, state, rider_id, currency, offer_round) values (${t.storeA1}, ${await order(null)}, ${warehouse}, 'assigned', ${ids.meena}, 'INR', 1)`
  await db.sql`insert into rider_session (id_hash, store_id, rider_id, expires_at) values (${'a'.repeat(64)}, ${t.storeA1}, ${ids.ravi}, ${later})`
  await db.sql`update rider set online_at = now() where id = ${ids.ravi}`

  // B1, another partner's store, over its own staff limit, so its Owner has a list to pick from.
  const [b1] = await db.sql<{ plan_id: string }[]>`select plan_id from store where id = ${t.storeB1}`
  await entitle(b1?.plan_id ?? '', t.partnerB, { staff: 1 })
  for (const [email, name] of [['bee@b.example', 'Bee'], ['bo@b.example', 'Bo']] as const) {
    const user = await one(db.sql`insert into "user" (partner_id, email, name, status) values (${t.partnerB}, ${email}, ${name}, 'active') returning id`)
    const member = await one(db.sql`insert into membership (user_id, store_id, role_key, status) values (${user}, ${t.storeB1}, 'staff', 'active') returning id`)
    if (name === 'Bee') ids.b1Staff = member
  }
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

describe('choose who stays before a smaller plan (SAAS §6.2, #1841)', () => {
  it('lists each area over the limit, ticked by the default: earliest added, an order waiting to ship, a rider on the way', async () => {
    await schedule(t.storeA1, plans.basic)
    const keep = (await w.gql('owner', `{ planKeep { ${KEEP} } }`)).data?.['planKeep'] as Keep
    expect(keep).toMatchObject({ plan: { name: 'Basic' }, from: later.toISOString(), staff: { limit: 1, total: 3, paused: 2 }, suppliers: { limit: 1, total: 2, paused: 1 }, riders: { limit: 1, total: 3, paused: 2 } })
    expect(keptIn(keep.staff)).toEqual([ids.mo])
    expect(keptIn(keep.suppliers)).toEqual([t.sellerA1Second])
    expect(keptIn(keep.riders)).toEqual([ids.meena])
    expect(keep.riders?.people.find((p) => p.id === ids.meena)?.always).toBe(true)
    expect(keep.riders).toMatchObject({ kept: [ids.meena], always: [ids.meena], next: null })
    // The Owner is never listed: Owners take no seat.
    expect(keep.staff?.people.map((p) => p.id)).not.toContain(await one(db.sql`select id from membership where user_id = ${w.people.owner}`))
    expect(await paused('membership', t.storeA1)).toEqual([])
  })

  it('takes the Owner’s picks within the limit, only the store’s own people, and only from the Owner', async () => {
    const keepStaff = (who: Parameters<StoreWorld['gql']>[0], picks: string[]) => w.gql(who, `mutation K($ids: [ID!]!) { keepStaff(ids: $ids) { ${KEEP} } }`, { ids: picks })
    expect((await keepStaff('owner', [ids.sam, ids.nia])).code).toBe('TOO_MANY')
    expect((await keepStaff('owner', [ids.b1Staff])).code).toBe('NOT_FOUND')
    expect((await keepStaff('owner', ['not-an-id'])).code).toBe('INVALID_INPUT')
    for (const who of ['manager', 'staff', 'supplier'] as const) expect((await keepStaff(who, [ids.nia])).code).toBe('FORBIDDEN')
    // Another partner's Owner reaches none of A1's people.
    expect((await keepStaff('bOwner', [ids.nia])).code).toBe('NOT_FOUND')
    expect((await w.gql('owner', `mutation K($ids: [ID!]!) { keepRiders(ids: $ids) { ${KEEP} } }`, { ids: [ids.sunil, ids.ravi] })).code).toBe('TOO_MANY')
    expect((await w.gql('owner', `mutation K($ids: [ID!]!) { keepSuppliers(ids: $ids) { ${KEEP} } }`, { ids: [t.sellerB1] })).code).toBe('NOT_FOUND')

    const after = (await keepStaff('owner', [ids.nia])).data?.['keepStaff'] as Keep
    expect(keptIn(after.staff)).toEqual([ids.nia])
    // Picked for the plan to come: nothing pauses yet.
    expect(await paused('membership', t.storeA1)).toEqual([])
    expect((await logged(t.storeA1, 'billing.staff_kept')).length).toBe(1)
  })
})

describe('when the smaller plan takes effect', () => {
  beforeAll(async () => {
    await onPlan(t.storeA1, plans.basic)
  })

  it('pauses the unticked, deletes nobody, keeps the Owner and the rider on the way, and forgets the picks', async () => {
    expect(await paused('membership', t.storeA1)).toEqual([ids.mo, ids.sam].sort())
    expect(await paused('seller', t.storeA1)).toEqual([t.sellerA1First])
    expect(await paused('rider', t.storeA1)).toEqual([ids.ravi, ids.sunil].sort())
    expect(await db.sql`select 1 from membership where store_id = ${t.storeA1} and status <> 'active'`).toHaveLength(0)
    expect(await db.sql`select 1 from rider_session where rider_id = ${ids.ravi} and ended_at is null`).toHaveLength(0)
    expect(await db.sql`select reason from activity_log where action = 'rider.went_offline' and target_id = ${ids.ravi}`).toEqual([{ reason: 'plan' }])
    await withSystemScope(db.sql, async (tx) => {
      expect(await activeRider(tx, t.storeA1, ids.ravi)).toBeNull()
      expect(await activeRider(tx, t.storeA1, ids.meena)).not.toBeNull()
      expect((await selectOwnDeliveryParts(tx, t.storeA1)).riders).toBe(1)
    })
    expect(await db.sql`select keep_staff from store_subscription where store_id = ${t.storeA1} and keep_staff is not null`).toHaveLength(0)
    for (const action of ['member.plan_paused', 'supplier.plan_paused', 'rider.plan_paused']) {
      expect(new Set((await logged(t.storeA1, action)).map((e) => `${e.actor_kind}:${e.actor_label}:${e.reason}`))).toEqual(new Set(['job:Billing:Basic']))
    }
  })

  it('stops a paused seat on its next request, and the chooser says the plan has no room; the Owner and Nia carry on', async () => {
    const acting = async (who: Parameters<StoreWorld['gql']>[0]) => ((await w.gql(who, '{ me { acting { store { id } } } }')).data?.['me'] as { acting: unknown } | null)?.acting ?? null
    expect(await acting('staff')).toBeNull()
    expect(await acting('manager')).toBeNull()
    expect(await acting('supplier')).toBeNull()
    expect(await acting('owner')).not.toBeNull()
    expect((await w.gql('staff', '{ myPausedStores }')).data?.['myPausedStores']).toEqual(['Store A1'])
    expect((await w.gql('supplier', '{ myPausedStores }')).data?.['myPausedStores']).toEqual(['Store A1'])
    expect((await w.gql('owner', '{ myPausedStores }')).data?.['myPausedStores']).toEqual([])
    expect((await w.gql('staff', '{ myStores { nodes { store { id } } } }')).data?.['myStores']).toEqual({ nodes: [] })
  })

  it('shows "Paused — over your plan" in Settings › People, Suppliers and Riders', async () => {
    const people = (await w.gql('owner', '{ people(filter: "staff", first: 20) { nodes { id pausedByPlan } } }')).data?.['people'] as { nodes: { id: string; pausedByPlan: boolean }[] }
    expect(people.nodes.filter((p) => p.pausedByPlan).map((p) => p.id).sort()).toEqual([ids.mo, ids.sam].sort())
    const suppliers = (await w.gql('owner', '{ suppliers(first: 20) { nodes { id pausedByPlan } } }')).data?.['suppliers'] as { nodes: { id: string; pausedByPlan: boolean }[] }
    expect(suppliers.nodes.filter((s) => s.pausedByPlan).map((s) => s.id)).toEqual([t.sellerA1First])
    const riders = (await w.gql('owner', '{ riders(first: 20) { nodes { id pausedByPlan } } }')).data?.['riders'] as { nodes: { id: string; pausedByPlan: boolean }[] }
    expect(riders.nodes.filter((r) => r.pausedByPlan).map((r) => r.id).sort()).toEqual([ids.ravi, ids.sunil].sort())
  })

  it('refuses a paused rider’s sign-in, and an invited rider’s first one with no room; Meena signs in', async () => {
    expect(await riderSignIn('+919811100001')).toEqual({ ok: false, reason: 'PLAN_LIMIT' })
    expect(await riderSignIn('+919811100005')).toEqual({ ok: false, reason: 'PLAN_LIMIT' })
    expect(await db.sql`select status from rider where id = ${ids.invitedRider}`).toEqual([{ status: 'invited' }])
    expect(await riderSignIn('+919811100002')).toMatchObject({ ok: true, riderId: ids.meena })
  })

  it('refuses accepting a staff invitation, resuming a supplier and restoring a rider with no room, with the limit’s code', async () => {
    const userId = await one(db.sql`insert into "user" (partner_id, email, name, status) values (${t.partnerA}, 'late@a.example', 'Someone', 'invited') returning id`)
    await db.sql`insert into membership (user_id, store_id, role_key, status) values (${userId}, ${t.storeA1}, 'staff', 'invited')`
    const invitation = await one(db.sql`insert into invitation (store_id, email, role_key, expires_at, invited_by_label) values (${t.storeA1}, 'late@a.example', 'staff', ${later}, 'Olivia') returning id`)
    const token = await withSystemScope(db.sql, (tx) => mintStoreInvitationToken(tx, invitation, now))
    expect(await post('/api/auth/accept-invitation', { token, name: 'Late', password: 'correct horse battery' })).toEqual({ ok: false, code: 'PLAN_LIMIT' })
    expect(await db.sql`select 1 from invitation where id = ${invitation} and accepted_at is null and revoked_at is null`).toHaveLength(1)

    ids.third = await one(db.sql`insert into seller (store_id, name, access_level, status, suspended_at) values (${t.storeA1}, 'Third Weavers', 'vendor-stock', 'suspended', now()) returning id`)
    expect((await w.gql('owner', 'mutation R($id: ID!) { resumeSupplier(id: $id) }', { id: ids.third })).code).toBe('PLAN_LIMIT')
    expect((await w.gql('owner', 'mutation R($id: ID!) { restoreRider(id: $id) { id } }', { id: ids.suspendedRider })).code).toBe('PLAN_LIMIT')
  })

  it('lifts the plan’s pause on a Suspend, so Restore and Resume check the limit afresh', async () => {
    expect((await w.gql('owner', 'mutation S($id: ID!) { suspendRider(id: $id) { id } }', { id: ids.ravi })).code).toBeUndefined()
    expect((await w.gql('owner', 'mutation S($id: ID!) { suspendSupplier(id: $id, hideProducts: false) }', { id: t.sellerA1First })).code).toBeUndefined()
    expect(await paused('rider', t.storeA1)).toEqual([ids.sunil])
    expect(await paused('seller', t.storeA1)).toEqual([])
    // Meena and A1Second hold Basic's one place each, so neither comes back as if it worked.
    expect((await w.gql('owner', 'mutation R($id: ID!) { restoreRider(id: $id) { id } }', { id: ids.ravi })).code).toBe('PLAN_LIMIT')
    expect((await w.gql('owner', 'mutation R($id: ID!) { resumeSupplier(id: $id) }', { id: t.sellerA1First })).code).toBe('PLAN_LIMIT')
    // Back as the plan left them, for the upgrade below.
    await db.sql`update rider set status = 'active', paused_by = 'plan' where id = ${ids.ravi}`
    await db.sql`update seller set status = 'active', suspended_at = null, hide_products_while_suspended = null, paused_by = 'plan' where id = ${t.sellerA1First}`
  })

  it('counts an invited rider or supplier as holding a place, as the plan does, so Restore and Resume stop at it', async () => {
    // Two places each: Meena and the invited Lata fill the riders'; A1Second and an invited supplier the suppliers'.
    await entitle(plans.basic, t.partnerA, { riders: 2, suppliers: 2 })
    const invited = await one(db.sql`insert into seller (store_id, name, access_level, status) values (${t.storeA1}, 'Invited Weavers', 'vendor-stock', 'invited') returning id`)
    expect((await w.gql('owner', 'mutation R($id: ID!) { restoreRider(id: $id) { id } }', { id: ids.suspendedRider })).code).toBe('PLAN_LIMIT')
    expect((await w.gql('owner', 'mutation R($id: ID!) { resumeSupplier(id: $id) }', { id: ids.third })).code).toBe('PLAN_LIMIT')
    // Lata's own place was counted already, so her first sign-in fits.
    expect(await riderSignIn('+919811100005')).toMatchObject({ ok: true, riderId: ids.invitedRider })
    await db.sql`delete from seller where id = ${invited}`
    await entitle(plans.basic, t.partnerA, { riders: 1, suppliers: 1 })
  })

  it('applies a save on the current plan to its own area only, leaving the riders and their picks as they are', async () => {
    await db.sql`update store_subscription set keep_riders = ${`{${ids.sunil}}`}::uuid[] where store_id = ${t.storeA1}`
    const ridersLogged = (await logged(t.storeA1, 'rider.plan_paused')).length + (await logged(t.storeA1, 'rider.plan_restored')).length
    expect((await w.gql('owner', `mutation K($ids: [ID!]!) { keepStaff(ids: $ids) { plan { name } } }`, { ids: [ids.nia] })).code).toBeUndefined()
    expect(await paused('rider', t.storeA1)).toEqual([ids.ravi, ids.sunil].sort())
    expect((await logged(t.storeA1, 'rider.plan_paused')).length + (await logged(t.storeA1, 'rider.plan_restored')).length).toBe(ridersLogged)
    expect(await db.sql`select 1 from store_subscription where store_id = ${t.storeA1} and keep_riders = ${`{${ids.sunil}}`}::uuid[]`).toHaveLength(1)
    await db.sql`update store_subscription set keep_riders = null where store_id = ${t.storeA1}`
  })
})

describe('back on a bigger plan', () => {
  it('brings every paused person back, each in the activity log', async () => {
    await onPlan(t.storeA1, plans.full)
    expect(await paused('membership', t.storeA1)).toEqual([])
    expect(await paused('seller', t.storeA1)).toEqual([])
    expect(await paused('rider', t.storeA1)).toEqual([])
    expect((await logged(t.storeA1, 'member.plan_restored')).length).toBe(2)
    expect((await logged(t.storeA1, 'supplier.plan_restored')).length).toBe(1)
    expect((await logged(t.storeA1, 'rider.plan_restored')).length).toBe(2)
    expect(((await w.gql('staff', '{ me { acting { store { id } } } }')).data?.['me'] as { acting: unknown }).acting).not.toBeNull()
  })

  it('lets only one of two invitees accepting at once take the last seat', async () => {
    const held = await one(db.sql`select count(*)::int as id from membership where store_id = ${t.storeA1} and seller_id is null and role_key <> 'owner' and status = 'active' and paused_by is null`)
    const tight = await one(db.sql`insert into plan (partner_id, name, status) values (${t.partnerA}, 'Tight', 'live') returning id`)
    await entitle(tight, t.partnerA, { own_delivery: true, suppliers_enabled: true, products: 100, staff: Number(held) + 1, suppliers: 10, riders: 10 })
    await onPlan(t.storeA1, tight)
    const tokens = await Promise.all(
      ['race1@a.example', 'race2@a.example'].map(async (email) => {
        const userId = await one(db.sql`insert into "user" (partner_id, email, name, status) values (${t.partnerA}, ${email}, 'Racer', 'invited') returning id`)
        await db.sql`insert into membership (user_id, store_id, role_key, status) values (${userId}, ${t.storeA1}, 'staff', 'invited')`
        const invitation = await one(db.sql`insert into invitation (store_id, email, role_key, expires_at, invited_by_label) values (${t.storeA1}, ${email}, 'staff', ${later}, 'Olivia') returning id`)
        return withSystemScope(db.sql, (tx) => mintStoreInvitationToken(tx, invitation, now))
      }),
    )
    const answers = await Promise.all(tokens.map((token) => post('/api/auth/accept-invitation', { token, name: 'Racer', password: 'correct horse battery' })))
    expect(answers.map((a) => a['code'] ?? 'ok').sort()).toEqual(['PLAN_LIMIT', 'ok'])
    await onPlan(t.storeA1, plans.full)
  })
})

describe('isolation (caller kind × store × seller)', () => {
  it('never shows a store another store’s people, nor a supplier the merchant’s list', async () => {
    await schedule(t.storeB1, (await db.sql<{ plan_id: string }[]>`select plan_id from store where id = ${t.storeB1}`)[0]?.plan_id ?? '')
    const b1 = (await w.gql('bOwner', `{ planKeep { ${KEEP} } }`)).data?.['planKeep'] as Keep
    expect(b1.staff?.total).toBe(2)
    expect(b1.staff?.people.map((p) => p.id)).toContain(ids.b1Staff)
    expect(b1.staff?.people.map((p) => p.id)).not.toContain(ids.nia)
    expect(b1.suppliers).toBeNull()
    expect((await w.gql('a2Owner', `{ planKeep { ${KEEP} } }`)).data?.['planKeep']).toMatchObject({ staff: null, suppliers: null, riders: null })
    expect((await w.gql('supplier', `{ planKeep { ${KEEP} } }`)).code).toBe('FORBIDDEN')
    expect((await w.gql('a2Owner', `mutation K($ids: [ID!]!) { keepStaff(ids: $ids) { plan { name } } }`, { ids: [ids.nia] })).code).toBe('NOTHING_TO_KEEP')
    expect((await w.gql('bOwner', `mutation K($ids: [ID!]!) { keepStaff(ids: $ids) { plan { name } } }`, { ids: [ids.mo] })).code).toBe('NOT_FOUND')
    expect((await w.gql('bOwner', '{ myPausedStores }')).data?.['myPausedStores']).toEqual([])
  })
})

describe('a long list', () => {
  it('pages an area 100 at a time, with every kept id on the first answer', async () => {
    for (let i = 0; i < 101; i++) {
      const user = await one(db.sql`insert into "user" (partner_id, email, name, status) values (${t.partnerB}, ${`many${i}@b.example`}, ${`Many ${i}`}, 'active') returning id`)
      await db.sql`insert into membership (user_id, store_id, role_key, status) values (${user}, ${t.storeB1}, 'staff', 'active')`
    }
    const first = (await w.gql('bOwner', `{ planKeep { ${KEEP} } }`)).data?.['planKeep'] as Keep
    expect(first.staff).toMatchObject({ total: 103, paused: 102, next: 100 })
    expect(first.staff?.people).toHaveLength(100)
    expect(first.staff?.kept).toHaveLength(1)
    const page = 'query P($after: Int!) { planKeepPeople(area: "staff", after: $after) { next people { id kept } } }'
    const rest = (await w.gql('bOwner', page, { after: 100 })).data?.['planKeepPeople'] as { next: number | null; people: { id: string }[] }
    expect(rest).toMatchObject({ next: null })
    expect(rest.people).toHaveLength(3)
    expect(new Set([...(first.staff?.people ?? []), ...rest.people].map((p) => p.id)).size).toBe(103)
    expect((await w.gql('owner', page, { after: 0 })).data?.['planKeepPeople']).toBeNull()
  })
})
