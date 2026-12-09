import { z } from 'zod'
import { query } from './client'

/** The acting store's country (ISO 3166), or null while it has none. */
export const loadStoreCountry = async (): Promise<string | null> =>
  (await query('{ storeInfo { country } }', z.object({ storeInfo: z.object({ country: z.string().nullable() }).nullable() }))).storeInfo?.country ?? null
