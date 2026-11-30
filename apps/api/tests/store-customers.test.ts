import { graphql, type GraphQLSchema } from 'graphql'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { StoreContext } from '#apis/store/access'
import { storeSchema } from '#apis/store/schema'
import { resolveStoreStanding, storeHeader, supplierHeader } from '#auth/storeCaller'
import { createUserSession, storeCookieName } from '#auth/storeSession'
import { selectCatalogExport } from '#db/scoped/catalogExports'
import { withScope, withSystemScope } from '#db/scoped/index'
import { selectCustomerExportRows } from '#db/scoped/storeCustomers'
import { buildCustomerExport, ensureGuestCustomer } from '#engine/modules/customers/index'
import { customersCsv } from '#engine/modules/customers/exports'
import { catalogExportDeliverer } from '#jobs/queues/deliverers/catalogExport'
import { defaultRelayOptions, relayDue } from '#jobs/queues/outbox-relay'
import { activityLog } from '#saas/activity/index'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// Card #312 (SAPI 13), part 1: the store's customers, their groups, tags, notes and marketing consent, and the
// customers export (FIRST-RELEASE §7; DATA-MODEL §7.5): the merchant side's only, store by store (ACCESS §11).

let db: TestDatabase
let t: Tenants
type Who = 'owner' | 'manager' | 'staff' | 'supplier' | 'other'
const cookies = {} as Record<Who, string>

const facts = { requestId: 'r', ip: null, userAgent: null }
const gql = async (source: string, who: Who, as: { support?: 'read' } = {}) => {
  const headers: Record<string, string> = {
    cookie: `${storeCookieName}=${cookies[who]}`,
    [storeHeader]: who === 'other' ? t.storeA2 : t.storeA1,
    ...(who === 'supplier' ? { [supplierHeader]: t.sellerA1First } : {}),
  }
  const resolved = await resolveStoreStanding(db.sql, new Request('https://store.example/api/', { headers }), t.partnerA, new Date(), activityLog, facts)
  const standing = as.support && resolved.kind === 'acting'
    ? { ...resolved, caller: { ...resolved.caller, context: { ...resolved.caller.context, caller: { kind: 'support' as const, supportSessionId: crypto.randomUUID(), partnerUserId: crypto.randomUUID(), access: as.support } } } }
    : resolved
  const contextValue: StoreContext = { standing, partnerId: t.partnerA, sql: db.sql, activity: activityLog, facts, payments: null, secrets: null, now: () => new Date() }
  const result = await graphql({ schema: storeSchema as GraphQLSchema, source, contextValue })
  const refusal = result.errors?.[0]?.extensions
  return { data: result.data as Record<string, unknown> | null | undefined, code: refusal?.['code'] as string | undefined, field: refusal?.['field'] as string | undefined }
}

/** A placed order, paid unless it says otherwise, for a customer or a guest. */
const order = async (number: string, o: { storeId?: string; customerId?: string | null; email: string | null; phone?: string | null; city: string; total: number; refunded?: number; paid?: boolean; currency?: string; test?: boolean }) => {
  const storeId = o.storeId ?? t.storeA1
  const [row] = await db.sql<{ id: string }[]>`
    insert into "order" (store_id, customer_id, state, payment_state, currency, number, placed_at, subtotal_amount, shipping_amount, total_amount, refunded_amount, payment_method, email, phone, shipping_address)
    values (${storeId}, ${o.customerId ?? null}, 'placed', ${o.paid === false ? 'pending' : o.refunded ? 'partly_refunded' : 'paid'}, ${o.currency ?? 'INR'}, ${number}, now(), ${o.total}, 0, ${o.total}, ${o.refunded ?? 0},
      ${o.paid === false ? 'cod' : 'stripe'}, ${o.email}, ${o.phone ?? null},
      ${db.sql.json({ name: 'Priya Shah', line1: '1 Road', line2: null, city: o.city, region: 'MH', postalCode: '411001', country: 'IN', phone: null })})
    returning id`
  if (o.test) {
    await db.sql`insert into payment (order_id, store_id, provider, kind, state, amount, currency, mode) values (${row?.id ?? ''}, ${storeId}, 'stripe', 'card', 'captured', ${o.total}, 'INR', 'test')`
  }
  return row?.id ?? ''
}

