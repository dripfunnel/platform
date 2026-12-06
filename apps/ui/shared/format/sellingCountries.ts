// Each country DripFunnel sells in with its currency, as apps/api/src/core/countries.ts pairs them
// (admin's partnerCurrencies.test.ts pins the two). Moved here when partner sign-up needed it too.
const countryCurrency: Readonly<Record<string, string>> = {
  AE: 'AED', AT: 'EUR', AU: 'AUD', BE: 'EUR', BR: 'BRL', CA: 'CAD', CH: 'CHF', DE: 'EUR', DK: 'DKK', ES: 'EUR',
  FI: 'EUR', FR: 'EUR', GB: 'GBP', IE: 'EUR', IN: 'INR', IT: 'EUR', JP: 'JPY', MX: 'MXN', NL: 'EUR', NO: 'NOK',
  NZ: 'NZD', PL: 'PLN', PT: 'EUR', SA: 'SAR', SE: 'SEK', SG: 'SGD', US: 'USD', ZA: 'ZAR',
}

export const sellingCountryCodes: readonly string[] = Object.keys(countryCurrency)

export const sellingCurrencies: readonly string[] = [...new Set(Object.values(countryCurrency))].sort()

export const currencyOfCountry = (country: string): string | null => (Object.hasOwn(countryCurrency, country) ? (countryCurrency[country] ?? null) : null)

/** The selling countries by their name in `locale`, sorted for a picker. */
export const sellingCountries = (locale: string): { code: string; name: string }[] => {
  const names = new Intl.DisplayNames([locale], { type: 'region' })
  return sellingCountryCodes.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, locale))
}
