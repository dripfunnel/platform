import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase, type TestDatabase } from './support/database'
import { seedTenants, type Tenants } from './support/fixtures'

// Card #1903 (migration 0441): the shop's display choice is added and every question, of every kind, stays as it was.

const migration = readFileSync(new URL('../migrations/0441_customisation_options.sql', import.meta.url), 'utf8')

let db: TestDatabase
let t: Tenants
let product = ''

const one = async <T extends object>(rows: Promise<T[]>): Promise<T> => {
  const [row] = await rows
  if (!row) throw new Error('no row')
  return row
}

const questionsOf = () =>
  db.sql`select kind, label, help, required, min_picks, max_picks, free_picks, max_length, multiline, accept, max_files, shown_if_choice_id, position
    from product_question where product_id = ${product} order by position`
const choicesOf = () => db.sql`select question_id, label, position, max_quantity from product_question_choice where product_id = ${product} order by question_id, position`
const restOf = async () => ({
  amounts: await db.sql`select choice_id, currency, amount::text from product_question_amount where product_id = ${product}`,
  versions: await db.sql`select question_id, version_id from product_question_version where product_id = ${product}`,
  translations: await db.sql`select entity, entity_id, text from translation where store_id = ${t.storeA1} order by entity`,
})
let before: { questions: unknown; choices: unknown; rest: unknown }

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
  await question('upload', 'Your photo', 4, { accept: 'image', max_files: 2 })
  await db.sql`update product_question set shown_if_choice_id = ${yes} where id = ${flowers}`
  await db.sql`insert into store_language (store_id, language) values (${t.storeA1}, 'hi-IN') on conflict do nothing`
  await db.sql`insert into translation (store_id, entity, entity_id, field, language, text, source_hash) values (${t.storeA1}, 'question', ${wrap}, 'name', 'hi-IN', 'उपहार', '0123456789abcdef0123456789abcdef')`
  before = { questions: await questionsOf(), choices: await choicesOf(), rest: await restOf() }
  // The test database already holds 0441: take its column away and run it again over the questions above.
  await db.sql`alter table product drop column customise_display`
  await db.sql.unsafe(migration)
}, 60_000)

afterAll(async () => {
  await db?.drop()
})

describe('migration 0441: where the shop shows the questions (#1903)', () => {
  it('keeps every question of every kind, its rules, choices, amounts, version limits and translations', async () => {
    expect((before.questions as unknown[]).length).toBe(4)
    expect(await questionsOf()).toEqual(before.questions)
    expect(await choicesOf()).toEqual(before.choices)
    expect(await restOf()).toEqual(before.rest)
  })

  it('shows every product’s questions in the modal until the merchant picks otherwise', async () => {
    expect(await one(db.sql<{ customise_display: string }[]>`select customise_display from product where id = ${product}`)).toEqual({ customise_display: 'modal' })
  })
})
