import { useEffect, useState } from 'react'
import { loadStoreCountry } from '../../api/stock'

/** The acting store's country, for the dial code a new phone number starts in; undefined until known or without one. */
export const useStoreCountry = (): string | undefined => {
  const [country, setCountry] = useState<string | undefined>(undefined)
  useEffect(() => {
    let current = true
    Promise.resolve()
      .then(() => loadStoreCountry())
      .then(
        (found) => current && setCountry(found ?? undefined),
        () => undefined,
      )
    return () => {
      current = false
    }
  }, [])
  return country
}
