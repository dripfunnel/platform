-- Partner sign-up's number (SAAS.md §3.2): the Owner's phone, and a sign-up held at its code until the code
-- proves the number. Its texts are logged in signup_text under the house partner, whose WhatsApp and SMS send them.
alter table partner_user
  add column phone text,
  add column phone_verified_at timestamptz(3);

-- The sign-up job copies DripFunnel's default plan into the new partner (0013 gave app_system select only).
grant insert on plan_price, plan_entitlement to app_system;

create table partner_signup (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  company text not null,
  name text not null,
  email text not null,
  country text not null,
  phone text not null,
  code_hash text,
  code_expires_at timestamptz(3),
  code_attempts integer not null default 0 check (code_attempts >= 0),
  expires_at timestamptz(3) not null,
  created_at timestamptz(3) not null default now()
);

create index partner_signup_expires_idx on partner_signup (expires_at);

grant select, insert, update, delete on partner_signup to app_system;

alter table partner_signup enable row level security;
alter table partner_signup force row level security;
create policy request_scope on partner_signup as restrictive for all to app_request
  using (app_setting_text('app.scope') in ('store', 'shop')) with check (app_setting_text('app.scope') in ('store', 'shop'));
create policy partner_scope on partner_signup as restrictive for all to app_partner
  using (app_setting_text('app.scope') = 'partner') with check (app_setting_text('app.scope') = 'partner');
create policy platform_scope on partner_signup as restrictive for all to app_platform
  using (app_setting_text('app.scope') = 'platform') with check (app_setting_text('app.scope') = 'platform');
create policy system_scope on partner_signup as restrictive for all to app_system
  using (app_setting_text('app.scope') = 'system') with check (app_setting_text('app.scope') = 'system');
create policy partner_signup_system on partner_signup for all to app_system using (true) with check (true);