const customerId = async (email: string, storeId = t.storeA1) => (await db.sql<{ id: string }[]>`select id from customer where store_id = ${storeId} and email = ${email}`)[0]?.id ?? ''
const entries = (action: string) => db.sql<{ target_id: string; customer_id: string | null; changes: unknown; reason: string | null }[]>`
  select target_id, customer_id, changes, reason from activity_log where action = ${action} order by occurred_at`

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  await db.sql`update seller set access_level = 'vendor-orders-fulfil' where id = ${t.sellerA1First}`
  const person = async (email: string, role: string, seller: string | null = null, storeId = t.storeA1) => {
    const [u] = await db.sql<{ id: string }[]>`insert into "user" (partner_id, email, name, status) values (${t.partnerA}, ${email}, ${email.split('@')[0] ?? ''}, 'active') returning id`
    await db.sql`insert into membership (user_id, store_id, seller_id, role_key, status) values (${u?.id ?? ''}, ${storeId}, ${seller}, ${role}, 'active')`
    return withSystemScope(db.sql, (tx) => createUserSession(tx, { id: u?.id ?? '', partnerId: t.partnerA }, new Date()))
  }
  cookies.owner = await person('owner@a1.example', 'owner')
  cookies.manager = await person('manager@a1.example', 'manager')
  cookies.staff = await person('staff@a1.example', 'staff')
  cookies.supplier = await person('anand@a1.example', 'supplier-admin', t.sellerA1First)
  cookies.other = await person('owner@a2.example', 'owner', null, t.storeA2)

  // Priya has an account; Ravi bought as a guest twice, once by number only; Meera's test order makes no customer.
  await db.sql`update customer set name = 'Priya Shah', phone = '+919800000001', phone_verified_at = now(), tags = '{VIP}' where id = ${t.customerA1}`
  await order('A-1', { customerId: t.customerA1, email: 'priya@example.com', city: 'Pune', total: 5000, refunded: 1000 })
  await order('A-2', { customerId: t.customerA1, email: 'priya@example.com', city: 'Pune', total: 2000, currency: 'USD' })
  await order('A-3', { email: 'ravi@example.com', city: 'Delhi', total: 3000, paid: false })
  await order('A-4', { email: null, phone: '+919800000002', city: 'Mumbai', total: 1500 })
  await order('A-5', { email: 'meera@example.com', city: 'Goa', total: 900, test: true })
  await order('B-1', { storeId: t.storeA2, customerId: t.customerA2, email: 'priya@example.com', city: 'Chennai', total: 7000 })
  await withSystemScope(db.sql, async (tx) => {
    await ensureGuestCustomer(tx, { storeId: t.storeA1, email: 'ravi@example.com', phone: '+919800000003', name: 'Ravi Kumar', now: new Date() })
    await ensureGuestCustomer(tx, { storeId: t.storeA1, email: 'ravi@example.com', phone: null, name: 'Ravi K', now: new Date() })
    await ensureGuestCustomer(tx, { storeId: t.storeA1, email: null, phone: '+919800000002', name: 'Sunil Rao', now: new Date() })
    await ensureGuestCustomer(tx, { storeId: t.storeA1, email: 'priya@example.com', phone: null, name: 'Someone else', now: new Date() })
    // The same guest in another store is that store's own customer.
    await ensureGuestCustomer(tx, { storeId: t.storeA2, email: 'ravi@example.com', phone: null, name: 'Ravi in A2', now: new Date() })
  })
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

const list = async (who: Who, args = '') =>
  (await gql(`{ customers${args} { nodes { name email phone hasAccount tags city orders spent { amount currency } } } }`, who)).data?.['customers'] as { nodes: Record<string, unknown>[] } | null

