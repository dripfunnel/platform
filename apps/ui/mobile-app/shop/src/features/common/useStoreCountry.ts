import { useEffect, useState } from 'react'
import type { ApiClient } from '@dripfunnel/mobile-shared/graphql'
import { fetchStoreCountry } from '../../api/store'

/** The store's country, for the code a phone number starts with; null until known or without one. */
export function useStoreCountry(client: ApiClient): string | null {
  const [country, setCountry] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    fetchStoreCountry(client).then((found) => live && setCountry(found), () => undefined)
    return () => {
      live = false
    }
  }, [client])
  return country
}
