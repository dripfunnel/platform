---
'@dripfunnel/storefront-core': minor
---

Shoppers' GST/VAT invoices. `useOrder()`'s order gains `invoice` (`{ number, url }`, null until it is issued moments after the order is confirmed): a signed link to the PDF that works for an hour, which a theme shows as a download. Checkout gains an optional business GSTIN for India stores: `useCheckout()` adds `businessAllowed`, `saveContact` takes `business` (`{ name, taxId }`, null to remove it, left out to keep it) and answers `businessName` and `taxId` problems, the cart carries `business`, and `gstinOf` checks a GSTIN's format. `BaselineCheckout` shows the GSTIN fields. Existing themes keep working unchanged; the starting themes add the invoice button and the GSTIN fields.
