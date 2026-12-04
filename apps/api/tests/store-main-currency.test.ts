import { graphql, type GraphQLSchema } from 'graphql'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { StoreContext } from '#apis/store/access'
import { storeSchema } from '#apis/store/schema'
import { resolveStoreStanding, storeHeader } from '#auth/storeCaller'
import { createUserSession, storeCookieName } from '#auth/storeSession'
import type { SellerScope, StoreCaller, TenantContext } from '#core/tenancy'
import { withScope, withSystemScope } from '#db/scoped/index'
import { ratesRefreshDeliverer, ratesRefreshKind } from '#jobs/queues/deliverers/ratesRefresh'
import type { Effect } from '#jobs/queues/outbox-relay'
import { activityLog } from '#saas/activity/index'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// Card #1825: the Owner changes the main currency until the first order, every price converted at the reference rate and
// rounded (CATALOG "Currencies"); a price already typed in the new currency stays.

let db: TestDatabase
let t: Tenants
const now = new Date('2026-12-01T09:00:00Z')
type Who = 'owner' | 'manager'
const cookies: Record<Who, string> = { owner: '', manager: '' }
const people: Record<Who, string> = { owner: '', manager: '' }
const ids = { kurta: '', kurtaVersion: '', typedVersion: '', vendorVersion: '', extra: '', offer: '', warehouse: '', market: '', otherVersion: '', otherOffer: '' }

const effect: Effect = { id: 'e1', kind: ratesRefreshKind, idempotencyKey: 'rates:1', payload: {}, partnerId: null, storeId: null, attempt: 1 }
const one = async <T>(rows: Promise<T[]>): Promise<T> => {
  const [row] = await rows
  if (!row) throw new Error('no row')
  return row
}

const version = async (name: string, sellerId: string | null, prices: [string, number, number | null][], storeId = t.storeA1) => {
  const product = await one(db.sql<{ id: string }[]>`insert into product (store_id, seller_id, name, slug) values (${storeId}, ${sellerId}, ${name}, ${name.toLowerCase()}) returning id`)
  const v = await one(db.sql<{ id: string }[]>`insert into product_version (store_id, product_id, sku, position) values (${storeId}, ${product.id}, ${name}, 0) returning id`)
  for (const [currency, amount, compareAt] of prices) {
    await db.sql`insert into version_price (version_id, store_id, currency, amount, compare_at_amount) values (${v.id}, ${storeId}, ${currency}, ${amount}, ${compareAt})`
  }
  return { product: product.id, version: v.id }
}

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  await db.sql`update store set pricing_currency = 'USD' where id = ${t.storeA1}`
  for (const who of Object.keys(people) as Who[]) {
    people[who] = (await one(db.sql<{ id: string }[]>`insert into "user" (partner_id, email, name, status) values (${t.partnerA}, ${`${who}@a.example`}, ${who}, 'active') returning id`)).id
    await db.sql`insert into membership (user_id, store_id, role_key, status) values (${people[who]}, ${t.storeA1}, ${who}, 'active')`
    cookies[who] = await withSystemScope(db.sql, (tx) => createUserSession(tx, { id: people[who], partnerId: t.partnerA }, now))
  }
  // 90 rupees and 1.08 dollars to the euro: $1.00 is ₹83.33.
  await ratesRefreshDeliverer(db.sql, { fetch: async () => ({ publishedOn: '2026-11-30', perEuro: { INR: '90', USD: '1.08' } }) }, () => now).deliver(effect, AbortSignal.timeout(1000))

  const kurta = await version('Kurta', null, [['USD', 1000, 1500]])
  ids.kurta = kurta.product
  ids.kurtaVersion = kurta.version
  await db.sql`update product_version set cost_amount = 500, cost_currency = 'USD' where id = ${kurta.version}`
  ids.typedVersion = (await version('Saree', null, [['USD', 2000, null], ['INR', 99900, null]])).version
  ids.vendorVersion = (await version('Shawl', t.sellerA1First, [['USD', 3000, null]])).version

  const question = await one(db.sql<{ id: string }[]>`insert into product_question ${db.sql({ product_id: kurta.product, store_id: t.storeA1, kind: 'choice', label: 'Gift wrap', position: 1, min_picks: 0, max_picks: 1, free_picks: 0 })} returning id`)
  const choice = await one(db.sql<{ id: string }[]>`insert into product_question_choice ${db.sql({ question_id: question.id, product_id: kurta.product, store_id: t.storeA1, label: 'Yes', position: 1, price_mode: 'fixed', price_per: 'item' })} returning id`)
  ids.extra = (await one(db.sql<{ id: string }[]>`insert into product_question_amount (store_id, product_id, choice_id, currency, amount) values (${t.storeA1}, ${kurta.product}, ${choice.id}, 'USD', 250) returning id`)).id

  ids.offer = (await one(db.sql<{ id: string }[]>`insert into promotion (store_id, name, trigger, enabled) values (${t.storeA1}, 'Five off', 'automatic', true) returning id`)).id
  await db.sql`insert into promotion_action (promotion_id, store_id, operation, args, position) values (${ids.offer}, ${t.storeA1}, 'order_fixed_discount', ${db.sql.json({ amounts: { USD: '500' } })}, 0)`
  await db.sql`insert into promotion_condition (promotion_id, store_id, operation, args, position) values (${ids.offer}, ${t.storeA1}, 'minimum_order_amount', ${db.sql.json({ amounts: { USD: '2000' } })}, 0)`

  await db.sql`
    insert into store_shipping (store_id, flat_enabled, flat_amount, free_mode, free_threshold_amount, currency) values (${t.storeA1}, true, 499, 'over', 5000, 'USD')
    on conflict (store_id) do update set flat_enabled = true, flat_amount = 499, free_mode = 'over', free_threshold_amount = 5000, currency = 'USD'`
  ids.market = (await one(db.sql<{ id: string }[]>`update market set currency = 'USD', delivery_amount = 299, duties_mode = 'flat', duties_rate_bps = 500, duties_threshold_amount = 10000 where store_id = ${t.storeA1} and is_primary returning id`)).id
  ids.warehouse = (await one(db.sql<{ id: string }[]>`update warehouse set delivery_fee_amount = 199, delivery_fee_currency = 'USD' where store_id = ${t.storeA1} and is_default returning id`)).id
  await db.sql`insert into cart_reminder_flow (store_id, enabled, min_amount, currency) values (${t.storeA1}, true, 2500, 'USD')`
  // INR was an added currency: once main, it leaves the list.
  await db.sql`insert into store_currency (store_id, currency, mode, rounding, status, position) values (${t.storeA1}, 'INR', 'manual', 'none', 'active', 0)`

  // Another store in dollars, which the change must not touch.
  await db.sql`update store set pricing_currency = 'USD' where id = ${t.storeA2}`
  ids.otherVersion = (await version('Dhoti', null, [['USD', 1000, null]], t.storeA2)).version
  ids.otherOffer = (await one(db.sql<{ id: string }[]>`insert into promotion (store_id, name, trigger, enabled) values (${t.storeA2}, 'Five off', 'automatic', true) returning id`)).id
  await db.sql`insert into promotion_action (promotion_id, store_id, operation, args, position) values (${ids.otherOffer}, ${t.storeA2}, 'order_fixed_discount', ${db.sql.json({ amounts: { USD: '500' } })}, 0)`
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

