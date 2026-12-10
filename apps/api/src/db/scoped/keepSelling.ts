import { pgArray, serialise, type ScopedSql } from './index'
import type { KeepChange, KeepPersonRow } from './keepPeople'

// Choose what to keep for live offers, currencies and languages (SAAS §6.2), in system scope by the store's own id.
// A currency's or language's id is its code.

export const sellingAreas = ['offers', 'currencies', 'languages'] as const
export type SellingArea = (typeof sellingAreas)[number]
/** The plan key each area's limit is. */
export const planKeyOf = { offers: 'live_offers', currencies: 'currencies', languages: 'languages' } as const

// The offers the live limit counts (promotions.ts `countOnOffers`): on, not ended, not used up, scheduled ones too.
const liveOffer = (tx: ScopedSql, storeId: string, now: Date) => tx`
  p.store_id = ${storeId} and p.deleted_at is null and not p.cart_reminder and p.enabled and (p.ends_at is null or p.ends_at > ${now})
  and (p.total_uses_limit is null or p.uses_count < p.total_uses_limit)`
// The `group_offers` switch's offers, as definition.ts `needsGroupOffers` reads them: tiers, a customer group, chosen customers.
const groupOffer = (tx: ScopedSql) => tx`(
  exists (select 1 from promotion_action a where a.promotion_id = p.id and a.operation = 'tiered_discount')
  or exists (select 1 from promotion_condition c where c.promotion_id = p.id and (c.operation in ('customer_group', 'specific_customers')
    or (c.operation = 'any_of' and exists (select 1 from jsonb_array_elements(coalesce(c.args->'conditions', '[]'::jsonb)) e where e->>'operation' in ('customer_group', 'specific_customers'))))))`

