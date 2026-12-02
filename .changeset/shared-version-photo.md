---
'@dripfunnel/storefront-core': patch
---

`useProduct`'s `photos` puts the chosen version's photo first when several versions share it (pink in two sizes showing one pink photo), as documented; before, a shared photo was nobody's and the main photo stayed (#1820). It reads the Shop API's `ShopPhoto.versionIds`, and falls back to `versionId` for an answer without it. No export or type changes; themes need no change.
