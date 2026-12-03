---
'@dripfunnel/storefront-core': patch
---

The 3.0.0 codemods upgrade a theme from core 0.13.0 or 0.14.0 so that it passes the validator (#1883). The sign-in link's `shop.account.anotherEmail` and `anotherNumber` are added to that theme's `content/*/shop.json`. A product grid keeps working when its imports list other names, or when it keeps its own Load more button that reads `shop.listing.more`.
