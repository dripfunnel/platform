import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// 0454 (#1993) over rows as the build before it left them. Its statements only change values still at the old ones,
// so it runs again here on rows written after the test database's own migrate.
const migration = readFileSync(new URL('../migrations/0454_house_partner_shopevy.sql', import.meta.url), 'utf8')

let db: TestDatabase
let t: Tenants
const stores = { removal: '', closed: '', suspended: '', unbuilt: '' }
let house = ''
let sites = 0

const one = async (rows: Promise<{ id: string }[]>) => (await rows)[0]?.id ?? ''
const newStore = (name: string) => one(db.sql`insert into store (partner_id, name, code) values (${t.partnerA}, ${name}, ${name}) returning id`)
const liveSite = async (storeId: string, built = true) => {
  const build = built
    ? await one(db.sql`insert into publish_run (store_id, kind, state, commit, template, core_version, started_by_kind, switched_at, finished_at)
        values (${storeId}, 'design', 'live', ${'a'.repeat(40)}, 'linen', '1.4.0', 'system', now(), now()) returning id`)
    : null
  await db.sql`insert into storefront (store_id, public_store_key, preview_key, live_build_id) values (${storeId}, ${`pk_${String(++sites).padStart(32, '0')}`}, ${`preview${'abcdefg'[sites]}aa`}, ${build})
    on conflict (store_id) do update set live_build_id = excluded.live_build_id, changed_kinds = '{}', change_seq = 0, changes_since = null`
}
const site = async (storeId: string) =>
  (await db.sql<{ kinds: string[]; seq: string; since: Date | null }[]>`select to_json(changed_kinds) as kinds, change_seq::text as seq, changes_since as since from storefront where store_id = ${storeId}`)[0]

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  house = await one(db.sql`insert into partner (name, is_house, product_name, primary_color, accent_color) values ('DripFunnel', true, 'Dripfunnel', '#0A2A4A', '#EC844F') returning id`)
  await db.sql`update partner set powered_by = 'off' where id = ${t.partnerB}`

  stores.removal = await newStore('removal')
  await db.sql`insert into partner_contract (partner_id, fee_currency, powered_by_removable) values (${t.partnerA}, 'INR', true)
    on conflict (partner_id) do update set powered_by_removable = true`
  const plan = await one(db.sql`insert into plan (partner_id, name, status) values (${t.partnerA}, 'No line', 'live') returning id`)
  await db.sql`insert into plan_entitlement (plan_id, partner_id, version, key, enabled) values (${plan}, ${t.partnerA}, 1, 'powered_by_removal', true)`
  await db.sql`insert into store_subscription (store_id, partner_id, plan_id, plan_version, status, interval, currency, amount, period_start, period_end)
    values (${stores.removal}, ${t.partnerA}, ${plan}, 1, 'active', 'month', 'INR', 0, now(), now() + interval '30 days')`
  stores.closed = await newStore('closed')
  await db.sql`update store set status = 'closed' where id = ${stores.closed}`
  stores.suspended = await newStore('suspended')
  await db.sql`update store set status = 'suspended', suspended_at = now(), suspended_reason = 'test', suspended_previous_status = 'active' where id = ${stores.suspended}`
  stores.unbuilt = await newStore('unbuilt')

  for (const id of [t.storeA1, t.storeB1, stores.removal, stores.closed, stores.suspended]) await liveSite(id)
  await liveSite(stores.unbuilt, false)
  await db.sql.unsafe(migration)
}, 180_000)

afterAll(async () => {
  await db?.drop()
})

describe('0454 renames the house partner and republishes the sites that show "Powered by"', () => {
  it('renames the house partner and takes the Shopevy colours only from the old values', async () => {
    const [p] = await db.sql<{ name: string; product_name: string; primary_color: string; accent_color: string }[]>`
      select name, product_name, primary_color, accent_color from partner where id = ${house}`
    expect(p).toEqual({ name: 'Shopevy', product_name: 'Shopevy', primary_color: '#121226', accent_color: '#8B75FF' })
  })

  it('marks a live site that shows the line as waiting with settings, once', async () => {
    const before = await site(t.storeA1)
    expect(before?.kinds).toEqual(['settings'])
    expect(before?.since).not.toBeNull()
    await db.sql.unsafe(migration)
    const after = await site(t.storeA1)
    expect(after?.kinds).toEqual(['settings'])
    expect(after?.since).toEqual(before?.since)
  })

  it('leaves a store whose plan removes the line, a partner with the line off, closed and suspended stores and an unbuilt site alone', async () => {
    for (const id of [stores.removal, t.storeB1, stores.closed, stores.suspended, stores.unbuilt]) {
      expect(await site(id), id).toMatchObject({ kinds: [], seq: '0', since: null })
    }
  })
})
