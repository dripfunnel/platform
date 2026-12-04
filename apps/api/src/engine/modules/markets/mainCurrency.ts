import { roundPrice, type PriceRounding } from '#core/money'
import type { ConvertedPrices, HeldPrices } from '#db/scoped/mainCurrency'
import { moneyIn } from './pricing'

// Changing the main currency before the first order (#1825; CATALOG "Currencies"): every amount held in the old currency
// is converted at the reference rate and rounded; an amount already typed in the new one stays (O10).

/** The new currency's own "Round prices" when it was an added converted currency, else to the nearest whole unit. */
export const roundingFor = (to: string, currencies: readonly { currency: string; mode: string; rounding: PriceRounding; status: string }[]): PriceRounding =>
  currencies.find((c) => c.currency === to && c.status === 'active' && c.mode === 'convert')?.rounding ?? 'nearest'

/** Null when either currency has no reference rate. A positive amount stays positive, as an offer's and a threshold's must. */
export const converterFor = (from: string, to: string, perEuro: ReadonlyMap<string, string>, rounding: PriceRounding): ((amount: bigint) => bigint) | null => {
  if (!moneyIn({ amount: 1n, currency: from }, to, perEuro)) return null
  return (amount) => {
    const moved = moneyIn({ amount, currency: from }, to, perEuro)
    const rounded = moved ? roundPrice(moved, rounding).amount : 0n
    return amount > 0n && rounded === 0n ? 1n : rounded
  }
}

const isAmounts = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((v) => typeof v === 'string')

/** An offer's stored arguments with every per-currency amount (`amounts`, `cap`, a tier's `minimum`) moved to `to`. */
export const convertOfferArgs = (args: unknown, from: string, to: string, convert: (amount: bigint) => bigint): unknown => {
  if (Array.isArray(args)) return args.map((a) => convertOfferArgs(a, from, to, convert))
  if (typeof args !== 'object' || args === null) return args
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => {
      if ((key === 'amounts' || key === 'cap' || key === 'minimum') && isAmounts(value) && from in value && !(to in value)) {
        const { [from]: held, ...rest } = value
        return [key, { ...rest, [to]: convert(BigInt(held ?? '0')).toString() }]
      }
      return [key, convertOfferArgs(value, from, to, convert)]
    }),
  )
}

const moved = (amount: string | null, convert: (amount: bigint) => bigint) => (amount === null ? null : convert(BigInt(amount)).toString())

export const convertHeldPrices = (held: HeldPrices, from: string, to: string, convert: (amount: bigint) => bigint): ConvertedPrices => ({
  versionPrices: held.versionPrices.filter((p) => !p.typed).map((p) => ({ version_id: p.version_id, amount: convert(BigInt(p.amount)).toString(), compare_at_amount: moved(p.compare_at_amount, convert) })),
  costs: held.costs.map((c) => ({ id: c.id, amount: convert(BigInt(c.amount)).toString() })),
  extras: held.extras.filter((e) => !e.typed).map((e) => ({ id: e.id, amount: convert(BigInt(e.amount)).toString() })),
  shipping: held.shipping && { flat_amount: moved(held.shipping.flat_amount, convert), free_threshold_amount: moved(held.shipping.free_threshold_amount, convert) },
  markets: held.markets.map((m) => ({ id: m.id, delivery_amount: moved(m.delivery_amount, convert), duties_threshold_amount: moved(m.duties_threshold_amount, convert) })),
  warehouses: held.warehouses.map((w) => ({ id: w.id, amount: convert(BigInt(w.amount)).toString() })),
  reminder: held.reminder && { min_amount: convert(BigInt(held.reminder.min_amount)).toString() },
  offerRows: held.offerRows.flatMap((r) => {
    const args = convertOfferArgs(r.args, from, to, convert)
    return JSON.stringify(args) === JSON.stringify(r.args) ? [] : [{ ...r, args }]
  }),
})
