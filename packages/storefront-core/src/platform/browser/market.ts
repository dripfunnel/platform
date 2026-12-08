import { reservedPathSegments } from '../../contracts/routes'

// A market's own path (`/uk`, ARCHITECTURE §3.1): the edge serves the build under it (LIVE-SHOP §5 step 4), and the page
// keeps it in every address and sends it as the shopper's market.

let market: string | null = null

/** Set once by core's runtime on a live page served under a market's path; `uk`, never with a slash. */
export const setMarketPath = (prefix: string | null) => {
  market = prefix
}

/** The market's prefix the page was opened under, if any. */
export const marketPath = (): string | null => market

/**
 * The market's prefix of `pathname` (`/uk/products/x/` → `uk`), given the path of the built page the edge served for it:
 * a first segment the page's own path doesn't start with, and that isn't one of core's (`/products/` with a fallback page).
 */
export const marketPathAt = (pathname: string, pagePath: string): string | null => {
  const [, segment] = /^\/([a-z0-9][a-z0-9-]{0,19})(?:\/|$)/.exec(pathname) ?? []
  if (!segment || reservedPathSegments.includes(segment) || pagePath.startsWith(`/${segment}/`)) return null
  return segment
}

/** A path on this store under the market's own path (`/cart/` → `/uk/cart/`); anything else as it is. */
export const inMarket = (href: string, prefix: string | null = market): string => (prefix && href.startsWith('/') && !href.startsWith('//') ? `/${prefix}${href}` : href)

/** `/uk/cart/` → `/cart/` under the UK market's path. */
export const outOfMarket = (pathname: string, prefix: string | null = market): string => {
  if (!prefix) return pathname
  if (pathname === `/${prefix}`) return '/'
  return pathname.startsWith(`/${prefix}/`) ? pathname.slice(prefix.length + 1) : pathname
}
