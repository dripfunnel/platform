-- #1842: a smaller plan pauses the live offers, currencies and languages over its limits, never deletes them, and the
-- Owner chooses what stays (SAAS §6.2). The pause is its own marker, apart from the merchant's Off and Remove.

alter table promotion add column paused_by text check (paused_by = 'plan');
alter table store_currency add column paused_by text check (paused_by = 'plan');
alter table store_language add column paused_by text check (paused_by = 'plan');
-- The Shop API offers shoppers only those not paused (0064's column grants).
grant select (paused_by) on store_language, store_currency to app_shop;
-- The Owner's Off, or turning a paused offer on, lifts the plan's pause, so On checks the limit afresh (#1842).
grant update (paused_by) on promotion to app_request;

-- The Owner's picks for a smaller plan, held until it takes effect, as keep_staff (0448): offer ids, currency codes,
-- language tags.
alter table store_subscription
  add column keep_offers uuid[] check (cardinality(keep_offers) <= 10000),
  add column keep_currencies text[] check (cardinality(keep_currencies) <= 200),
  add column keep_languages text[] check (cardinality(keep_languages) <= 200);
grant select (keep_offers, keep_currencies, keep_languages) on store_subscription to app_request;