// After the picks, what is not paused now comes first, so a later run never undoes the Owner's last choice; then the
// default: offers earliest started (OFFERS-DESIGN U3), currencies and languages the main one, then most used in orders.
// Without `group_offers`, group offers aren't ranked: `applyGroupOfferPause` pauses them all (#1843).
const ranking = (tx: ScopedSql, area: SellingArea, storeId: string, picks: readonly string[], limit: number, now: Date, groupOffers = true) => {
  const picked = pgArray([...picks])
  switch (area) {
    case 'offers':
      return tx`
        with ranked as (
          select p.id::text as id, p.name, false as always, p.paused_by is not null as paused,
            row_number() over (order by p.id::text = any(${picked}::text[]) desc, p.paused_by is null desc, coalesce(p.starts_at, p.created_at), p.id) as rank
          from promotion p
          where ${liveOffer(tx, storeId, now)} ${groupOffers ? tx`` : tx`and not ${groupOffer(tx)}`}
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
    case 'currencies':
      // The pricing currency is the main one: it counts as one of the plan's (markets `saveCurrencies`) and always stays.
      return tx`
        with used as (select currency, count(*) as n from "order" where store_id = ${storeId} and state = 'placed' group by currency),
        held as (
          select s.pricing_currency::text as id, true as always, false as paused, -1 as position from store s where s.id = ${storeId} and s.pricing_currency is not null
          union all
          select c.currency::text, false, c.paused_by is not null, c.position from store_currency c join store s on s.id = c.store_id
          where c.store_id = ${storeId} and c.status = 'active' and c.currency::text is distinct from s.pricing_currency::text
        ),
        ranked as (
          select h.id, h.id as name, h.always, h.paused,
            row_number() over (order by h.always desc, h.id = any(${picked}::text[]) desc, not h.paused desc, coalesce(u.n, 0) desc, h.position, h.id) as rank
          from held h left join used u on u.currency = h.id
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
    case 'languages':
      return tx`
        with used as (select language, count(*) as n from "order" where store_id = ${storeId} and state = 'placed' and language is not null group by language),
        ranked as (
          select l.language as id, l.language as name, l.language = s.main_language as always, l.paused_by is not null as paused,
            row_number() over (order by l.language = s.main_language desc, l.language = any(${picked}::text[]) desc, l.paused_by is null desc, coalesce(u.n, 0) desc, l.position, l.language) as rank
          from store_language l join store s on s.id = l.store_id left join used u on u.language = l.language
          where l.store_id = ${storeId} and l.status = 'active'
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
  }
}

/** One page of everything the area ranks, in order from `offset`, with whether keeping within `limit` keeps it. */
export const selectKeepSelling = (tx: ScopedSql, area: SellingArea, storeId: string, picks: readonly string[], limit: number, now: Date, offset: number, pageSize: number, groupOffers = true): Promise<KeepPersonRow[]> =>
  tx<KeepPersonRow[]>`with r as (${ranking(tx, area, storeId, picks, limit, now, groupOffers)}) select id, name, always, paused, kept from r order by rank offset ${offset} limit ${pageSize}`

/** Every id keeping within `limit` keeps, at most `listMax`, and which of them always stay. */
export const selectKeptSelling = (tx: ScopedSql, area: SellingArea, storeId: string, picks: readonly string[], limit: number, now: Date, listMax: number, groupOffers = true): Promise<{ id: string; always: boolean }[]> =>
  tx<{ id: string; always: boolean }[]>`with r as (${ranking(tx, area, storeId, picks, limit, now, groupOffers)}) select id, always from r where kept order by rank limit ${listMax}`

export const countKeepSelling = async (tx: ScopedSql, area: SellingArea, storeId: string, now: Date, groupOffers = true): Promise<number> =>
  (await tx<{ n: number }[]>`with r as (${ranking(tx, area, storeId, [], 0, now, groupOffers)}) select count(*)::int as n from r`)[0]?.n ?? 0

/** Which of these ids the area ranks in this store, and which of those always stay. */
export const selectKeepSellingIds = async (tx: ScopedSql, area: SellingArea, storeId: string, ids: readonly string[], now: Date, groupOffers = true): Promise<{ id: string; always: boolean }[]> =>
  ids.length === 0 ? [] : tx<{ id: string; always: boolean }[]>`with r as (${ranking(tx, area, storeId, [], 0, now, groupOffers)}) select id, always from r where id = any(${pgArray([...ids])}::text[])`

const pause = (tx: ScopedSql, area: SellingArea, storeId: string, kept: boolean, to: 'plan' | null) => {
  const from = to === 'plan' ? tx`is null` : tx`= 'plan'`
  switch (area) {
    case 'offers':
      return tx`update promotion t set paused_by = ${to} from r where t.id::text = r.id and t.store_id = ${storeId} and r.kept = ${kept} and t.paused_by ${from} returning r.id, r.name`
    case 'currencies':
      return tx`update store_currency t set paused_by = ${to} from r where t.currency::text = r.id and t.store_id = ${storeId} and r.kept = ${kept} and t.paused_by ${from} returning r.id, r.name`
    case 'languages':
      return tx`update store_language t set paused_by = ${to} from r where t.language = r.id and t.store_id = ${storeId} and r.kept = ${kept} and t.paused_by ${from} returning r.id, r.name`
  }
}

/** Pauses what is over `limit` and brings back what is kept; answers each change, for the activity log. */
export const applySellingKeep = async (tx: ScopedSql, area: SellingArea, storeId: string, picks: readonly string[], limit: number, now: Date, groupOffers = true): Promise<KeepChange[]> => {
  // The lock an offer turned on and a markets save take, so neither counts a place while this ranks them.
  await serialise(tx, area === 'offers' ? `offers:live:${storeId}` : `store_markets:${storeId}`)
  return tx<KeepChange[]>`
    with r as (${ranking(tx, area, storeId, picks, limit, now, groupOffers)}),
    paused as (${pause(tx, area, storeId, false, 'plan')}),
    back as (${pause(tx, area, storeId, true, null)})
    select 'paused' as change, id, name from paused union all select 'back' as change, id, name from back
  `
}

/** A plan without `group_offers` pauses every live group offer; the ranking brings them back once it has it again. */
export const applyGroupOfferPause = (tx: ScopedSql, storeId: string, now: Date): Promise<KeepChange[]> =>
  tx<KeepChange[]>`
    update promotion p set paused_by = 'plan'
    where ${liveOffer(tx, storeId, now)} and p.paused_by is null and ${groupOffer(tx)}
    returning 'paused' as change, p.id::text as id, p.name`

const pickColumn = { offers: 'keep_offers', currencies: 'keep_currencies', languages: 'keep_languages' } as const

export const saveKeepSellingPicks = async (tx: ScopedSql, area: SellingArea, storeId: string, ids: readonly string[] | null): Promise<void> => {
  const value = ids ? pgArray([...ids]) : null
  await tx`update store_subscription set ${tx(pickColumn[area])} = ${area === 'offers' ? tx`${value}::uuid[]` : tx`${value}::text[]`} where store_id = ${storeId}`
}

export const selectKeepSellingPicks = async (tx: ScopedSql, storeId: string): Promise<Record<SellingArea, string[]>> => {
  const [row] = await tx<{ offers: string[] | null; currencies: string[] | null; languages: string[] | null }[]>`
    select to_jsonb(keep_offers) as offers, to_jsonb(keep_currencies) as currencies, to_jsonb(keep_languages) as languages from store_subscription where store_id = ${storeId}
  `
  return { offers: row?.offers ?? [], currencies: row?.currencies ?? [], languages: row?.languages ?? [] }
}
