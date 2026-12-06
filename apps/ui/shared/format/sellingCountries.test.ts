import { describe, expect, it } from 'vitest'
import { sellingCountries } from './sellingCountries'

// The table itself is pinned to the API's in admin's partnerCurrencies.test.ts.
describe('sellingCountries', () => {
  it('names and sorts them in the locale', () => {
    const list = sellingCountries('en')
    expect(list.find((c) => c.code === 'DE')?.name).toBe('Germany')
    expect(list.map((c) => c.name)).toEqual([...list.map((c) => c.name)].sort((a, b) => a.localeCompare(b, 'en')))
  })
})
