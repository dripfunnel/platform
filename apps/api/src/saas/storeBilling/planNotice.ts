import { z } from 'zod'
import type { ActivityLog } from '#auth/activity'
import type { ScopedSql } from '#db/scoped/index'
import { backfillOf, planKeyDefs, type Entitlements, type PlanKey } from '#db/scoped/planKeys'
import { selectPlanNotice, selectPlanPausedCounts, selectVersionEntitlements, upsertPlanNotice } from '#db/scoped/planNotice'
import { queueSideEffect } from '#saas/outbox/index'
import { keepWithinPlan } from './keep'

// Telling the Owner what a partner's plan change made now did (SAAS §6.2, #1942): what the new plan turns on or raises,
// what it lowers, and what its keep step paused, as an email to the Owners and the portal's banner until one dismisses it.

/** The change a partner made, carried on its `plan.keep` row so the relay's retry tells it too. */
export const planChangeSchema = z.strictObject({ fromPlanId: z.guid().nullable(), fromVersion: z.number().int().min(1).nullable(), toPlanId: z.guid(), toVersion: z.number().int().min(1), at: z.iso.datetime() })
export type PlanChangeMade = z.infer<typeof planChangeSchema>

/** Each setting the new plan turns on or raises, and each it turns off or lowers, in the plan page's order; Planned rows are never checked, so left out. */
const planDifference = (before: Partial<Entitlements>, after: Partial<Entitlements>): { included: PlanKey[]; lowered: PlanKey[] } => {
  const included: PlanKey[] = []
  const lowered: PlanKey[] = []
  for (const def of planKeyDefs) {
    if (!def.enforced) continue
    const backfill = backfillOf(def)
    const valueOf = (values: Partial<Entitlements>) => Number((values as Partial<Record<PlanKey, boolean | number>>)[def.key] ?? backfill.enabled ?? backfill.amount ?? 0)
    const was = valueOf(before)
    const now = valueOf(after)
    if (now > was) included.push(def.key)
    if (now < was) lowered.push(def.key)
  }
  return { included, lowered }
}

/** Saves the change as the store's notice once its keep step has run, and queues the Owners' email once per change. */
const tellPlanChange = async (tx: ScopedSql, storeId: string, partnerId: string, change: PlanChangeMade): Promise<void> => {
  const before = change.fromPlanId && change.fromVersion ? await selectVersionEntitlements(tx, change.fromPlanId, change.fromVersion) : {}
  const { included, lowered } = planDifference(before, await selectVersionEntitlements(tx, change.toPlanId, change.toVersion))
  const paused = await selectPlanPausedCounts(tx, storeId)
  const changedAt = new Date(change.at)
  const latest = await upsertPlanNotice(tx, {
    store_id: storeId,
    partner_id: partnerId,
    plan_id: change.toPlanId,
    changed_at: changedAt,
    included,
    lowered,
    paused_products: paused.products,
    paused_staff: paused.staff,
    paused_suppliers: paused.suppliers,
    paused_riders: paused.riders,
  })
  if (!latest) return
  await queueSideEffect(tx, { kind: 'email', idempotencyKey: `store-plan-notice:${storeId}:${change.at}`, payload: { template: 'store-plan-notice', storeId, changedAt: change.at }, partnerId, storeId })
}

/** A partner's move made now: the merchant's keep step, then the Owners told what changed. */
export const keepAfterPartnerChange = async (tx: ScopedSql, activity: ActivityLog, storeId: string, at: Date, told?: { partnerId: string; change: PlanChangeMade }): Promise<void> => {
  await keepWithinPlan(tx, activity, storeId, at)
  if (told) await tellPlanChange(tx, storeId, told.partnerId, told.change)
}

export interface PlanNoticeDto {
  plan: { id: string; name: string }
  changedAt: Date
  included: string[]
  lowered: string[]
  paused: { products: number; staff: number; suppliers: number; riders: number }
}

/** The store's notice while no Owner has dismissed it. */
export const openPlanNotice = async (tx: ScopedSql, storeId: string): Promise<PlanNoticeDto | null> => {
  const row = await selectPlanNotice(tx, storeId)
  if (!row || row.dismissed_at) return null
  return {
    plan: { id: row.plan_id, name: row.plan_name },
    changedAt: row.changed_at,
    included: row.included,
    lowered: row.lowered,
    paused: { products: row.paused_products, staff: row.paused_staff, suppliers: row.paused_suppliers, riders: row.paused_riders },
  }
}
