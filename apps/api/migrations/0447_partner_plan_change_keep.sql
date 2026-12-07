-- A partner's plan change keeps the catalogue within the new plan as the merchant's does (SAAS §6.2, #1840), in the
-- partner's own transaction. Mirrors keepWithinPlan and keepRanking in src/db/scoped/storeBilling.ts: change both.
create function partner_keep_within_plan(p_store uuid, p_at timestamptz) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  sub store_subscription;
  lim integer;
  done integer;
begin
  if app_setting_text('app.scope') <> 'partner' then
    raise exception 'partner_keep_within_plan: partner scope only' using errcode = 'insufficient_privilege';
  end if;
  select * into sub from store_subscription where store_id = p_store and partner_id = app_setting_uuid('app.partner_id') for update;
  if sub.store_id is null then
    raise exception 'partner_keep_within_plan: no such store' using errcode = 'no_data_found';
  end if;
  select coalesce(
    (select o.amount from store_limit_override o
     where o.store_id = p_store and o.key = 'products' and o.removed_at is null
       and (o.duration = 'always' or o.month = date_trunc('month', p_at)::date)
     order by o.created_at desc limit 1),
    (select e.amount from plan_entitlement e where e.plan_id = sub.plan_id and e.version = sub.plan_version and e.key = 'products')
  ) into lim;
  if lim is null then
    return;
  end if;
  with live as (select p.id, p.updated_at from product p where p.store_id = p_store and p.deleted_at is null and not p.is_sample),
  waiting as (
    select distinct l.product_id from order_line l join "order" o on o.id = l.order_id
    where o.store_id = p_store and o.state = 'placed' and o.fulfilment_state <> 'fulfilled' and l.fulfilled_quantity < l.quantity
  ),
  sold as (select l.product_id, sum(l.quantity) as n from order_line l join "order" o on o.id = l.order_id where o.store_id = p_store and o.state = 'placed' group by l.product_id),
  ranked as (
    select live.id, w.product_id is not null as waiting,
      row_number() over (order by w.product_id is not null desc, live.id = any(coalesce(sub.keep_products, '{}')) desc, coalesce(sold.n, 0) desc, live.updated_at desc, live.id) as rank
    from live left join waiting w on w.product_id = live.id left join sold on sold.product_id = live.id
  ),
  r as (select id, (waiting or rank <= lim) as kept from ranked),
  paused as (
    update product p set hidden_by = 'plan', updated_at = p_at, revision = p.revision + 1 from r
    where p.id = r.id and p.store_id = p_store and not r.kept and p.hidden_by is null returning p.id
  ),
  back as (
    update product p set hidden_by = null, updated_at = p_at, revision = p.revision + 1 from r
    where p.id = r.id and p.store_id = p_store and r.kept and p.hidden_by = 'plan' returning p.id
  )
  select (select count(*) from paused) + (select count(*) from back) into done;
  update store_subscription set keep_products = null where store_id = p_store;
end
$$;

grant select (id, store_id, deleted_at, is_sample, updated_at, hidden_by, revision) on product to app_definer;
grant update (hidden_by, updated_at, revision) on product to app_definer;
grant select (id, store_id, state, fulfilment_state) on "order" to app_definer;
grant select (order_id, product_id, quantity, fulfilled_quantity) on order_line to app_definer;
grant select on store_limit_override, plan_entitlement to app_definer;
alter function partner_keep_within_plan(uuid, timestamptz) owner to app_definer;
revoke all on function partner_keep_within_plan(uuid, timestamptz) from public;
grant execute on function partner_keep_within_plan(uuid, timestamptz) to app_partner;
