import { sellingCountryCodes, sellingCurrencies } from '@dripfunnel/shared/format'
import { locale } from '../../messages'

export { currencyOfCountry } from '@dripfunnel/shared/format'

const names = new Intl.DisplayNames([locale], { type: 'currency' })

export const currencyName = (code: string) => `${code} · ${names.of(code) ?? code}`

/** The countries DripFunnel sells in; the Create partner country list reads them from here. */
export const countryCodes: readonly string[] = sellingCountryCodes

// A contract may name any of the selling currencies (`sellingCurrencies` in the API's core/countries.ts).
export const partnerCurrencies: readonly string[] = sellingCurrencies
