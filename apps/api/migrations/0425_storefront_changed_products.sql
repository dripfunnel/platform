-- #1761: the Storefront banner counts each changed product once (SAAS §9.1; DATA-MODEL §7.8 `storefront`). The ids of the
-- products changed since the last publish are kept, and `changed_count` is how many different ones; the column the previous
-- release reads stays, so this migration is safe under it.
alter table storefront add column changed_product_ids uuid[] not null default '{}';

-- A store already waiting: the products saved since its changes began (a hard-deleted one can't be recovered).
update storefront f set
  changed_product_ids = array(select p.id from product p where p.store_id = f.store_id and p.updated_at >= f.changes_since),
  changed_count = (select count(*) from product p where p.store_id = f.store_id and p.updated_at >= f.changes_since)
where f.changes_since is not null and f.changed_count > 0;

grant select (changed_product_ids), update (changed_product_ids) on storefront to app_definer;

create or replace function storefront_changed() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  kind text := case
    when tg_table_name in ('collection', 'collection_product', 'filter', 'filter_value') then 'collections'
    when tg_table_name in ('menu', 'menu_item') then 'menus'
    when tg_table_name in ('storefront_content', 'storefront_content_translation') then 'content'
    when tg_table_name in ('translation', 'store_language', 'store_currency', 'market', 'market_excluded_product', 'store_feature') then 'settings'
    else 'products'
  end;
begin
  update storefront f set
    changes_since = coalesce(f.changes_since, now()),
    changed_kinds = case when kind = any(f.changed_kinds) then f.changed_kinds else array_append(f.changed_kinds, kind) end,
    change_seq = f.change_seq + 1
  where f.store_id in (select distinct store_id from touched_rows);
  if tg_table_name = 'product' then
    update storefront f set changed_product_ids = m.ids, changed_count = cardinality(m.ids)
    from (
      select f2.store_id, array(select distinct u from unnest(f2.changed_product_ids || t.ids) u) as ids
      from storefront f2
      join (select store_id, array_agg(id) as ids from touched_rows group by store_id) t on t.store_id = f2.store_id
    ) m
    where f.store_id = m.store_id;
  end if;
  return null;
end
$$;
