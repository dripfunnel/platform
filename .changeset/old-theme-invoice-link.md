---
'@dripfunnel/storefront-core': patch
---

Every store's order page offers the shopper's GST/VAT invoice. Core 3.4.0 gave `useOrder().order.invoice` (#1864), but only 7 of the 31 starting themes showed it, and no store made before then got it. The new 4.0.0 entry of `coreUpgradeNotes` holds two codemods that every store below 4.0.0 gets at its next upgrade, whatever 3.x it is on. They add the invoice link before Keep shopping in an order view that still has the shipped actions, and `shop.order.invoice` to each language's `shop.json` in English, so the validator finds the key (a store in another language words it in its own); a file that already has them is left alone. The other 24 starting themes now ship the link too. For the 4.0.0 release card: add this release's own notes to that entry rather than writing a second one.
