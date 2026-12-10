import { selectStoreEntitlement } from './entitlements'
import { pgArray, serialise, type ScopedSql } from './index'
import { lockStorePeople } from './people'

// Choose what to keep for people (SAAS §6.2, #1841): staff seats, suppliers and riders over a smaller plan's limit are
// paused (`paused_by = 'plan'`), never deleted. Only those who joined are ranked; invitations stay and are checked on
// acceptance. Read and written in system scope by billing, always by the store's own id.

export const keepAreas = ['staff', 'suppliers', 'riders'] as const
export type KeepArea = (typeof keepAreas)[number]

export interface KeepPersonRow {
  id: string
  name: string
  /** Stays whatever is ticked: a rider with a delivery on the way. */
  always: boolean
  paused: boolean
  kept: boolean
}

export interface KeepChange {
  change: 'paused' | 'back'
  id: string
  name: string
}

// After the picks, those not paused now come first, so a later run never undoes the Owner's last choice; then the
// default: staff and riders earliest added, suppliers with an order waiting to ship, then the most recent sale.
const ranking = (tx: ScopedSql, area: KeepArea, storeId: string, picks: readonly string[], limit: number) => {
  const picked = pgArray([...picks])
  switch (area) {
    case 'staff':
      return tx`
        with ranked as (
          select m.id, coalesce(nullif(u.name, ''), u.email) as name, false as always, m.paused_by is not null as paused,
            row_number() over (order by m.id = any(${picked}::uuid[]) desc, m.paused_by is null desc, m.created_at, m.id) as rank
          from membership m join "user" u on u.id = m.user_id
          where m.store_id = ${storeId} and m.seller_id is null and m.status = 'active' and m.role_key <> 'owner'
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
    case 'riders':
      return tx`
        with busy as (select distinct rider_id from delivery where store_id = ${storeId} and state in ('assigned', 'picked_up') and rider_id is not null),
        ranked as (
          select r.id, r.name, b.rider_id is not null as always, r.paused_by is not null as paused,
            row_number() over (order by b.rider_id is not null desc, r.id = any(${picked}::uuid[]) desc, r.paused_by is null desc, r.created_at, r.id) as rank
          from rider r left join busy b on b.rider_id = r.id
          where r.store_id = ${storeId} and r.status = 'active'
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
    case 'suppliers':
      return tx`
        with waiting as (
          select distinct l.seller_id from order_line l join "order" o on o.id = l.order_id
          where o.store_id = ${storeId} and o.state = 'placed' and o.fulfilment_state <> 'fulfilled' and l.fulfilled_quantity < l.quantity and l.seller_id is not null
        ),
        sold as (
          select l.seller_id, max(o.placed_at) as at from order_line l join "order" o on o.id = l.order_id
          where o.store_id = ${storeId} and o.state = 'placed' and l.seller_id is not null group by l.seller_id
        ),
        ranked as (
          select s.id, s.name, false as always, s.paused_by is not null as paused,
            row_number() over (order by s.id = any(${picked}::uuid[]) desc, s.paused_by is null desc, w.seller_id is not null desc, sold.at desc nulls last, s.created_at, s.id) as rank
          from seller s left join waiting w on w.seller_id = s.id left join sold on sold.seller_id = s.id
          where s.store_id = ${storeId} and s.status = 'active'
        )
        select id, name, always, paused, (always or rank <= ${limit}) as kept, rank from ranked
      `
  }
}

/** One page of everyone the area ranks, in order from `offset`, with whether keeping within `limit` keeps them. */
export const selectKeepPeople = (tx: ScopedSql, area: KeepArea, storeId: string, picks: readonly string[], limit: number, offset: number, pageSize: number): Promise<KeepPersonRow[]> =>
  tx<KeepPersonRow[]>`with r as (${ranking(tx, area, storeId, picks, limit)}) select id, name, always, paused, kept from r order by rank offset ${offset} limit ${pageSize}`

/** Every id keeping within `limit` keeps, at most `listMax`, and which of them always stay: the ticks on every page. */
export const selectKeptPeople = (tx: ScopedSql, area: KeepArea, storeId: string, picks: readonly string[], limit: number, listMax: number): Promise<{ id: string; always: boolean }[]> =>
  tx<{ id: string; always: boolean }[]>`with r as (${ranking(tx, area, storeId, picks, limit)}) select id, always from r where kept order by rank limit ${listMax}`

/** How many the area ranks: over the limit when more than it. */
export const countKeepPeople = async (tx: ScopedSql, area: KeepArea, storeId: string): Promise<number> =>
  (await tx<{ n: number }[]>`with r as (${ranking(tx, area, storeId, [], 0)}) select count(*)::int as n from r`)[0]?.n ?? 0

const table = { staff: 'membership', suppliers: 'seller', riders: 'rider' } as const

/** Pauses who is over `limit` and brings back who is kept; answers each change, for the activity log. */
export const applyPeopleKeep = async (tx: ScopedSql, area: KeepArea, storeId: string, picks: readonly string[], limit: number): Promise<KeepChange[]> => {
  // The lock a join, resume or restore takes, so none counts a place while this ranks them.
  if (area === 'riders') await serialise(tx, `riders:${storeId}`)
  else await lockStorePeople(tx, storeId)
  return tx<KeepChange[]>`
    with r as (${ranking(tx, area, storeId, picks, limit)}),
    paused as (
      update ${tx(table[area])} t set paused_by = 'plan' from r
      where t.id = r.id and t.store_id = ${storeId} and not r.kept and t.paused_by is null returning t.id, r.name
    ),
    back as (
      update ${tx(table[area])} t set paused_by = null from r
      where t.id = r.id and t.store_id = ${storeId} and r.kept and t.paused_by = 'plan' returning t.id, r.name
    )
    select 'paused' as change, id, name from paused union all select 'back' as change, id, name from back
  `
}

const pickColumn = { staff: 'keep_staff', suppliers: 'keep_suppliers', riders: 'keep_riders' } as const

export const saveKeepPeoplePicks = async (tx: ScopedSql, area: KeepArea, storeId: string, ids: readonly string[] | null): Promise<void> => {
  await tx`update store_subscription set ${tx(pickColumn[area])} = ${ids ? pgArray([...ids]) : null}::uuid[] where store_id = ${storeId}`
}

export const selectKeepPeoplePicks = async (tx: ScopedSql, storeId: string): Promise<Record<KeepArea, string[]>> => {
  const [row] = await tx<{ staff: string[] | null; suppliers: string[] | null; riders: string[] | null }[]>`
    select to_jsonb(keep_staff) as staff, to_jsonb(keep_suppliers) as suppliers, to_jsonb(keep_riders) as riders from store_subscription where store_id = ${storeId}
  `
  return { staff: row?.staff ?? [], suppliers: row?.suppliers ?? [], riders: row?.riders ?? [] }
}

/** Which of these ids the area ranks in this store. */
export const selectKeepPeopleIds = async (tx: ScopedSql, area: KeepArea, storeId: string, ids: readonly string[]): Promise<string[]> =>
  ids.length === 0 ? [] : (await tx<{ id: string }[]>`with r as (${ranking(tx, area, storeId, [], 0)}) select id from r where id = any(${pgArray([...ids])}::uuid[])`).map((r) => r.id)

/** Whether an invitee joining fits the area's limit on the plan the store is on; none set holds everyone. An invited
 * rider or supplier already holds a place in the count (the plan counts them); a staff invitation does not. */
export const roomFor = async (tx: ScopedSql, area: KeepArea, storeId: string, at: Date): Promise<boolean> => {
  const { amount } = await selectStoreEntitlement(tx, storeId, area, at)
  if (amount === null) return true
  const held = await countHeldPlaces(tx, area, storeId)
  return area === 'staff' ? held < amount : held <= amount
}

/** Those who hold a place now, for a join, resume or restore to check against the limit (SAAS §6.2). */
export const countHeldPlaces = async (tx: ScopedSql, area: KeepArea, storeId: string): Promise<number> => {
  const held =
    area === 'staff'
      ? tx`select count(*)::int as n from membership where store_id = ${storeId} and seller_id is null and status = 'active' and role_key <> 'owner' and paused_by is null`
      : tx`select count(*)::int as n from ${tx(table[area])} where store_id = ${storeId} and status in ('invited', 'active') and paused_by is null`
  return (await tx<{ n: number }[]>`${held}`)[0]?.n ?? 0
}