describe('the customers list', () => {
  it('holds everyone who has bought or been added, newest first, with their orders and what they paid less refunds', async () => {
    const page = await list('staff')
    expect(page?.nodes).toEqual([
      { name: 'Sunil Rao', email: null, phone: '+919800000002', hasAccount: false, tags: [], city: 'Mumbai', orders: 1, spent: [{ amount: '1500', currency: 'INR' }] },
      // A guest's row keeps the email only, so a number typed at checkout links nothing until it is proven.
      { name: 'Ravi Kumar', email: 'ravi@example.com', phone: null, hasAccount: false, tags: [], city: 'Delhi', orders: 1, spent: [] },
      { name: 'Priya Shah', email: 'priya@example.com', phone: '+919800000001', hasAccount: true, tags: ['VIP'], city: 'Pune', orders: 2, spent: [{ amount: '4000', currency: 'INR' }, { amount: '2000', currency: 'USD' }] },
    ])
    expect((await gql('{ customerCount }', 'staff')).data?.['customerCount']).toBe(3)
    // A guest's order isn't linked to the account its email might later prove (ACCESS §2.1).
    expect((await db.sql`select 1 from "order" where customer_id is not null and number in ('A-3', 'A-4')`)).toHaveLength(0)
  })

  it('searches names, emails, numbers and tags, and pages', async () => {
    expect((await list('owner', '(search: "vip")'))?.nodes.map((n) => n.name)).toEqual(['Priya Shah'])
    expect((await list('owner', '(search: "9800000002")'))?.nodes.map((n) => n.name)).toEqual(['Sunil Rao'])
    expect((await list('owner', '(search: "%")'))?.nodes).toEqual([])
    const first = (await gql('{ customers(first: 2) { nodes { name } pageInfo { hasNextPage endCursor } } }', 'owner')).data?.['customers'] as { nodes: { name: string }[]; pageInfo: { hasNextPage: boolean; endCursor: string } }
    expect([first.nodes.length, first.pageInfo.hasNextPage]).toEqual([2, true])
    const next = (await gql(`{ customers(first: 2, after: "${first.pageInfo.endCursor}") { nodes { name } } }`, 'owner')).data?.['customers'] as { nodes: { name: string }[] }
    expect(next.nodes.map((n) => n.name)).toEqual(['Priya Shah'])
  })

  it('opens a customer with contact, consent, groups and their newest orders', async () => {
    const found = (await gql(`{ customer(id: "${t.customerA1}") { name emailVerified phoneVerified hasAccount note consent { state source channels } groupIds addresses { city } lastShipTo { orderNumber address { line1 city } } ordersCount orders { number total { amount currency } } } }`, 'staff')).data?.['customer']
    expect(found).toEqual({
      name: 'Priya Shah', emailVerified: false, phoneVerified: true, hasAccount: true, note: null, consent: { state: 'not_asked', source: null, channels: [] }, groupIds: [], addresses: [], lastShipTo: { orderNumber: 'A-2', address: { line1: '1 Road', city: 'Pune' } }, ordersCount: 2,
      orders: [{ number: 'A-2', total: { amount: '2000', currency: 'USD' } }, { number: 'A-1', total: { amount: '5000', currency: 'INR' } }],
    })
  })

  it('pages a customer’s orders newest first with how each was paid, and shows none to a supplier or another store', async () => {
    type Paged = { customer: { orderPage: { nodes: { number: string; paymentState: string; paymentMethod: string | null }[]; pageInfo: { hasNextPage: boolean; endCursor: string } } } | null }
    const page = async (who: Who, args: string) => ((await gql(`{ customer(id: "${t.customerA1}") { orderPage(${args}) { nodes { number paymentState paymentMethod } pageInfo { hasNextPage endCursor } } } }`, who)).data as Paged | null)?.customer ?? null
    const first = await page('staff', 'first: 1')
    expect(first?.orderPage.nodes).toEqual([{ number: 'A-2', paymentState: 'paid', paymentMethod: 'stripe' }])
    expect(first?.orderPage.pageInfo.hasNextPage).toBe(true)
    const next = await page('staff', `first: 1, after: "${first?.orderPage.pageInfo.endCursor ?? ''}"`)
    expect(next?.orderPage.nodes.map((o) => o.number)).toEqual(['A-1'])
    expect(next?.orderPage.pageInfo.hasNextPage).toBe(false)
    const ravi = await customerId('ravi@example.com')
    const guest = (await gql(`{ customer(id: "${ravi}") { orderPage { nodes { number paymentState paymentMethod } } } }`, 'owner')).data as { customer: { orderPage: { nodes: unknown[] } } }
    expect(guest.customer.orderPage.nodes).toEqual([{ number: 'A-3', paymentState: 'pending', paymentMethod: 'cod' }])
    expect(await page('supplier', 'first: 5')).toBeNull()
    expect(await page('other', 'first: 5')).toBeNull()
    expect((await gql(`{ customer(id: "${t.customerA1}") { orderPage(after: "nonsense") { nodes { number } } } }`, 'staff')).code).toBe('INVALID_CURSOR')
  })
})

describe('guest buyers', () => {
  it('makes one row a guest a store: never a second for the same email, never another store’s, never over an account', async () => {
    const rows = await db.sql<{ store_id: string; name: string | null; status: string }[]>`select store_id, name, status from customer where email in ('ravi@example.com', 'priya@example.com') order by store_id, name`
    expect(rows.filter((r) => r.store_id === t.storeA1).map((r) => [r.name, r.status]).sort()).toEqual([['Priya Shah', 'active'], ['Ravi Kumar', 'unverified']])
    expect(rows.filter((r) => r.store_id === t.storeA2).map((r) => r.name ?? '').sort()).toEqual(['', 'Ravi in A2'])
  })

  it('backfills guests who bought before 0074, once each, leaving test orders and existing customers alone', async () => {
    const sql = readFileSync(new URL('../migrations/0074_customers.sql', import.meta.url), 'utf8')
    const backfill = /insert into customer \(store_id, email, phone, name, status, created_at\)[\s\S]*?on conflict do nothing;/.exec(sql)?.[0]
    if (!backfill) throw new Error('0074 has no backfill')
    await order('B1-1', { storeId: t.storeB1, email: 'kiran@example.com', city: 'Kochi', total: 100 })
    await order('B1-2', { storeId: t.storeB1, email: 'kiran@example.com', city: 'Kochi', total: 100 })
    await order('B1-3', { storeId: t.storeB1, email: null, phone: '+919800000077', city: 'Kochi', total: 100 })
    await order('B1-4', { storeId: t.storeB1, email: 'tester@example.com', city: 'Kochi', total: 100, test: true })
    await order('B1-5', { storeId: t.storeB1, email: 'priya@example.com', city: 'Kochi', total: 100 })
    await db.sql.unsafe(backfill)
    await db.sql.unsafe(backfill)
    expect(await db.sql`select coalesce(email, phone) as who, status from customer where store_id = ${t.storeB1} order by 1`).toEqual([
      { who: '+919800000077', status: 'unverified' },
      { who: 'kiran@example.com', status: 'unverified' },
      { who: 'priya@example.com', status: 'active' },
    ])
  })
})

