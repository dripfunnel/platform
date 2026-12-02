---
'@dripfunnel/storefront-core': minor
---

The baseline checkout names the provider on Razorpay and Cashfree, "Razorpay - UPI, cards and netbanking", so a store with both shows two options that can be told apart (#1850). Two new messages, `checkout.method.razorpay` and `checkout.method.cashfree`; nothing is removed and no signature changes. Minor, not major: only the fallback checkout core draws changes, and a store's own theme checkout keeps its label until its content gains `shop.checkout.methods.razorpay` and `.cashfree`.
