import type postgres from 'postgres'
import type { ActivityLog } from '#auth/activity'
import { logEvent } from '#core/log'
import { withSystemScope, type ScopedSql } from '#db/scoped/index'
import { selectStoreForUpdate } from '#db/scoped/stores'
import { applyPlan, markMoveFailed, markPlanUnpaid, selectBillingSubscription, selectDueMoves } from '#db/scoped/storeBilling'
import { selectPlanPrice } from '#db/scoped/razorpayBilling'
import { transitionStore } from '#saas/stores/index'
import { billingJob } from './keep'
import { keepAfterPartnerChange } from './planNotice'
import { addInterval } from './quote'

// A partner's scheduled move (Next billing date, a plan edit at renewal, a retire with a move date) taken at its date by
// the billing cron, for a store no subscription pays for (SAAS §6.3, §7.4).

const sweepSize = 100

/** Thrown for a move to a version not priced in the store's currency and interval; the store goes behind the rest. */
class UnpricedMove extends Error {
  override name = 'UnpricedMove'
}

const applyMove = async (tx: ScopedSql, activity: ActivityLog, storeId: string, now: Date): Promise<boolean> => {
  const sub = await selectBillingSubscription(tx, storeId, true)
  if (!sub?.next_plan_id || !sub.next_plan_version || !sub.change_at || sub.change_at > now) return false
  if (sub.razorpay_subscription_id || sub.stripe_subscription_id || sub.status === 'cancelled') return false
  // A trial keeps its plan to its end, where the move takes the free plan's place (SAAS §4.2).
  // A move dated after the trial's end waits for the trial step to end it first, however late the cron runs.
  if (sub.status === 'trial' && sub.trial_ends_at && (sub.trial_ends_at > now || sub.change_at > sub.trial_ends_at)) return false
  const store = await selectStoreForUpdate(tx, storeId)
  if (!store || !(store.status === 'trial' || store.status === 'active' || store.status === 'past_due')) return false
  const to = { planId: sub.next_plan_id, version: sub.next_plan_version }
  const interval = sub.next_interval ?? sub.interval
  const amount = await selectPlanPrice(tx, to.planId, to.version, sub.currency, interval)
  if (amount === null) throw new UnpricedMove()
  const free = amount === 0
  await applyPlan(tx, storeId, { planId: to.planId, planVersion: to.version, interval, amount, subscriptionId: null, periodStart: sub.change_at, periodEnd: addInterval(sub.change_at, interval), activate: free })
  if (free) {
    if (store.status !== 'active') await transitionStore(tx, store, { to: 'active' }, now)
  } else {
    await markPlanUnpaid(tx, storeId)
    if (store.status !== 'past_due') await transitionStore(tx, store, { to: 'past_due' }, now)
  }
  const change = { fromPlanId: sub.plan_id, fromVersion: sub.plan_version, toPlanId: to.planId, toVersion: to.version, at: now.toISOString() }
  await keepAfterPartnerChange(tx, activity, storeId, now, { partnerId: sub.partner_id, change })
  await activity.record(tx, {
    ...billingJob(sub.partner_id, storeId),
    action: 'billing.plan_changed',
    target: { type: 'store', id: storeId, label: sub.store_name },
    reason: 'scheduled',
    changes: [{ field: 'plan', before: sub.plan_id, after: to.planId }],
  })
  return true
}

/** The cron's move step, before the trial step: each store is its own transaction; one that fails is counted and goes behind the rest. */
export const applyDueMoves = async (sql: postgres.Sql, activity: ActivityLog, now: Date, limit = sweepSize): Promise<{ applied: number; failed: number }> => {
  const due = await withSystemScope(sql, (tx) => selectDueMoves(tx, now, limit))
  const done = { applied: 0, failed: 0 }
  for (const { store_id: storeId } of due) {
    try {
      if (await withSystemScope(sql, (tx) => applyMove(tx, activity, storeId, now))) done.applied += 1
    } catch (error: unknown) {
      done.failed += 1
      logEvent({ event: 'plan_move_failed', api: 'system', storeId, code: error instanceof Error ? error.name : 'unknown' })
      await withSystemScope(sql, (tx) => markMoveFailed(tx, storeId, now)).catch(() => undefined)
    }
  }
  return done
}
