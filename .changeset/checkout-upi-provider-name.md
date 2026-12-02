---
'@dripfunnel/storefront-core': patch
---

The baseline checkout names the provider on Razorpay and Cashfree, "Razorpay - UPI, cards and netbanking", so a store with both shows two options that can be told apart (#1850). No export or type changes; a theme's own `PaymentMethod` needs the same one-line change to do it.
