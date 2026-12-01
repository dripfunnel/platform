-- The plan a self-signup store starts its trial on (#1837; SAAS.md §4.1). Additive: the previous release reads nothing new.
-- Null leaves signup on the cheapest Live plan; the key keeps it to the partner's own plans.
alter table partner add column default_plan_id uuid;
alter table partner add constraint partner_default_plan_fkey foreign key (default_plan_id, id) references plan (id, partner_id);
grant update (default_plan_id) on partner to app_partner;
