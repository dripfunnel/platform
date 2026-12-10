import type { Entitlements } from './planKeys'
import { pgArray, type ScopedSql } from './index'

// The store's latest plan change made by its partner (SAAS §6.2, #1942), one row per store, in system scope.

export interface PlanNoticeRow {
  store_id: string
  plan_id: string
  plan_name: string
  changed_at: Date
  included: string[]
  lowered: string[]
  paused_products: number
  paused_staff: number
  paused_suppliers: number
  paused_riders: number
  dismissed_at: Date | null
}

export type NewPlanNotice = Omit<PlanNoticeRow, 'plan_name' | 'dismissed_at'> & { partner_id: string }

/** One version's stored values; a key the version doesn't hold is left out. */
export const selectVersionEntitlements = async (tx: ScopedSql, planId: string, version: number): Promise<Partial<Entitlements>> => {
  const rows = await tx<{ key: string; enabled: boolean | null; amount: number | null }[]>`
    select key, enabled, amount from plan_entitlement where plan_id = ${planId} and version = ${version}
  `
  return Object.fromEntries(rows.flatMap((r) => (r.enabled ?? r.amount) === null ? [] : [[r.key, r.enabled ?? r.amount]])) as Partial<Entitlements>
}

export const selectPlanVersion = async (tx: ScopedSql, planId: string): Promise<number | null> =>
  (await tx<{ version: number }[]>`select version from plan where id = ${planId}`)[0]?.version ?? null

export const selectPlanPausedCounts = async (tx: ScopedSql, storeId: string) => {
  const [row] = await tx<{ products: number; staff: number; suppliers: number; riders: number }[]>`
    select
      (select count(*)::int from product where store_id = ${storeId} and deleted_at is null and hidden_by = 'plan') as products,
      (select count(*)::int from membership where store_id = ${storeId} and seller_id is null and paused_by = 'plan') as staff,
      (select count(*)::int from seller where store_id = ${storeId} and paused_by = 'plan') as suppliers,
      (select count(*)::int from rider where store_id = ${storeId} and paused_by = 'plan') as riders
  `
  return row ?? { products: 0, staff: 0, suppliers: 0, riders: 0 }
}

/** Replaces the store's notice with a newer change; an older or the same change leaves it, dismissal included. True when this change is the store's notice. */
export const upsertPlanNotice = async (tx: ScopedSql, n: NewPlanNotice): Promise<boolean> => {
  await tx`
    insert into store_plan_notice (store_id, partner_id, plan_id, changed_at, included, lowered, paused_products, paused_staff, paused_suppliers, paused_riders)
    values (${n.store_id}, ${n.partner_id}, ${n.plan_id}, ${n.changed_at}, ${pgArray(n.included)}::text[], ${pgArray(n.lowered)}::text[], ${n.paused_products}, ${n.paused_staff}, ${n.paused_suppliers}, ${n.paused_riders})
    on conflict (store_id) do update set
      partner_id = excluded.partner_id, plan_id = excluded.plan_id, changed_at = excluded.changed_at, included = excluded.included, lowered = excluded.lowered,
      paused_products = excluded.paused_products, paused_staff = excluded.paused_staff, paused_suppliers = excluded.paused_suppliers, paused_riders = excluded.paused_riders,
      dismissed_at = null, dismissed_by = null
    where store_plan_notice.changed_at < excluded.changed_at
  `
  const [row] = await tx<{ changed_at: Date }[]>`select changed_at from store_plan_notice where store_id = ${n.store_id}`
  return row?.changed_at.getTime() === n.changed_at.getTime()
}

export const selectPlanNotice = async (tx: ScopedSql, storeId: string): Promise<PlanNoticeRow | null> =>
  (
    await tx<PlanNoticeRow[]>`
      select n.store_id, n.plan_id, p.name as plan_name, n.changed_at, to_jsonb(n.included) as included, to_jsonb(n.lowered) as lowered,
        n.paused_products, n.paused_staff, n.paused_suppliers, n.paused_riders, n.dismissed_at
      from store_plan_notice n join plan p on p.id = n.plan_id
      where n.store_id = ${storeId}
    `
  )[0] ?? null

/** Dismisses the store's notice for every Owner; false when there is none open. */
export const dismissPlanNotice = async (tx: ScopedSql, storeId: string, userId: string, at: Date): Promise<boolean> =>
  (await tx`update store_plan_notice set dismissed_at = ${at}, dismissed_by = ${userId} where store_id = ${storeId} and dismissed_at is null returning store_id`).length === 1
