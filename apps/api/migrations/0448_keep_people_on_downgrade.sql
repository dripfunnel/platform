-- #1841: a smaller plan pauses the staff, suppliers and riders over its limits, never deletes them, and the Owner
-- chooses who stays (SAAS §6.2). The pause is its own marker, apart from the Owner's Suspend (DATA-MODEL §7.1).

alter table membership add column paused_by text check (paused_by = 'plan');
alter table seller add column paused_by text check (paused_by = 'plan');
alter table rider add column paused_by text check (paused_by = 'plan');
-- An Owner's Suspend clears the plan's pause, so Restore checks the limit afresh (#1841).
grant update (paused_by) on rider to app_request;

-- The Owner's picks for a smaller plan, held until it takes effect, as keep_products (0170): membership, seller, rider ids.
alter table store_subscription
  add column keep_staff uuid[] check (cardinality(keep_staff) <= 10000),
  add column keep_suppliers uuid[] check (cardinality(keep_suppliers) <= 10000),
  add column keep_riders uuid[] check (cardinality(keep_riders) <= 10000);
grant select (keep_staff, keep_suppliers, keep_riders) on store_subscription to app_request;

-- A partner's plan change now runs the merchant's keep step in system scope (#1841). 0447's
-- partner_keep_within_plan stays until this code is live, because the Worker before it still calls it (docs/ARCHITECTURE.md §6).
