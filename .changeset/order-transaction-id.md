---
'@dripfunnel/storefront-core': minor
---

`useOrder().order.cardPayment` carries the provider and its transaction id for a captured Razorpay or Cashfree payment (#1858). The baseline order page shows them under "Payment" with a new `shop.order.transactionId` label; a theme's own order page needs the same change to show it. Nothing existing changes, and orders paid before it show nothing.
