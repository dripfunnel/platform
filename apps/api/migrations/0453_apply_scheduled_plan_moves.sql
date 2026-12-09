-- #1939: the billing cron applies a partner's scheduled plan move at its date for a store no subscription pays for
-- (SAAS §6.3). A move that failed goes behind the rest, as a trial's end does (0170).
alter table store_subscription add column move_failed_at timestamptz;
create index store_subscription_move_idx on store_subscription (move_failed_at nulls first, change_at, store_id)
  where next_plan_id is not null and razorpay_subscription_id is null and stripe_subscription_id is null;

-- A partner's Next billing date is refused, and a bulk move skips the store, when a subscription pays for it (SAAS §7.4).
grant select (razorpay_subscription_id, stripe_subscription_id) on store_subscription to app_partner;
