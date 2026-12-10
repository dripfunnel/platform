-- #1942: the store's latest plan change made by its partner, told to its Owners by email and a portal banner until one
-- dismisses it (SAAS §6.2). One row per store: a newer change replaces it. Written and read in system scope only.

create table store_plan_notice (
  store_id uuid primary key references store (id),
  partner_id uuid not null references partner (id),
  plan_id uuid not null references plan (id),
  changed_at timestamptz(3) not null,
  -- Plan keys (plan_key) the new plan turns on or raises, and those it turns off or lowers, against the old one.
  included text[] not null check (cardinality(included) <= 200),
  lowered text[] not null check (cardinality(lowered) <= 200),
  -- What is paused for the plan once its keep step has run.
  paused_products integer not null check (paused_products >= 0),
  paused_staff integer not null check (paused_staff >= 0),
  paused_suppliers integer not null check (paused_suppliers >= 0),
  paused_riders integer not null check (paused_riders >= 0),
  dismissed_at timestamptz(3),
  dismissed_by uuid references "user" (id),
  check ((dismissed_at is null) = (dismissed_by is null))
);

grant select, insert, update on store_plan_notice to app_system;

alter table store_plan_notice enable row level security;
alter table store_plan_notice force row level security;
-- Every role pinned to its scope, as on each tenant table; only app_system holds a grant.
create policy request_scope on store_plan_notice as restrictive for all to app_request
  using (app_setting_text('app.scope') in ('store', 'shop')) with check (app_setting_text('app.scope') in ('store', 'shop'));
create policy partner_scope on store_plan_notice as restrictive for all to app_partner
  using (app_setting_text('app.scope') = 'partner') with check (app_setting_text('app.scope') = 'partner');
create policy platform_scope on store_plan_notice as restrictive for all to app_platform
  using (app_setting_text('app.scope') = 'platform') with check (app_setting_text('app.scope') = 'platform');
create policy system_scope on store_plan_notice as restrictive for all to app_system
  using (app_setting_text('app.scope') = 'system') with check (app_setting_text('app.scope') = 'system');
create policy store_plan_notice_system on store_plan_notice for all to app_system using (true) with check (true);
