import type postgres from 'postgres'
import type { ScopedSql } from './index'

// Every amount a store keeps in its pricing currency, read and rewritten when the Owner changes that currency before the
// first order (#1825; CATALOG "Currencies"). Amounts travel as strings of minor units; `typed` marks a price that
// already exists in the new currency, which stays (O10).

export interface HeldPrices {
  versionPrices: { version_id: string; amount: string; compare_at_amount: string | null; typed: boolean }[]
  costs: { id: string; amount: string }[]
  extras: { id: string; amount: string; typed: boolean }[]
  shipping: { flat_amount: string | null; free_threshold_amount: string | null } | null
  markets: { id: string; delivery_amount: string | null; duties_threshold_amount: string | null }[]
  warehouses: { id: string; amount: string }[]
  reminder: { min_amount: string } | null
  offerRows: { table: 'promotion_condition' | 'promotion_action'; id: string; promotion_id: string; operation: string; args: unknown; position: number }[]
}

export type ConvertedPrices = Omit<HeldPrices, 'versionPrices' | 'extras' | 'offerRows'> & {
  versionPrices: { version_id: string; amount: string; compare_at_amount: string | null }[]
  extras: { id: string; amount: string }[]
  offerRows: HeldPrices['offerRows']
}

const json = (tx: ScopedSql, rows: readonly object[]) => tx.json(rows as unknown as postgres.JSONValue)

export const selectHeldPrices = async (tx: ScopedSql, storeId: string, from: string, to: string): Promise<HeldPrices> => {
  const versionPrices = await tx<HeldPrices['versionPrices']>`
    select p.version_id, p.amount::text as amount, p.compare_at_amount::text as compare_at_amount,
      exists (select 1 from version_price n where n.version_id = p.version_id and n.currency = ${to}) as typed
    from version_price p where p.store_id = ${storeId} and p.currency = ${from}
  `
  const costs = await tx<HeldPrices['costs']>`select id, cost_amount::text as amount from product_version where store_id = ${storeId} and cost_currency = ${from}`
  const extras = await tx<HeldPrices['extras']>`
    select a.id, a.amount::text as amount,
      exists (select 1 from product_question_amount n where n.store_id = a.store_id and n.currency = ${to} and n.question_id is not distinct from a.question_id
        and n.choice_id is not distinct from a.choice_id and n.version_id is not distinct from a.version_id) as typed
    from product_question_amount a where a.store_id = ${storeId} and a.currency = ${from}
  `
  const [shipping] = await tx<NonNullable<HeldPrices['shipping']>[]>`
    select flat_amount::text as flat_amount, free_threshold_amount::text as free_threshold_amount from store_shipping where store_id = ${storeId} and currency = ${from}
  `
  const markets = await tx<HeldPrices['markets']>`
    select id, delivery_amount::text as delivery_amount, duties_threshold_amount::text as duties_threshold_amount
    from market where store_id = ${storeId} and currency = ${from} and deleted_at is null
  `
  const warehouses = await tx<HeldPrices['warehouses']>`
    select id, delivery_fee_amount::text as amount from warehouse where store_id = ${storeId} and delivery_fee_currency = ${from} and delivery_fee_amount is not null
  `
  const [reminder] = await tx<NonNullable<HeldPrices['reminder']>[]>`select min_amount::text as min_amount from cart_reminder_flow where store_id = ${storeId} and currency = ${from} and min_amount is not null`
  const offerRows = await tx<HeldPrices['offerRows']>`
    select 'promotion_condition'::text as "table", id, promotion_id, operation, args, position from promotion_condition where store_id = ${storeId}
    union all
    select 'promotion_action'::text as "table", id, promotion_id, operation, args, position from promotion_action where store_id = ${storeId}
  `
  return { versionPrices, costs, extras, shipping: shipping ?? null, markets, warehouses, reminder: reminder ?? null, offerRows }
}

