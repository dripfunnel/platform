import { z } from 'zod'
import { typedQuery, type ApiClient } from '@dripfunnel/mobile-shared/graphql'

/** The acting store's country (ISO 3166), or null while it has none. */
export const loadStoreCountry = async (client: ApiClient): Promise<string | null> =>
  (await typedQuery(client)('{ storeInfo { country } }', z.object({ storeInfo: z.object({ country: z.string().nullable() }).nullable() }))).storeInfo?.country ?? null
