-- #1843: an on/off feature a smaller plan removes is paused, never deleted, and an upgrade brings it back (SAAS §6.2).
-- Nothing here is destructive: columns, an index and nothing the previous release reads.

-- A store's own domain serves 30 more days once its plan drops `custom_domain`, then the daily cron pauses it (SAAS §8).
alter table custom_domain
  add column plan_ends_at timestamptz,
  add column paused_by text check (paused_by = 'plan');
create index custom_domain_plan_ends_idx on custom_domain (plan_ends_at) where plan_ends_at is not null and paused_by is null;

-- The enforced switches the store's plan had on at its last keep step: one that changes is logged, and one the live
-- site shows waits for the next publish (SAAS §6.2). Null until the first keep step after this release.
alter table store_subscription add column switches_on text[] check (cardinality(switches_on) <= 100);