/** Writes the converted amounts in `to`; a version's or extra's price in `from` is replaced, one typed in `to` already isn't passed. */
export const writeConvertedPrices = async (tx: ScopedSql, storeId: string, from: string, to: string, c: ConvertedPrices, now: Date): Promise<void> => {
  if (c.versionPrices.length > 0) {
    // version_price's currency is not a request-writable column, so a converted price is a new row and the old one goes.
    await tx`
      insert into version_price (version_id, store_id, currency, amount, compare_at_amount)
      select x.version_id, ${storeId}, ${to}, x.amount, x.compare_at_amount
      from jsonb_to_recordset(${json(tx, c.versionPrices)}) as x(version_id uuid, amount bigint, compare_at_amount bigint)
    `
    await tx`
      delete from version_price p using jsonb_to_recordset(${json(tx, c.versionPrices)}) as x(version_id uuid)
      where p.version_id = x.version_id and p.store_id = ${storeId} and p.currency = ${from}
    `
  }
  if (c.costs.length > 0) {
    await tx`
      update product_version v set cost_amount = x.amount, cost_currency = ${to}, updated_at = ${now}
      from jsonb_to_recordset(${json(tx, c.costs)}) as x(id uuid, amount bigint) where v.id = x.id and v.store_id = ${storeId}
    `
  }
  if (c.extras.length > 0) {
    await tx`
      update product_question_amount a set amount = x.amount, currency = ${to}
      from jsonb_to_recordset(${json(tx, c.extras)}) as x(id uuid, amount bigint) where a.id = x.id and a.store_id = ${storeId}
    `
  }
  if (c.shipping) {
    await tx`
      update store_shipping set flat_amount = ${c.shipping.flat_amount}::bigint, free_threshold_amount = ${c.shipping.free_threshold_amount}::bigint, currency = ${to},
        revision = revision + 1, updated_at = ${now}
      where store_id = ${storeId} and currency = ${from}
    `
  }
  if (c.markets.length > 0) {
    // Moved here, converted, so store_markets_follow_currency() finds none of them left to move and clear.
    await tx`
      update market m set currency = ${to}, delivery_amount = x.delivery_amount, duties_threshold_amount = x.duties_threshold_amount, revision = m.revision + 1, updated_at = ${now}
      from jsonb_to_recordset(${json(tx, c.markets)}) as x(id uuid, delivery_amount bigint, duties_threshold_amount bigint)
      where m.id = x.id and m.store_id = ${storeId}
    `
  }
  if (c.warehouses.length > 0) {
    await tx`
      update warehouse w set delivery_fee_amount = x.amount, delivery_fee_currency = ${to}, revision = w.revision + 1, updated_at = ${now}
      from jsonb_to_recordset(${json(tx, c.warehouses)}) as x(id uuid, amount bigint) where w.id = x.id and w.store_id = ${storeId}
    `
  }
  if (c.reminder) {
    await tx`
      update cart_reminder_flow set min_amount = ${c.reminder.min_amount}::bigint, currency = ${to}, revision = revision + 1, updated_at = ${now}
      where store_id = ${storeId} and currency = ${from}
    `
  }
  await rewriteOfferRows(tx, storeId, c.offerRows, now)
}

/** A request may only insert and delete an offer's conditions and actions, so a changed one is replaced with its own id. */
const rewriteOfferRows = async (tx: ScopedSql, storeId: string, rows: ConvertedPrices['offerRows'], now: Date): Promise<void> => {
  for (const table of ['promotion_condition', 'promotion_action'] as const) {
    const these = rows.filter((r) => r.table === table)
    if (these.length === 0) continue
    await tx`delete from ${tx(table)} t using jsonb_to_recordset(${json(tx, these)}) as x(id uuid) where t.id = x.id and t.store_id = ${storeId}`
    await tx`
      insert into ${tx(table)} (id, promotion_id, store_id, operation, args, position)
      select x.id, x.promotion_id, ${storeId}, x.operation, x.args, x.position
      from jsonb_to_recordset(${json(tx, these)}) as x(id uuid, promotion_id uuid, operation text, args jsonb, position int)
    `
  }
  const promotions = [...new Set(rows.map((r) => r.promotion_id))]
  if (promotions.length > 0) {
    await tx`
      update promotion p set revision = p.revision + 1, updated_at = ${now}
      from jsonb_to_recordset(${json(tx, promotions.map((id) => ({ id })))}) as x(id uuid) where p.id = x.id and p.store_id = ${storeId}
    `
  }
}

/** A currency added to the store that becomes its main one leaves the added list (#1825). */
export const retireAddedCurrency = async (tx: ScopedSql, storeId: string, currency: string): Promise<void> => {
  await tx`update store_currency set status = 'removed', paused_by = null where store_id = ${storeId} and currency = ${currency} and status = 'active'`
}

export const setPricingCurrency = async (tx: ScopedSql, currency: string): Promise<void> => {
  await tx`select set_store_pricing_currency(${currency})`
}

/** Whether the store has any order past a cart: the pricing currency is locked from the first one. */
export const hasPlacedOrder = async (tx: ScopedSql, storeId: string): Promise<boolean> =>
  (await tx<{ placed: boolean }[]>`select exists (select 1 from "order" where store_id = ${storeId} and state <> 'cart') as placed`)[0]?.placed ?? false
