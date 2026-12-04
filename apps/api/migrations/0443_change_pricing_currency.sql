-- #1825: the Owner changes the pricing currency until the first order (CATALOG "Currencies"; DATA-MODEL §7.2). The engine
-- converts every price in the same transaction first; this writes the column, and store_markets_follow_currency() follows.
create function set_store_pricing_currency(currency text) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if app_setting_text('app.scope') <> 'store' or app_setting_text('app.seller_id') <> '' or app_setting_text('app.support') = 'read' then
    raise exception 'set_store_pricing_currency: the merchant side of a store only' using errcode = '42501';
  end if;
  if set_store_pricing_currency.currency is null or set_store_pricing_currency.currency !~ '^[A-Z]{3}$' then
    raise exception 'set_store_pricing_currency: a currency code' using errcode = '23514';
  end if;
  perform 1 from store where id = app_setting_uuid('app.store_id') for update;
  if exists (select 1 from "order" o where o.store_id = app_setting_uuid('app.store_id') and o.state <> 'cart') then
    raise exception 'set_store_pricing_currency: locked after the first order' using errcode = '55000';
  end if;
  update store set pricing_currency = set_store_pricing_currency.currency where id = app_setting_uuid('app.store_id');
end
$$;
grant update (pricing_currency) on store to app_definer;
alter function set_store_pricing_currency(text) owner to app_definer;
revoke execute on function set_store_pricing_currency(text) from public;
grant execute on function set_store_pricing_currency(text) to app_request;