const gql = async (source: string, who: Who, variables: Record<string, unknown> = {}) => {
  const facts = { requestId: 'r', ip: null, userAgent: null }
  const headers = { cookie: `${storeCookieName}=${cookies[who]}`, [storeHeader]: t.storeA1 }
  const standing = await resolveStoreStanding(db.sql, new Request('https://store.example/api/', { headers }), t.partnerA, now, activityLog, facts)
  const contextValue: StoreContext = { standing, partnerId: t.partnerA, sql: db.sql, activity: activityLog, facts, now: () => now }
  const result = await graphql({ schema: storeSchema as GraphQLSchema, source, contextValue, variableValues: variables })
  return { data: result.data as Record<string, unknown> | null | undefined, code: result.errors?.[0]?.extensions['code'] as string | undefined }
}
const change = (currency: string, who: Who = 'owner') => gql('mutation C($c: String!) { changeMainCurrency(currency: $c) }', who, { c: currency })
const locale = async () => (await gql('{ storeLocale { pricingCurrency pricingCurrencyLocked currencies { code status } } }', 'owner')).data?.['storeLocale']
const merchant = (sellerScope: SellerScope = { kind: 'all' }, caller: StoreCaller = { kind: 'person', userId: people.owner, sessionId: 's' }): TenantContext =>
  ({ caller, partnerId: t.partnerA, storeId: t.storeA1, sellerScope, subscription: 'active' })
const setDirectly = (context: TenantContext, currency: string) => withScope(db.sql, context, (tx) => tx`select set_store_pricing_currency(${currency})`)
const prices = (versionId: string) => db.sql<{ currency: string; amount: string; compare_at_amount: string | null }[]>`
  select currency::text, amount::text, compare_at_amount::text from version_price where version_id = ${versionId} order by currency`

