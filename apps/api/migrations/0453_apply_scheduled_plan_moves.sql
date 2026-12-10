-- #1939: the billing cron applies a partner's scheduled plan move at its date for a store no subscription pays for
-- (SAAS §6.3). A move that failed goes behind the rest, as a trial's end does (0170).
alter table store_subscription add column move_failed_at timestamptz;
-- A partner's new schedule forgets an earlier move's failure.
grant update (move_failed_at) on store_subscription to app_partner;

-- Whether a Razorpay or Stripe subscription charges for the plan: the partner reads this, never the provider ids (§7.4).
alter table store_subscription add column paid_by_subscription boolean not null
  generated always as (razorpay_subscription_id is not null or stripe_subscription_id is not null) stored;
grant select (paid_by_subscription) on store_subscription to app_partner;

create index store_subscription_move_idx on store_subscription (move_failed_at nulls first, change_at, store_id)
  where next_plan_id is not null and not paid_by_subscription;
