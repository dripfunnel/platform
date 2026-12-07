import { pgArray, type ScopedSql } from './index'

// The catalogue of migrations/0013 (SAAS.md §6.1, §6.3).
import { amountKeys, choiceKeys, switchKeys, type AmountKey, type Entitlements, type SwitchKey } from './planKeys'
export { amountKeys, switchKeys, type AmountKey, type SwitchKey, type Entitlements } from './planKeys'

/** Minor units per currency; null is "Not priced". */
export interface PlanVersionPrice {
  currency: string
  monthly: number | null
  yearly: number | null
}

export interface NewPlanVersion {
  planId: string
  partnerId: string
  trialDays: number
  prices: readonly PlanVersionPrice[]
  entitlements: Entitlements
  by: { kind: 'partner_user' | 'staff' | 'system'; label: string }
}

/** One version's prices and values; its `plan_version` row too unless it is the first, which the plan's own trigger writes. */
export const writeVersionRows = async (tx: ScopedSql, v: Omit<NewPlanVersion, 'entitlements'> & { version: number; entitlements: Entitlements | null }): Promise<void> => {
  if (v.version > 1) {
    await tx`
      insert into plan_version (plan_id, partner_id, version, trial_days, created_by_kind, created_by_label)
      values (${v.planId}, ${v.partnerId}, ${v.version}, ${v.trialDays}, ${v.by.kind}, ${v.by.label})
    `
  }
  const base = { plan_id: v.planId, partner_id: v.partnerId, version: v.version }
  if (v.prices.length > 0) {
    const prices = v.prices.map((p) => ({ ...base, currency: p.currency, monthly_amount: p.monthly, yearly_amount: p.yearly }))
    await tx`insert into plan_price ${tx(prices, 'plan_id', 'partner_id', 'version', 'currency', 'monthly_amount', 'yearly_amount')}`
  }
  const values = v.entitlements
  if (!values) return
  const rows = [
    ...switchKeys.map((key) => ({ ...base, key, enabled: values[key], amount: null })),
    ...[...amountKeys, ...choiceKeys].map((key) => ({ ...base, key, enabled: null, amount: values[key] })),
  ]
  await tx`insert into plan_entitlement ${tx(rows, 'plan_id', 'partner_id', 'version', 'key', 'enabled', 'amount')}`
}

/** The next version, under the plan's row lock so concurrent edits never share a number (SAAS §6.3). */
export const insertPlanVersion = async (tx: ScopedSql, v: NewPlanVersion): Promise<number> => {
  const [row] = await tx<{ version: number }[]>`
    update plan set version = version + 1, trial_days = ${v.trialDays}
    where id = ${v.planId} and partner_id = ${v.partnerId}
    returning version
  `
  if (!row) throw new Error('plan version: no such plan in scope')
  await writeVersionRows(tx, { ...v, version: row.version })
  return row.version
}

/** In the contract's fee currency, which the fee then holds (a contract must exist). */
export const setPlanFee = async (tx: ScopedSql, planId: string, partnerId: string, amount: number): Promise<void> => {
  const rows = await tx`
    insert into plan_fee (plan_id, partner_id, amount, currency)
    select ${planId}, ${partnerId}, ${amount}, fee_currency from partner_contract where partner_id = ${partnerId}
    on conflict (plan_id) do update set amount = excluded.amount, currency = excluded.currency
    returning plan_id
  `
  if (rows.length === 0) throw new Error('plan fee: the partner has no contract')
}

export const setPlanCeiling = async (tx: ScopedSql, key: AmountKey, amount: number): Promise<void> => {
  await tx`insert into plan_ceiling (key, amount) values (${key}, ${amount}) on conflict (key) do update set amount = excluded.amount`
}

export interface PartnerContract {
  partnerId: string
  feeCurrency: string
  poweredByRemovable: boolean
  poweredByNote: 'contract' | 'firstYear' | null
  /** Each other currency the partner prices in: units per unit of the fee currency as a decimal string, or null for none. */
  rates: Record<string, string | null>
}

