import { z } from 'zod'
import { pagePathOf } from '../platform/browser/router'

// Which listing a shopper opened a product from, for the product page's breadcrumb (ARCHITECTURE §3.5). The product's
// address stays as it is: the listing is remembered for the visit, and used only when the browser says the product page
// was opened from that listing.

const key = 'df:listing'
const originSchema = z.object({ href: z.string(), name: z.string().nullable() })

/** A listing page: its address, and its name; null for All products, which the theme names in its own words. */
export type ListingOrigin = z.infer<typeof originSchema>

const trail = (path: string): string => (path.endsWith('/') ? path : `${path}/`)

export const rememberListing = (origin: ListingOrigin): void => {
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify(origin))
  } catch {
    // Storage refused: the product page keeps its Home / product trail.
  }
}

/** The listing this page was opened from, none for a reload, a direct visit, another site or any other page. */
export const openedFromListing = (): ListingOrigin | null => {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (entry?.type === 'reload' || !document.referrer) return null
    const from = new URL(document.referrer)
    if (from.origin !== location.origin) return null
    const saved = originSchema.safeParse(JSON.parse(globalThis.sessionStorage?.getItem(key) ?? 'null'))
    return saved.success && trail(pagePathOf(from.pathname)) === trail(saved.data.href) ? saved.data : null
  } catch {
    return null
  }
}
