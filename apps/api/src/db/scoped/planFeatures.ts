import { pgArray, type ScopedSql } from './index'

// The on/off features a smaller plan removes (SAAS §6.2, §8; #1843), in system scope by the store's own id.

/** Which of these switches the plan the store is on has on; a switch it doesn't hold is off, as `can` reads it. */
export const selectSwitchesOnNow = async (tx: ScopedSql, storeId: string, keys: readonly string[]): Promise<string[]> =>
  (
    await tx<{ key: string }[]>`
      select e.key from store_subscription sub
      join plan_entitlement e on e.plan_id = sub.plan_id and e.version = sub.plan_version
      where sub.store_id = ${storeId} and e.key = any(${pgArray([...keys])}::text[]) and e.enabled
      order by e.key`
  ).map((r) => r.key)

/** Which of these switches a plan version has on. */
export const selectVersionSwitchesOn = async (tx: ScopedSql, planId: string, version: number, keys: readonly string[]): Promise<string[]> =>
  (await tx<{ key: string }[]>`select key from plan_entitlement where plan_id = ${planId} and version = ${version} and key = any(${pgArray([...keys])}::text[]) and enabled order by key`).map((r) => r.key)

/** The switches on at the store's last keep step; null before its first. */
export const selectSwitchesOnBefore = async (tx: ScopedSql, storeId: string): Promise<string[] | null> =>
  (await tx<{ keys: string[] | null }[]>`select to_jsonb(switches_on) as keys from store_subscription where store_id = ${storeId}`)[0]?.keys ?? null

export const saveSwitchesOn = async (tx: ScopedSql, storeId: string, keys: readonly string[]): Promise<void> => {
  await tx`update store_subscription set switches_on = ${pgArray([...keys])}::text[] where store_id = ${storeId}`
}

/** The live site waits for a publish, as a settings change does (DATA-MODEL §7.8), so the automatic one carries it. */
export const markStorefrontWaiting = async (tx: ScopedSql, storeId: string, at: Date): Promise<void> => {
  await tx`
    update storefront set
      changes_since = coalesce(changes_since, ${at}),
      changed_kinds = case when 'settings' = any(changed_kinds) then changed_kinds else array_append(changed_kinds, 'settings') end,
      change_seq = change_seq + 1
    where store_id = ${storeId}`
}

export interface PlanDomainRow {
  id: string
  host: string
  plan_ends_at: Date | null
  paused: boolean
}

/** Starts the 30 days of each of the store's serving domains not already counting down; answers those it started. */
export const startDomainGrace = (tx: ScopedSql, storeId: string, endsAt: Date): Promise<PlanDomainRow[]> =>
  tx<PlanDomainRow[]>`
    update custom_domain set plan_ends_at = ${endsAt}
    where store_id = ${storeId} and plan_ends_at is null and paused_by is null and status in ('live', 'expiring')
    returning id, host, plan_ends_at, false as paused`

/** Pauses at once each of the store's domains not serving yet, so one going live later never serves on this plan. */
export const pauseUnservedDomains = (tx: ScopedSql, storeId: string): Promise<PlanDomainRow[]> =>
  tx<PlanDomainRow[]>`
    update custom_domain set paused_by = 'plan'
    where store_id = ${storeId} and plan_ends_at is null and paused_by is null and status not in ('live', 'expiring')
    returning id, host, plan_ends_at, true as paused`

/** Brings every domain the plan counted down or paused back; answers each, and whether it was paused. */
export const endDomainGrace = (tx: ScopedSql, storeId: string): Promise<PlanDomainRow[]> =>
  tx<PlanDomainRow[]>`
    with before as (select id, paused_by is not null as paused from custom_domain where store_id = ${storeId} and (plan_ends_at is not null or paused_by is not null) for update)
    update custom_domain c set plan_ends_at = null, paused_by = null from before b
    where c.id = b.id
    returning c.id, c.host, null::timestamptz as plan_ends_at, b.paused`

/** The cron's step: each domain whose 30 days have passed stops serving, a batch at a time (SAAS §8). */
export const pauseEndedDomains = (tx: ScopedSql, now: Date, limit: number): Promise<{ id: string; store_id: string; partner_id: string; host: string }[]> =>
  tx<{ id: string; store_id: string; partner_id: string; host: string }[]>`
    with due as (
      select c.id from custom_domain c
      where c.plan_ends_at is not null and c.plan_ends_at <= ${now} and c.paused_by is null
      order by c.plan_ends_at, c.id limit ${limit} for update skip locked
    )
    update custom_domain c set paused_by = 'plan' from due, store s
    where c.id = due.id and s.id = c.store_id
    returning c.id, c.store_id, s.partner_id, c.host`

/** The store's domain the plan counts down or has paused, for Billing. */
export const selectPlanDomain = async (tx: ScopedSql, storeId: string): Promise<PlanDomainRow | null> =>
  (
    await tx<PlanDomainRow[]>`
      select id, host, plan_ends_at, paused_by is not null as paused from custom_domain
      where store_id = ${storeId} and (plan_ends_at is not null or paused_by is not null)
      order by plan_ends_at nulls last, id limit 1`
  )[0] ?? null

/** One domain by id, for its email. */
export const selectPlanDomainById = async (tx: ScopedSql, id: string): Promise<(PlanDomainRow & { store_id: string }) | null> =>
  (await tx<(PlanDomainRow & { store_id: string })[]>`select id, store_id, host, plan_ends_at, paused_by is not null as paused from custom_domain where id = ${id}`)[0] ?? null
