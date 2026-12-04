import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// Card #1827 (migration 0441): every product's questions become one optional list of options; text and file questions go.

const migration = readFileSync(new URL('../migrations/0441_customisation_options.sql', import.meta.url), 'utf8')
const conversion = migration.slice(migration.indexOf('-- A product\'s choices'))

let db: TestDatabase
let t: Tenants
let product = ''

const one = async <T extends object>(rows: Promise<T[]>): Promise<T> => {
  const [row] = await rows
  if (!row) throw new Error('no row')
  return row
}

beforeAll(async () => {
  db = await createTestDatabase()
  t = await seedTenants(db.sql)
  product = (await one(db.sql<{ id: string }[]>`insert into product (store_id, name, slug) values (${t.storeA1}, 'Frock', 'frock') returning id`)).id
  const version = (await one(db.sql<{ id: string }[]>`insert into product_version (store_id, product_id, sku, position) values (${t.storeA1}, ${product}, 'frock', 0) returning id`)).id
  const question = (kind: string, label: string, position: number, extra: Record<string, unknown>) =>
    one(db.sql<{ id: string }[]>`insert into product_question ${db.sql({ product_id: product, store_id: t.storeA1, kind, label, position, ...extra })} returning id`)
  const choice = (questionId: string, label: string, position: number, extra: Record<string, unknown> = {}) =>
    one(db.sql<{ id: string }[]>`insert into product_question_choice ${db.sql({ question_id: questionId, product_id: product, store_id: t.storeA1, label, position, ...extra })} returning id`)
  const wrap = (await question('choice', 'Gift wrap', 1, { min_picks: 1, max_picks: 1, free_picks: 0, required: true, help: 'Pastel paper' })).id
  const yes = (await choice(wrap, 'Yes', 1, { price_mode: 'fixed', price_per: 'item' })).id
  await choice(wrap, 'None', 2)
  await db.sql`insert into product_question_amount (store_id, product_id, choice_id, currency, amount) values (${t.storeA1}, ${product}, ${yes}, 'INR', 4900)`
  await question('text', 'Name to stitch', 2, { max_length: 20, multiline: false, required: true })
  const flowers = (await question('choice', 'Flowers', 3, { min_picks: 0, max_picks: 2, free_picks: 1, required: false })).id
  await db.sql`insert into product_question_version (question_id, version_id, product_id, store_id) values (${flowers}, ${version}, ${product}, ${t.storeA1})`
  await choice(flowers, 'Roses', 1, { max_quantity: 3 })
  await choice(flowers, 'None', 2)
  // Two lists' repeats that come out the same once their list's name is added, and one already named that.
  await choice(flowers, 'None (Flowers)', 3)
  await question('upload', 'Your photo', 4, { accept: 'image', max_files: 1 })
  await db.sql`update product_question set shown_if_choice_id = ${yes} where id = ${flowers}`
  await db.sql`insert into store_language (store_id, language) values (${t.storeA1}, 'hi-IN') on conflict do nothing`
  await db.sql`insert into translation (store_id, entity, entity_id, field, language, text, source_hash) values (${t.storeA1}, 'question', ${wrap}, 'name', 'hi-IN', 'उपहार', '0123456789abcdef0123456789abcdef')`
  await db.sql.unsafe(conversion)
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

describe('migration 0441: questions become options (#1827)', () => {
  it('leaves each product one optional list holding every choice in order, prices kept', async () => {
    const lists = await db.sql<{ id: string; kind: string; label: string; help: string | null; required: boolean; min_picks: number; max_picks: number; free_picks: number; shown_if_choice_id: string | null }[]>`
      select id, kind, label, help, required, min_picks, max_picks, free_picks, shown_if_choice_id from product_question where product_id = ${product}`
    expect(lists).toEqual([{ id: expect.any(String), kind: 'choice', label: 'Gift wrap', help: null, required: false, min_picks: 0, max_picks: 50, free_picks: 0, shown_if_choice_id: null }])
    const choices = await db.sql<{ label: string; position: number; max_quantity: number; amount: string | null }[]>`
      select c.label, c.position, c.max_quantity, (select a.amount::text from product_question_amount a where a.choice_id = c.id) as amount
      from product_question_choice c where c.product_id = ${product} order by c.position`
    expect(choices).toEqual([
      { label: 'Yes', position: 1, max_quantity: 1, amount: '4900' },
      { label: 'None', position: 2, max_quantity: 1, amount: null },
      { label: 'Roses', position: 3, max_quantity: 1, amount: null },
      { label: 'None (Flowers)', position: 4, max_quantity: 1, amount: null },
      { label: 'None (Flowers) (5)', position: 5, max_quantity: 1, amount: null },
    ])
    expect(new Set(choices.map((c) => c.label.toLowerCase())).size).toBe(choices.length)
  })

  it('drops text and file questions, version limits and the list’s own translations', async () => {
    expect((await db.sql`select 1 from product_question_version where product_id = ${product}`).length).toBe(0)
    expect((await db.sql`select 1 from translation where store_id = ${t.storeA1} and entity = 'question'`).length).toBe(0)
  })
})
