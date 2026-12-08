---
'@dripfunnel/storefront-core': minor
---

A market's own path (`/uk`) opens the shop in that market (#1953). `marketPathAt` finds the path a live page was opened under and `setMarketPath` sets it: `storedShopState` then names the market to the Shop API, and `Link`, the sealed breadcrumbs, the search box, `navigate()` and the payment return address keep the path, while `useLocation()` reads the page's path without it. Off a market's path nothing changes.
