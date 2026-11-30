---
'@dripfunnel/storefront-core': minor
---

A product page knows the listing the shopper opened it from (#1764). `useProduct()` returns `listing`: `{ href, name }` for a product opened from a collection or from All products (`name` is null there: the theme words it), and `null` from anywhere else, on a reload and when the page is opened directly. Nothing about the product's address changes. The starting themes put it between Home and the product in the breadcrumb, All products from `shop.collection.all`; a theme that doesn't read `listing` keeps "Home / product" as before.
