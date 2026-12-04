import { describe, expect, it } from 'vitest'
import { converterFor, convertOfferArgs, roundingFor } from './mainCurrency'

const perEuro = new Map([['USD', '1.08'], ['INR', '90']])

describe('changing the main currency (#1825)', () => {
  it('rounds as the new currency is rounded when it converted, else to the nearest whole unit', () => {
    expect(roundingFor('INR', [{ currency: 'INR', mode: 'convert', rounding: 'ends-99', status: 'active' }])).toBe('ends-99')
    expect(roundingFor('INR', [{ currency: 'INR', mode: 'manual', rounding: 'none', status: 'active' }])).toBe('nearest')
    expect(roundingFor('INR', [])).toBe('nearest')
  })

  it('converts at the reference rates, keeps a positive amount positive, and needs a rate for both', () => {
    const convert = converterFor('USD', 'INR', perEuro, 'nearest')
    expect(convert?.(1000n)).toBe(83300n)
    expect(convert?.(0n)).toBe(0n)
    expect(converterFor('INR', 'USD', perEuro, 'nearest')?.(10n)).toBe(1n)
    expect(converterFor('USD', 'JPY', perEuro, 'nearest')).toBeNull()
  })

  it('moves every per-currency amount of an offer, a tier’s minimum and a cap included, and leaves one typed in the new currency', () => {
    const convert = (amount: bigint) => amount * 100n
    expect(convertOfferArgs({ kind: 'fixed', tiers: [{ minimum: { USD: '10' }, amounts: { USD: '2' } }] }, 'USD', 'INR', convert)).toEqual({ kind: 'fixed', tiers: [{ minimum: { INR: '1000' }, amounts: { INR: '200' } }] })
    expect(convertOfferArgs({ percent: 10, cap: { USD: '5', EUR: '4' } }, 'USD', 'INR', convert)).toEqual({ percent: 10, cap: { EUR: '4', INR: '500' } })
    expect(convertOfferArgs({ amounts: { USD: '5', INR: '450' } }, 'USD', 'INR', convert)).toEqual({ amounts: { USD: '5', INR: '450' } })
    expect(convertOfferArgs({ minimum: 3, productIds: ['p'] }, 'USD', 'INR', convert)).toEqual({ minimum: 3, productIds: ['p'] })
  })
})