describe('changing the main currency before the first order', () => {
  it('is refused to a Manager and for a currency without a rate or that isn’t one', async () => {
    expect((await change('INR', 'manager')).code).toBe('FORBIDDEN')
    expect((await change('XYZ')).code).toBe('INVALID_CURRENCY')
    expect((await change('USD')).code).toBe('INVALID_CURRENCY')
    expect((await change('JPY')).code).toBe('NO_RATE')
    expect(await locale()).toMatchObject({ pricingCurrency: 'USD', pricingCurrencyLocked: false })
  })

  it('is refused by the database to a vendor, to read-only support and for a code that isn’t one', async () => {
    await expect(setDirectly(merchant({ kind: 'seller', sellerId: t.sellerA1First }), 'INR')).rejects.toThrow(/permission denied for function set_store_pricing_currency/)
    await expect(setDirectly(merchant({ kind: 'all' }, { kind: 'support', supportSessionId: 's', partnerUserId: 'p', access: 'read' }), 'INR')).rejects.toThrow(/merchant side of a store only/)
    await expect(setDirectly(merchant(), 'inr')).rejects.toThrow(/a currency code/)
    expect(await locale()).toMatchObject({ pricingCurrency: 'USD' })
  })

  it('converts every price at the reference rate, to the nearest rupee, keeping one typed in rupees', async () => {
    expect((await change('INR')).code).toBeUndefined()
    expect(await locale()).toEqual({ pricingCurrency: 'INR', pricingCurrencyLocked: false, currencies: [{ code: 'INR', status: 'removed' }] })
    // $10.00 is ₹833.33, so ₹833; $15.00 is ₹1,250.
    expect(await prices(ids.kurtaVersion)).toEqual([{ currency: 'INR', amount: '83300', compare_at_amount: '125000' }])
    expect(await prices(ids.typedVersion)).toEqual([{ currency: 'INR', amount: '99900', compare_at_amount: null }, { currency: 'USD', amount: '2000', compare_at_amount: null }])
    expect(await prices(ids.vendorVersion)).toEqual([{ currency: 'INR', amount: '250000', compare_at_amount: null }])
    expect(await db.sql`select cost_amount::text, cost_currency::text from product_version where id = ${ids.kurtaVersion}`).toEqual([{ cost_amount: '41700', cost_currency: 'INR' }])
    expect(await db.sql`select amount::text, currency::text from product_question_amount where id = ${ids.extra}`).toEqual([{ amount: '20800', currency: 'INR' }])
    expect(await db.sql`select args from promotion_action where promotion_id = ${ids.offer}`).toEqual([{ args: { amounts: { INR: '41700' } } }])
    expect(await db.sql`select args from promotion_condition where promotion_id = ${ids.offer}`).toEqual([{ args: { amounts: { INR: '166700' } } }])
    expect(await db.sql`select flat_amount::text, free_threshold_amount::text, currency from store_shipping where store_id = ${t.storeA1}`).toEqual([{ flat_amount: '41600', free_threshold_amount: '416700', currency: 'INR' }])
    expect(await db.sql`select currency::text, delivery_amount::text, duties_threshold_amount::text from market where id = ${ids.market}`).toEqual([{ currency: 'INR', delivery_amount: '24900', duties_threshold_amount: '833300' }])
    expect(await db.sql`select delivery_fee_amount::text, delivery_fee_currency from warehouse where id = ${ids.warehouse}`).toEqual([{ delivery_fee_amount: '16600', delivery_fee_currency: 'INR' }])
    expect(await db.sql`select min_amount::text, currency from cart_reminder_flow where store_id = ${t.storeA1}`).toEqual([{ min_amount: '208300', currency: 'INR' }])
  })

  it('leaves another store’s currency, prices and offers as they were', async () => {
    expect(await db.sql`select pricing_currency::text from store where id = ${t.storeA2}`).toEqual([{ pricing_currency: 'USD' }])
    expect(await prices(ids.otherVersion)).toEqual([{ currency: 'USD', amount: '1000', compare_at_amount: null }])
    expect(await db.sql`select args from promotion_action where promotion_id = ${ids.otherOffer}`).toEqual([{ args: { amounts: { USD: '500' } } }])
  })

  it('logs who changed it, from what to what', async () => {
    const [entry] = await db.sql<{ actor_id: string; changes: unknown }[]>`select actor_id, changes from activity_log where action = 'store.pricing_currency_changed' and store_id = ${t.storeA1}`
    expect(entry).toEqual({ actor_id: people.owner, changes: [{ field: 'pricing_currency', before: 'USD', after: 'INR', redacted: false }] })
  })

  it('is refused once the store has an order, by the API and by the database', async () => {
    await db.sql`
      insert into "order" (store_id, state, payment_state, currency, email, shipping_address, number, placed_at, subtotal_amount, shipping_amount, tax_amount, total_amount, refunded_amount, payment_method)
      values (${t.storeA1}, 'placed', 'paid', 'INR', 'buyer@example.com', ${db.sql.json({ name: 'Buyer', city: 'Pune', country: 'IN' })}, 'N1', ${now}, 1000, 0, 0, 1000, 0, 'stripe')`
    expect(await locale()).toMatchObject({ pricingCurrency: 'INR', pricingCurrencyLocked: true })
    expect((await change('USD')).code).toBe('MAIN_CURRENCY_LOCKED')
    await expect(setDirectly(merchant(), 'USD')).rejects.toThrow(/locked after the first order/)
  })
})
