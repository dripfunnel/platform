import type postgres from 'postgres'
import type { ActivityLog } from '#auth/activity'
import { withSystemScope, type ScopedSql } from '#db/scoped/index'
import { endDomainGrace, markStorefrontWaiting, pauseEndedDomains, pauseUnservedDomains, saveSwitchesOn, selectSwitchesOnBefore, selectSwitchesOnNow, startDomainGrace } from '#db/scoped/planFeatures'
import { planKeyDefs } from '#db/scoped/planKeys'
import { queueHostPurge } from '#saas/domains/hostnames'
import { en } from '#saas/email/messages'
import { queueSideEffect } from '#saas/outbox/index'

// The on/off features a smaller plan removes (SAAS §6.2, #1843): each stops where it is checked, what shoppers saw is
// kept, and an upgrade brings it back. This step logs each switch that changed, sends what the live site shows to the
// next publish, and counts the store's own domain down 30 days (SAAS §8).

/** Every enforced on/off row; Planned rows are never checked, so never change anything (SAAS §6.1). */
export const enforcedSwitches = planKeyDefs.filter((d) => d.kind === 'switch' && d.enforced).map((d) => d.key)
/** What the live site shows from the plan, frozen at each publish: the product page's sections and "Powered by". */
const siteSwitches: readonly string[] = ['size_charts', 'badges', 'faqs_related', 'aplus', 'product_video', 'powered_by_removal']
export const domainGraceDays = 30
const dayMs = 86_400_000

const billingJob = (partnerId: string, storeId: string) =>
  ({ category: 'system', result: 'success', actorKind: 'job', actorId: null, actorLabel: 'Billing', partnerId, storeId, api: null, visibility: 'store', requestId: null, ip: null, userAgent: null }) as const

const domainTarget = (d: { id: string; host: string }) => ({ type: 'custom_domain', id: d.id, label: d.host })

/** The keep step's part for on/off features, on the plan the store is on now. */
export const keepFeaturesWithinPlan = async (tx: ScopedSql, activity: ActivityLog, sub: { partner_id: string; plan_name: string }, storeId: string, at: Date): Promise<void> => {
  const on = await selectSwitchesOnNow(tx, storeId, enforcedSwitches)
  const before = await selectSwitchesOnBefore(tx, storeId)
  if (before) {
    const changed = [...before.filter((k) => !on.includes(k)).map((key) => ({ key, action: 'plan.feature_paused' })), ...on.filter((k) => !before.includes(k)).map((key) => ({ key, action: 'plan.feature_restored' }))]
    for (const c of changed) {
      await activity.record(tx, { ...billingJob(sub.partner_id, storeId), action: c.action, target: { type: 'plan_key', id: c.key, label: en.storePlanNotice.settings[c.key] ?? c.key }, reason: sub.plan_name })
    }
    if (changed.some((c) => siteSwitches.includes(c.key))) await markStorefrontWaiting(tx, storeId, at)
  }
  await saveSwitchesOn(tx, storeId, on)

  if (on.includes('custom_domain')) {
    for (const d of await endDomainGrace(tx, storeId)) {
      await activity.record(tx, { ...billingJob(sub.partner_id, storeId), action: 'domain.plan_restored', target: domainTarget(d), reason: sub.plan_name })
      if (d.paused) await queueHostPurge(tx, { id: d.id, storeId, partnerId: sub.partner_id, host: d.host }, 'live', at)
    }
    return
  }
  for (const d of await pauseUnservedDomains(tx, storeId)) {
    await activity.record(tx, { ...billingJob(sub.partner_id, storeId), action: 'domain.plan_paused', target: domainTarget(d), reason: sub.plan_name })
  }
  const endsAt = new Date(at.getTime() + domainGraceDays * dayMs)
  for (const d of await startDomainGrace(tx, storeId, endsAt)) {
    await activity.record(tx, {
      ...billingJob(sub.partner_id, storeId),
      action: 'domain.plan_ending',
      target: domainTarget(d),
      reason: sub.plan_name,
      changes: [{ field: 'serves_until', before: null, after: endsAt.toISOString() }],
    })
    await queueSideEffect(tx, {
      kind: 'email',
      idempotencyKey: `store-domain-ending:${d.id}:${endsAt.toISOString()}`,
      payload: { template: 'store-domain-ending', storeId, domainId: d.id, endsAt: endsAt.toISOString() },
      partnerId: sub.partner_id,
      storeId,
    })
  }
}

const sweepSize = 100

/** The daily cron's step: a domain whose 30 days have passed stops serving, and its address redirects (SAAS §8). */
export const pauseEndedDomainGrace = async (sql: postgres.Sql, activity: ActivityLog, now: Date, limit = sweepSize): Promise<number> => {
  let total = 0
  for (;;) {
    const done = await withSystemScope(sql, async (tx) => {
      const paused = await pauseEndedDomains(tx, now, limit)
      for (const d of paused) {
        await activity.record(tx, { ...billingJob(d.partner_id, d.store_id), action: 'domain.plan_paused', target: domainTarget(d), reason: null })
        await queueHostPurge(tx, { id: d.id, storeId: d.store_id, partnerId: d.partner_id, host: d.host }, 'removed', now)
      }
      return paused.length
    })
    total += done
    if (done < limit) return total
  }
}
