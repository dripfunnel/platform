---
'@dripfunnel/storefront-core': patch
---

Test only, no change to any export or behaviour: the listing-origin test waits for `useCollection` to save the listing before reading it, so a busy test runner no longer fails it (#1816).
