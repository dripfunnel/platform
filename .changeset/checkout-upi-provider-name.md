---
'@dripfunnel/storefront-core': patch
---

The baseline checkout names the provider on Razorpay and Cashfree, "Razorpay - UPI, cards and netbanking", so a store with both shows two options that can be told apart (#1850). New messages `checkout.method.razorpay` and `checkout.method.cashfree`; no export or type changes. A theme's own checkout needs `shop.checkout.methods.razorpay` and `.cashfree` in its content to do the same.