describe('adding and changing a customer', () => {
  it('adds one with no email sent, opens the existing one for a known email, and refuses a number another has', async () => {
    const added = (await gql('mutation { addCustomer(name: " Alex Morgan ", email: "Alex@Example.com") { id existed } }', 'staff')).data?.['addCustomer'] as { id: string; existed: boolean }
    expect(added.existed).toBe(false)
    expect(await db.sql`select name, email, status, consent_source from customer where id = ${added.id}`).toEqual([{ name: 'Alex Morgan', email: 'alex@example.com', status: 'unverified', consent_source: 'added_by_hand' }])
    expect(await db.sql`select 1 from outbox where kind = 'email'`).toHaveLength(0)
    expect((await gql('mutation { addCustomer(name: "Priya", email: "priya@example.com") { id existed } }', 'staff')).data?.['addCustomer']).toEqual({ id: t.customerA1, existed: true })
    expect((await gql('mutation { addCustomer(name: "X", email: "x@example.com", phone: "+919800000001") { id } }', 'staff')).code).toBe('NUMBER_TAKEN')
    expect((await gql('mutation { addCustomer(name: "X", email: "not an email") { id } }', 'staff')).code).toBe('INVALID_INPUT')
    expect((await entries('customer.added')).map((e) => [e.target_id, e.customer_id])).toEqual([[added.id, added.id]])
  })

  it('adds one with a full address as their default, with none as before, and refuses a partial one naming its field (#1602)', async () => {
    const add = (email: string, address: string) => gql(`mutation { addCustomer(name: "Mira", email: "${email}"${address}) { id } }`, 'staff')
    const withAddress = (await add('mira@example.com', ', address: { name: "Mira", line1: "4 Park Rd", city: "Pune", country: "in" }')).data?.['addCustomer'] as { id: string }
    const saved = (await gql(`{ customer(id: "${withAddress.id}") { addresses { line1 city country isDefault } } }`, 'staff')).data?.['customer']
    expect(saved).toEqual({ addresses: [{ line1: '4 Park Rd', city: 'Pune', country: 'IN', isDefault: true }] })
    const without = (await add('mira2@example.com', '')).data?.['addCustomer'] as { id: string }
    expect((await gql(`{ customer(id: "${without.id}") { addresses { line1 } } }`, 'staff')).data?.['customer']).toEqual({ addresses: [] })
    const partial = await add('mira3@example.com', ', address: { name: "Mira", line1: "", city: "Pune", country: "IN" }')
    expect([partial.code, partial.field]).toEqual(['INVALID_INPUT', 'address'])
    expect((await add('mira4@example.com', ', address: { name: "Mira", line1: "4 Park Rd", city: "Pune", country: "India" }')).field).toBe('country')
    expect(await db.sql`select 1 from customer where email in ('mira3@example.com', 'mira4@example.com')`).toHaveLength(0)
  })

  it('changes the name, an unproven number and the default address, never a number the shopper proved', async () => {
    const id = await customerId('ravi@example.com')
    const edit = (args: string) => gql(`mutation { updateCustomer(id: "${id}"${args}) }`, 'manager')
    expect((await edit(', name: "Ravi Kumar", phone: "+91 98000 00009", address: { name: "Ravi", line1: "2 Lane", city: "Agra", country: "in" }')).data?.['updateCustomer']).toBe(true)
    const pin = () => db.sql<{ latitude: number | null; longitude: number | null }[]>`select latitude, longitude from customer_address where customer_id = ${id} and is_default_shipping`
    await db.sql`update customer_address set latitude = 27.17, longitude = 78.04 where customer_id = ${id} and is_default_shipping`
    expect((await edit(', address: { name: "Ravi K", line1: "2 Lane", city: "Agra", country: "IN", phone: "+91 98000 00009" }')).data?.['updateCustomer']).toBe(true)
    expect(await pin()).toEqual([{ latitude: 27.17, longitude: 78.04 }])
    expect((await edit(', address: { name: "Ravi", line1: "3 Lane", city: "Agra", country: "IN" }')).data?.['updateCustomer']).toBe(true)
    // The pin stays while the place does, and goes with it (#814).
    expect(await pin()).toEqual([{ latitude: null, longitude: null }])
    const after = (await gql(`{ customer(id: "${id}") { phone city addresses { line1 isDefault } } }`, 'staff')).data?.['customer']
    expect(after).toEqual({ phone: '+919800000009', city: 'Agra', addresses: [{ line1: '3 Lane', isDefault: true }] })
    expect((await gql(`mutation { updateCustomer(id: "${t.customerA1}", phone: "+919800000010") }`, 'manager')).code).toBe('VERIFIED')
    expect((await edit(', phone: "+919800000001"')).code).toBe('NUMBER_TAKEN')
    expect((await edit(', name: "  "')).code).toBe('INVALID_INPUT')
    // The fields that changed, never their values (LOGGING §4.1).
    expect((await entries('customer.edited'))[0]?.changes).toEqual(['phone', 'address'].map((field) => ({ field, before: null, after: 'changed', redacted: false })))
  })

  it('adds the store’s country code to a number typed without one, and names the field of every refusal (#1040)', async () => {
    await db.sql`update store set country = 'IN' where id = ${t.storeA1}`
    const phoneOf = async (email: string) => (await db.sql<{ phone: string | null }[]>`select phone from customer where store_id = ${t.storeA1} and email = ${email}`)[0]?.phone
    const add = (email: string, phone: string, name = 'Asha') => gql(`mutation { addCustomer(name: "${name}", email: "${email}", phone: "${phone}") { id } }`, 'staff')

    expect((await add('asha1@example.com', '9861212313')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('asha1@example.com')).toBe('+919861212313')
    expect((await add('asha2@example.com', '09861212314')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('asha2@example.com')).toBe('+919861212314')
    expect((await add('asha3@example.com', '+1 415 555 0100')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('asha3@example.com')).toBe('+14155550100')
    expect((await add('asha6@example.com', '0091 98612 12319')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('asha6@example.com')).toBe('+919861212319')
    // Typed with its code but no +, it is a longer national number: the store's code goes in front.
    expect((await add('asha7@example.com', '919861212320')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('asha7@example.com')).toBe('+91919861212320')
    // #1600's steps: a + in the email and a ten-digit number with a space are valid, and the customer is added.
    expect((await add('steve+test@example.com', '98765 43210', 'Steve Johnson')).data?.['addCustomer']).toBeTruthy()
    expect(await phoneOf('steve+test@example.com')).toBe('+919876543210')
    expect(await add('asha4@example.com', '00')).toMatchObject({ code: 'INVALID_INPUT', field: 'phone' })
    expect(await add('asha4@example.com', '12')).toMatchObject({ code: 'INVALID_INPUT', field: 'phone' })
    expect(await add('asha4@example.com', '9861212313')).toMatchObject({ code: 'NUMBER_TAKEN', field: 'phone' })
    expect(await add('asha4@example.com', '', ' ')).toMatchObject({ code: 'INVALID_INPUT', field: 'name' })
    expect(await add('not an email', '')).toMatchObject({ code: 'INVALID_INPUT', field: 'email' })

    const id = await customerId('asha1@example.com')
    const edit = (args: string) => gql(`mutation { updateCustomer(id: "${id}"${args}) }`, 'manager')
    expect((await edit(', phone: "9861212315"')).data?.['updateCustomer']).toBe(true)
    expect(await phoneOf('asha1@example.com')).toBe('+919861212315')
    expect((await edit(', phone: "09861212316"')).data?.['updateCustomer']).toBe(true)
    expect(await phoneOf('asha1@example.com')).toBe('+919861212316')
    expect((await edit(', phone: "+1 415 555 0101"')).data?.['updateCustomer']).toBe(true)
    expect(await phoneOf('asha1@example.com')).toBe('+14155550101')
    expect(await edit(', phone: "12"')).toMatchObject({ code: 'INVALID_INPUT', field: 'phone' })
    expect(await edit(', phone: "9861212314"')).toMatchObject({ code: 'NUMBER_TAKEN', field: 'phone' })
    expect(await edit(', name: "  "')).toMatchObject({ code: 'INVALID_INPUT', field: 'name' })
    expect(await edit(', address: { name: "Asha", line1: "", city: "Pune", country: "IN" }')).toMatchObject({ code: 'INVALID_INPUT', field: 'address' })
    expect(await edit(', address: { name: "Asha", line1: "1 Lane", city: "Pune", country: "XX" }')).toMatchObject({ code: 'INVALID_INPUT', field: 'country' })
    expect(await gql(`mutation { updateCustomer(id: "${t.customerA1}", phone: "9861212317") }`, 'manager')).toMatchObject({ code: 'VERIFIED', field: 'phone' })

    // No country on the store: nothing to add, so a bare number is refused by name.
    await db.sql`update store set country = null where id = ${t.storeA1}`
    expect(await add('asha5@example.com', '9861212318')).toMatchObject({ code: 'INVALID_INPUT', field: 'phone' })
  })

  it('keeps tags, a team note and a recorded stop, logging none of their text', async () => {
    expect((await gql(`mutation { setCustomerTags(id: "${t.customerA1}", tags: ["VIP", " Repeat ", "vip"]) }`, 'staff')).data?.['setCustomerTags']).toEqual(['VIP', 'Repeat'])
    expect((await gql(`mutation { setCustomerTags(id: "${t.customerA1}", tags: ["${'x'.repeat(25)}"]) }`, 'staff')).code).toBe('INVALID_INPUT')
    expect((await gql(`mutation { setCustomerNote(id: "${t.customerA1}", note: "Prefers gift wrap") }`, 'staff')).data?.['setCustomerNote']).toBe(true)
    await db.sql`update customer set consent_state = 'opted_in', consent_source = 'checkout', consent_channels = '{email,sms}' where id = ${t.customerA1}`
    expect((await gql(`mutation { recordMarketingStop(id: "${t.customerA1}") }`, 'staff')).data?.['recordMarketingStop']).toBe(true)
    const found = (await gql(`{ customer(id: "${t.customerA1}") { tags note consent { state source channels } } }`, 'staff')).data?.['customer']
    expect(found).toEqual({ tags: ['VIP', 'Repeat'], note: 'Prefers gift wrap', consent: { state: 'stopped', source: 'recorded_by_store', channels: [] } })
    const logged = JSON.stringify(await db.sql`select changes, reason from activity_log where action like 'customer.%'`)
    expect(logged).not.toMatch(/gift wrap|Repeat/)
    expect((await entries('customer.consent_recorded'))[0]?.changes).toEqual([{ field: 'consent', before: 'opted_in', after: 'stopped', redacted: false }])
  })
})

describe('customer groups', () => {
  it('makes, renames and deletes groups, names unique whatever their case, and sets a customer’s groups', async () => {
    const make = async (name: string) => (await gql(`mutation { createGroup(name: "${name}") }`, 'staff'))
    const vip = (await make('Wholesale')).data?.['createGroup'] as string
    const press = (await make('Press')).data?.['createGroup'] as string
    expect((await make('wholesale')).code).toBe('NAME_TAKEN')
    expect((await gql(`mutation { setCustomerGroups(id: "${t.customerA1}", groupIds: ["${vip}", "${press}"]) }`, 'staff')).data?.['setCustomerGroups']).toHaveLength(2)
    expect((await list('staff', `(groupId: "${press}")`))?.nodes.map((n) => n.name)).toEqual(['Priya Shah'])
    expect((await gql(`mutation { updateGroup(id: "${vip}", name: "Trade", description: "Shops that resell") }`, 'staff')).data?.['updateGroup']).toBe(true)
    expect((await gql('{ customerGroups { name description members } }', 'staff')).data?.['customerGroups']).toEqual([
      { name: 'Press', description: null, members: 1 },
      { name: 'Trade', description: 'Shops that resell', members: 1 },
    ])
    expect((await gql(`mutation { deleteGroup(id: "${press}") }`, 'staff')).data?.['deleteGroup']).toBe(true)
    expect((await gql(`{ customer(id: "${t.customerA1}") { groupIds } }`, 'staff')).data?.['customer']).toEqual({ groupIds: [vip] })
    expect((await make('Press')).code).toBeUndefined()
  })
})

describe('across stores and callers (ACCESS §11)', () => {
  it('shows another store none of this store’s customers, groups or counts, and lets it change none of them', async () => {
    const theirs = await list('other')
    expect(theirs?.nodes.map((n) => [n.name, n.city, n.orders])).toEqual([['Ravi in A2', null, 0], [null, 'Chennai', 1]])
    expect((await gql('{ customerCount customerGroups { id } }', 'other')).data).toEqual({ customerCount: 2, customerGroups: [] })
    expect((await gql(`{ customer(id: "${t.customerA1}") { id } }`, 'other')).data?.['customer']).toBeNull()
    const group = (await gql('{ customerGroups { id } }', 'owner')).data?.['customerGroups'] as { id: string }[]
    for (const m of [
      `setCustomerNote(id: "${t.customerA1}", note: "x")`,
      `setCustomerTags(id: "${t.customerA1}", tags: ["x"])`,
      `recordMarketingStop(id: "${t.customerA1}")`,
      `updateCustomer(id: "${t.customerA1}", name: "x")`,
      `setCustomerGroups(id: "${t.customerA1}", groupIds: [])`,
      `updateGroup(id: "${group[0]?.id ?? ''}", name: "x")`,
      `deleteGroup(id: "${group[0]?.id ?? ''}")`,
    ]) {
      expect((await gql(`mutation { ${m} }`, 'other')).code, m).toBe('NOT_FOUND')
    }
    // Its own customer can't be put in this store's group either.
    expect((await gql(`mutation { setCustomerGroups(id: "${t.customerA2}", groupIds: ["${group[0]?.id ?? ''}"]) }`, 'other')).code).toBe('NOT_FOUND')
    expect(await db.sql`select 1 from customer_group_member where store_id = ${t.storeA2}`).toHaveLength(0)
  })

  it('refuses a supplier every customers query and mutation', async () => {
    for (const q of ['{ customers { nodes { id } } }', '{ customerCount }', `{ customer(id: "${t.customerA1}") { id } }`, '{ customerGroups { id } }', '{ customerExports { id } }']) {
      expect((await gql(q, 'supplier')).code, q).toBe('FORBIDDEN')
    }
    for (const m of ['addCustomer(name: "x", email: "x@example.com") { id }', `setCustomerNote(id: "${t.customerA1}", note: "x")`, 'createGroup(name: "x")', 'exportCustomers']) {
      expect((await gql(`mutation { ${m} }`, 'supplier')).code, m).toBe('FORBIDDEN')
    }
  })

  it('keeps the tables away from a supplier’s role and refuses a read-only support session every change', async () => {
    const supplier = { caller: { kind: 'person' as const, userId: crypto.randomUUID(), sessionId: '' }, partnerId: t.partnerA, storeId: t.storeA1, sellerScope: { kind: 'seller' as const, sellerId: t.sellerA1First }, subscription: 'active' as const }
    for (const table of ['customer', 'customer_group', 'customer_group_member']) {
      await expect(withScope(db.sql, supplier, (tx) => tx.unsafe(`select 1 from ${table} limit 1`)), table).rejects.toThrow(/permission denied/i)
    }
    expect((await gql(`mutation { setCustomerNote(id: "${t.customerA1}", note: "x") }`, 'owner', { support: 'read' })).code).toBe('READ_ONLY')
    expect((await gql('mutation { createGroup(name: "Support") }', 'owner', { support: 'read' })).code).toBe('READ_ONLY')
    expect((await gql('mutation { exportCustomers }', 'owner', { support: 'read' })).code).toBe('FORBIDDEN')
    expect((await gql('{ customers { nodes { id } } }', 'owner', { support: 'read' })).code).toBeUndefined()
  })
})

describe('the customers export', () => {
  const relay = () => relayDue(db.sql, { 'export.catalog': catalogExportDeliverer(db.sql) }, { ...defaultRelayOptions, now: () => new Date(Date.now() + 1000) })

  it('gives Staff a file of the list the filter chooses, a row a currency, and reads it back only for the asker', async () => {
    const asked = await gql('mutation { exportCustomers(search: "priya") }', 'staff')
    const id = asked.data?.['exportCustomers'] as string
    await relay()
    const file = (await gql(`{ customerExport(id: "${id}") { state rows csv } }`, 'staff')).data?.['customerExport'] as { state: string; rows: number; csv: string }
    expect([file.state, file.rows]).toEqual(['done', 1])
    expect(file.csv.split('\n')).toEqual([
      'name,email,phone,street address,"flat, floor or building",city,state or region,postal code,country,orders,spent,currency,tags,groups,note,marketing consent',
      // A number's + is kept as text, never run as a formula (core/csv).
      "Priya Shah,priya@example.com,'+919800000001,1 Road,,Pune,MH,411001,IN,2,40.00,INR,VIP; Repeat,Trade,Prefers gift wrap,stopped",
      "Priya Shah,priya@example.com,'+919800000001,1 Road,,Pune,MH,411001,IN,2,20.00,USD,VIP; Repeat,Trade,Prefers gift wrap,stopped",
    ])
    for (const who of ['owner', 'other'] as const) expect((await gql(`{ customerExport(id: "${id}") { id } }`, who)).data?.['customerExport'], who).toBeNull()
    expect((await gql(`{ orderExport(id: "${id}") { id } }`, 'staff')).data?.['orderExport']).toBeNull()
    expect((await entries('customer.exported'))[0]?.changes).toEqual([{ field: 'filter', before: null, after: '{"groupId":null,"search":"searched"}', redacted: false }])
  })

  it('carries the whole address and the note: the saved default over an order’s address, a note with commas and line breaks in one cell (#1601)', async () => {
    const merchant = { caller: { kind: 'person' as const, userId: crypto.randomUUID(), sessionId: '' }, partnerId: t.partnerA, storeId: t.storeA1, sellerScope: { kind: 'all' as const }, subscription: 'active' as const }
    const csvFor = (search: string) =>
      withScope(db.sql, merchant, async (tx) => customersCsv(await selectCustomerExportRows(tx, t.storeA1, { groupId: null, search }, 10), null).split('\n').slice(1))
    const note = 'Likes "gift wrap", ring\ntwice'
    const [saved] = await db.sql<{ id: string }[]>`insert into customer (store_id, email, name, status, note) values (${t.storeA1}, 'zed1601@example.com', 'Zed Saved', 'unverified', ${note}) returning id`
    const [orderOnly] = await db.sql<{ id: string }[]>`insert into customer (store_id, email, name, status) values (${t.storeA1}, 'yan1601@example.com', 'Yan Order', 'unverified') returning id`
    const [empty] = await db.sql<{ id: string }[]>`insert into customer (store_id, email, name, status) values (${t.storeA1}, 'xia1601@example.com', 'Xia Bare', 'unverified') returning id`
    try {
      await db.sql`insert into customer_address (customer_id, store_id, name, line1, line2, city, region, postal_code, country, is_default_shipping)
        values (${saved?.id ?? ''}, ${t.storeA1}, 'Zed', '4 Park Rd', 'Flat 2', 'Bengaluru', 'KA', '560001', 'IN', true)`
      await order('Z-1', { customerId: saved?.id ?? null, email: 'zed1601@example.com', city: 'Pune', total: 1000 })
      await order('Y-1', { customerId: orderOnly?.id ?? null, email: 'yan1601@example.com', city: 'Delhi', total: 500 })
      expect(await csvFor('Zed Saved')).toEqual(['Zed Saved,zed1601@example.com,,4 Park Rd,Flat 2,Bengaluru,KA,560001,IN,1,10.00,INR,,,"Likes ""gift wrap"", ring', 'twice",not_asked'])
      expect(await csvFor('Yan Order')).toEqual(['Yan Order,yan1601@example.com,,1 Road,,Delhi,MH,411001,IN,1,5.00,INR,,,,not_asked'])
      expect(await csvFor('Xia Bare')).toEqual(['Xia Bare,xia1601@example.com,,,,,,,,0,,,,,,not_asked'])
    } finally {
      await db.sql`delete from "order" where number in ('Z-1', 'Y-1')`
      await db.sql`delete from customer_address where customer_id in (${saved?.id ?? ''}, ${orderOnly?.id ?? ''}, ${empty?.id ?? ''})`
      await db.sql`delete from customer where id in (${saved?.id ?? ''}, ${orderOnly?.id ?? ''}, ${empty?.id ?? ''})`
    }
  })

  it('picks the same saved address as the panel: the default first, else the newest (#1601)', async () => {
    const merchant = { caller: { kind: 'person' as const, userId: crypto.randomUUID(), sessionId: '' }, partnerId: t.partnerA, storeId: t.storeA1, sellerScope: { kind: 'all' as const }, subscription: 'active' as const }
    const addressCell = (search: string) =>
      withScope(db.sql, merchant, async (tx) => customersCsv(await selectCustomerExportRows(tx, t.storeA1, { groupId: null, search }, 10), null).split('\n')[1]?.split(',')[5])
    const [newest] = await db.sql<{ id: string }[]>`insert into customer (store_id, email, name, status) values (${t.storeA1}, 'ann1601@example.com', 'Ann Newest', 'unverified') returning id`
    const [flagged] = await db.sql<{ id: string }[]>`insert into customer (store_id, email, name, status) values (${t.storeA1}, 'ben1601@example.com', 'Ben Flagged', 'unverified') returning id`
    const [ann, ben] = [newest?.id ?? '', flagged?.id ?? '']
    try {
      for (const [customer, city, isDefault, at] of [[ann, 'Old City', false, '2026-01-01'], [ann, 'New City', false, '2026-06-01'], [ben, 'Default City', true, '2026-01-01'], [ben, 'Later City', false, '2026-06-01']] as const) {
        await db.sql`insert into customer_address (customer_id, store_id, name, line1, city, country, is_default_shipping, created_at) values (${customer}, ${t.storeA1}, 'x', '1 Road', ${city}, 'IN', ${isDefault}, ${at})`
      }
      expect(await addressCell('Ann Newest')).toBe('New City')
      expect(await addressCell('Ben Flagged')).toBe('Default City')
    } finally {
      await db.sql`delete from customer_address where customer_id in (${ann}, ${ben})`
      await db.sql`delete from customer where id in (${ann}, ${ben})`
    }
  })

  it('gives another store’s export none of this store’s customers, and cuts a file at its cap', async () => {
    const id = (await gql('mutation { exportCustomers }', 'other')).data?.['exportCustomers'] as string
    await relay()
    const file = (await gql(`{ customerExport(id: "${id}") { csv } }`, 'other')).data?.['customerExport'] as { csv: string }
    expect(file.csv.split('\n')).toHaveLength(3)
    expect(file.csv).toContain('Chennai')
    const mine = (await gql('mutation { exportCustomers }', 'owner')).data?.['exportCustomers'] as string
    const merchant = { caller: { kind: 'person' as const, userId: crypto.randomUUID(), sessionId: '' }, partnerId: t.partnerA, storeId: t.storeA1, sellerScope: { kind: 'all' as const }, subscription: 'active' as const }
    const built = await withScope(db.sql, merchant, async (tx) => {
      const job = await selectCatalogExport(tx, t.storeA1, mine)
      if (!job) throw new Error('no job')
      return buildCustomerExport(tx, job, 2)
    })
    expect([built.rows, built.truncated, built.csv.split('\n').at(-1)]).toEqual([2, true, 'Cut at 2 customers: narrow the filter for the rest.'])
  })
})
