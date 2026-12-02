-- The provider's own id for a captured payment (Razorpay `pay_…`, Cashfree's payment id), shown on the order (#1858; DATA-MODEL §7.6).
-- Additive: the previous release reads and writes nothing new, and payments captured before it keep null.
alter table payment add column provider_payment_id text check (char_length(provider_payment_id) <= 255);
-- A shopper reads it on their own order's payment through the policy payment_shop already applies.
grant select (provider_payment_id) on payment to app_shop;
