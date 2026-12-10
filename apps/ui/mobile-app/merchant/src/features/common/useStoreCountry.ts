import { useEffect, useState } from 'react'
import { loadStoreCountry } from '../../api/storeCountry'
import { sessionClient } from '../../session'

/** The acting store's country, for the code a phone number starts with; null until known or without one. */
export function useStoreCountry(): string | null {
  const [country, setCountry] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    Promise.resolve()
      .then(() => loadStoreCountry(sessionClient()))
      .then((found) => live && setCountry(found), () => undefined)
    return () => {
      live = false
    }
  }, [])
  return country
}
