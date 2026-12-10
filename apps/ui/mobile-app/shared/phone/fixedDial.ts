import { dialOf, flagOf, joinPhone, splitPhone } from './phone'

/**
 * A phone field that starts on one country: the code it shows in front of the number, and the number after it.
 * A number typed with another `+` code is shown whole, without the code (`code` is null).
 */
export const fixedDial = (value: string, country: string | null | undefined) => {
  const dial = country ? dialOf(country) : null
  const split = country && dial ? splitPhone(value, country) : null
  const own = split !== null && split.country === country
  return {
    code: own && country ? `${flagOf(country)} +${dial}` : null,
    shown: own && split ? split.national : value,
    toValue: (typed: string) => {
      if (!country || !dial) return typed
      const joined = joinPhone(country, typed)
      // A lone trunk 0 is nothing typed yet, not the bare code.
      return joined === `+${dial}` ? '' : joined
    },
  }
}
