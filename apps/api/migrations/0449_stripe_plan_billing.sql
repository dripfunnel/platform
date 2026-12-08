-- #1943: a merchant pays its partner for its plan through Stripe Billing on the partner's own account (SAAS §7.5;
-- DATA-MODEL §7.9). Additive: the previous release reads none of the new values.

-- The partner's Stripe keys are one more provider of partner_credential, one row per mode, sealed as Razorpay's are.
alter table partner_credential drop constraint partner_credential_kind_provider;
alter table partner_credential add constraint partner_credential_kind_provider check (
  (kind, provider) in (('ai', 'anthropic'), ('ai', 'openai'), ('sms', 'msg91'), ('sms', 'twilio'), ('sms', 'sns'), ('sms', 'notify'), ('whatsapp', 'meta'), ('maps', 'google'), ('billing', 'razorpay'), ('billing', 'stripe'))
);

-- The store's customer and subscription on the partner's Stripe account reuse stripe_customer_id and
-- stripe_subscription_id; stripe_mode says they are the partner's, and in which mode (null: none there).
alter table store_subscription add column stripe_mode text check (stripe_mode in ('live', 'test'));
-- The partner's key change forgets its stores' subscriptions in the same transaction as the keys, never reading them.
grant select (stripe_mode) on store_subscription to app_partner;
grant update (stripe_customer_id, stripe_subscription_id, stripe_mode, payment_method_expires) on store_subscription to app_partner;
