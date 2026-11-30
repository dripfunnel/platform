---
'@dripfunnel/storefront-core': minor
---

A saved address can carry a label: `SavedAddress.label` is `{ kind: 'home' | 'work' | 'other', name }` or null, and `useAccount().saveAddress` takes an optional `label` (a name only with `other`, up to `addressLabelMax`, 24 characters; otherwise `label: 'invalid'` among the problems, before anything is asked). Left out, an edit keeps the label the address has, so `makeDefault` and checkout's "Save this address to my account" leave labels alone. Needs the Shop API's `ShopSavedAddress.label` (#1801). Themes need no change until they show it.