export const setPartnerContract = async (tx: ScopedSql, c: PartnerContract): Promise<void> => {
  // A rate is per unit of the fee currency, so a new fee currency leaves none standing.
  await tx`
    delete from partner_contract_rate r using partner_contract k
    where r.partner_id = ${c.partnerId} and k.partner_id = r.partner_id and k.fee_currency <> ${c.feeCurrency}
  `
  await tx`
    insert into partner_contract (partner_id, fee_currency, powered_by_removable, powered_by_note)
    values (${c.partnerId}, ${c.feeCurrency}, ${c.poweredByRemovable}, ${c.poweredByNote})
    on conflict (partner_id) do update set fee_currency = excluded.fee_currency,
      powered_by_removable = excluded.powered_by_removable, powered_by_note = excluded.powered_by_note
  `
  const others = Object.keys(c.rates).filter((currency) => currency !== c.feeCurrency)
  await tx`delete from partner_contract_rate where partner_id = ${c.partnerId} and not (currency = any(${pgArray(others)}::text[]))`
  for (const currency of others) {
    // A currency named without a rate keeps the one it has (0062).
    await tx`
      insert into partner_contract_rate (partner_id, currency, per_fee_unit) values (${c.partnerId}, ${currency}, ${c.rates[currency] ?? null}::numeric)
      on conflict (partner_id, currency) do update set per_fee_unit = coalesce(excluded.per_fee_unit, partner_contract_rate.per_fee_unit)
    `
  }
}

/** Currencies a draft or Live plan's current version has a price row in. */
export const selectPricedCurrencies = async (tx: ScopedSql, partnerId: string): Promise<string[]> =>
  (
    await tx<{ currency: string }[]>`
      select distinct pp.currency from plan p join plan_price pp on pp.plan_id = p.id and pp.version = p.version
      where p.partner_id = ${partnerId} and p.status <> 'retired' order by pp.currency
    `
  ).map((r) => r.currency)

export interface PlanVersionRead {
  version: number
  trialDays: number
  prices: PlanVersionPrice[]
  entitlements: Partial<Entitlements>
}

export const selectPlanVersion = async (tx: ScopedSql, planId: string, version: number): Promise<PlanVersionRead | null> => {
  const [head] = await tx<{ trial_days: number }[]>`select trial_days from plan_version where plan_id = ${planId} and version = ${version}`
  if (!head) return null
  const prices = await tx<{ currency: string; monthly_amount: number | null; yearly_amount: number | null }[]>`
    select currency, monthly_amount, yearly_amount from plan_price where plan_id = ${planId} and version = ${version} order by currency
  `
  const rows = await tx<{ key: SwitchKey | AmountKey; enabled: boolean | null; amount: number | null }[]>`
    select key, enabled, amount from plan_entitlement where plan_id = ${planId} and version = ${version}
  `
  return {
    version,
    trialDays: head.trial_days,
    prices: prices.map((p) => ({ currency: p.currency, monthly: p.monthly_amount, yearly: p.yearly_amount })),
    entitlements: Object.fromEntries(rows.map((r) => [r.key, r.enabled ?? r.amount])),
  }
}

/**
 * The house partner's plan a signed-up partner starts with (SAAS.md §3.2): its default, else its cheapest live plan,
 * as merchant sign-up picks a trial's plan (§4.1). Null with no live house plan. Called in system scope.
 */
export const selectHousePlanToCopy = async (tx: ScopedSql): Promise<string | null> =>
  (
    await tx<{ id: string }[]>`
      select p.id from partner h join plan p on p.partner_id = h.id and p.status = 'live'
      where h.is_house and h.state <> 'closed'
      order by p.id is not distinct from h.default_plan_id desc,
        (select min(pp.monthly_amount) from plan_price pp where pp.plan_id = p.id and pp.version = p.version) nulls last, p.id
      limit 1
    `
  )[0]?.id ?? null

/**
 * A copy of a plan's current version as the partner's Live default plan: its text, trial, prices and values, with
 * "Powered by" removal off, which only a contract allows (0013). Called in system scope.
 */
export const copyPlanAsDefault = async (tx: ScopedSql, fromPlanId: string, partnerId: string): Promise<{ id: string; name: string }> => {
  const [plan] = await tx<{ id: string; name: string }[]>`
    insert into plan (partner_id, name, description, status, trial_days, max_products, max_staff)
    select ${partnerId}, name, description, 'live', trial_days, max_products, max_staff from plan where id = ${fromPlanId}
    returning id, name
  `
  if (!plan) throw new Error('plan copy: no such plan')
  await tx`
    insert into plan_price (plan_id, partner_id, version, currency, monthly_amount, yearly_amount)
    select ${plan.id}, ${partnerId}, 1, pp.currency, pp.monthly_amount, pp.yearly_amount
    from plan_price pp join plan p on p.id = pp.plan_id and pp.version = p.version where p.id = ${fromPlanId}
  `
  await tx`
    insert into plan_entitlement (plan_id, partner_id, version, key, enabled, amount)
    select ${plan.id}, ${partnerId}, 1, e.key, case when e.key = 'powered_by_removal' then false else e.enabled end, e.amount
    from plan_entitlement e join plan p on p.id = e.plan_id and e.version = p.version where p.id = ${fromPlanId}
  `
  await tx`update partner set default_plan_id = ${plan.id} where id = ${partnerId}`
  return plan
}
