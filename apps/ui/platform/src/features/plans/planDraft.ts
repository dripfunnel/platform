import { minorOf, moneyText, type Money } from '@dripfunnel/shared/format'
import { type EntitlementKey, type Plan, type PlanCeilings, type PlanInput } from '../../api/plans'
import { planKeyDefs, UNLIMITED } from '../../api/planKeys'
import { sameJson } from '../common/sameJson'

// The editor's draft: text as typed, so a half-typed price or limit is kept until it is saved.
export interface PlanDraft {
  name: string
  description: string
  trialDays: string
  prices: Record<string, { monthly: string; yearly: string }>
  toggles: Record<string, boolean>
  numbers: Record<string, string>
}

export const switchKeys = planKeyDefs.filter((d) => d.kind === 'switch').map((d) => d.key)
export const numberKeys = planKeyDefs.filter((d) => d.kind !== 'switch').map((d) => d.key)
// A new plan starts blank on the limits the API checks, and at the first choice or zero on the rest.
const defaultText = (key: string) => {
  const def = planKeyDefs.find((d) => d.key === key)
  return def?.enforced && def.kind === 'amount' ? '' : '0'
}
export const isUnlimited = (text: string) => numberOf(text) === UNLIMITED

const textOfMoney = (money: Money | null) => (money ? moneyText(money) : '')

export const draftOf = (plan: Plan | null, currencies: readonly string[], defaultTrial: number): PlanDraft => ({
  name: plan?.name ?? '',
  description: plan?.description ?? '',
  trialDays: String(plan?.trialDays ?? defaultTrial),
  prices: Object.fromEntries(
    currencies.map((currency) => {
      const price = plan?.prices.find((candidate) => candidate.currency === currency)
      return [currency, { monthly: textOfMoney(price?.monthly ?? null), yearly: textOfMoney(price?.yearly ?? null) }]
    }),
  ),
  toggles: Object.fromEntries(switchKeys.map((key) => [key, plan?.entitlements[key] === true])),
  numbers: Object.fromEntries(numberKeys.map((key) => [key, plan ? String(plan.entitlements[key] ?? 0) : defaultText(key)])),
})

export const isDirty = (draft: PlanDraft, original: PlanDraft) => !sameJson(draft, original)

export const numberOf = (text: string) => Number(text.replace(/\D/g, '') || '0')

// Rows the API would refuse: above a ceiling, or "Powered by" removed when the contract forbids it.
export const rowsAboveCeiling = (draft: PlanDraft, ceilings: PlanCeilings): EntitlementKey[] => [
  ...numberKeys.filter((key) => {
    const max = ceilings.amounts[key]
    return max !== null && max !== undefined && numberFor(draft, key, ceilings) > max
  }),
  ...(draft.toggles['powered_by_removal'] && !ceilings.powered.allowed ? ['powered_by_removal'] : []),
]

const aiModes = planKeyDefs.find((d) => d.key === 'ai_mode')?.choices ?? []
// AI design prompts are counted only on the plan's own AI (SAAS.md §9 "Whose key"); the editor asks for them on Monthly allowance (#1902).
export const showsAiPrompts = (draft: PlanDraft) => aiModes[Number(draft.numbers['ai_mode'] ?? '0')] === 'allowance'

// A hidden AI design prompts row saves 0 on the store's own key, and DripFunnel's maximum on Included.
const numberFor = (draft: PlanDraft, key: string, ceilings: PlanCeilings) => {
  if (key !== 'ai_prompts' || showsAiPrompts(draft)) return numberOf(draft.numbers[key] ?? '')
  return aiModes[Number(draft.numbers['ai_mode'] ?? '0')] === 'ownKey' ? 0 : (ceilings.amounts['ai_prompts'] ?? UNLIMITED)
}

// The draft's numbers after a row changes; a new AI choice starts AI design prompts blank.
export const numbersWith = (draft: PlanDraft, key: string, text: string): Record<string, string> => ({ ...draft.numbers, [key]: text, ...(key === 'ai_mode' ? { ai_prompts: '' } : {}) })

// Limits and allowances left blank: a new plan starts with none, and the API needs every one.
export const rowsMissing = (draft: PlanDraft): string[] => numberKeys.filter((key) => (key !== 'ai_prompts' || showsAiPrompts(draft)) && (draft.numbers[key] ?? '').trim() === '')

export const hasInvalidPrice = (draft: PlanDraft) => Object.entries(draft.prices).some(([currency, price]) => minorOf(price.monthly, currency) === 'invalid' || minorOf(price.yearly, currency) === 'invalid')

// The draft as the API's input; null while a price is not a number or a limit is blank.
export const inputOf = (draft: PlanDraft, ceilings: PlanCeilings): PlanInput | null => {
  if (hasInvalidPrice(draft) || rowsMissing(draft).length > 0) return null
  const prices = Object.entries(draft.prices).map(([currency, price]) => {
    const monthly = minorOf(price.monthly, currency)
    const yearly = minorOf(price.yearly, currency)
    return {
      currency,
      monthly: typeof monthly === 'number' ? { amount: monthly, currency } : null,
      yearly: typeof yearly === 'number' ? { amount: yearly, currency } : null,
    }
  })
  return {
    name: draft.name.trim(),
    description: draft.description.trim(),
    trialDays: Number(draft.trialDays),
    prices,
    entitlements: {
      ...draft.toggles,
      ...Object.fromEntries(numberKeys.map((key) => [key, numberFor(draft, key, ceilings)])),
    },
  }
}
