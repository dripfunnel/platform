-- #1993: the product is now Shopevy: the house partner's name, product name and colours (shopevy.com's ink and purple, which
-- pass SAAS §3.3's contrast), and labels written as 'DripFunnel'. Only values still at the old ones change.
update partner set name = 'Shopevy' where is_house and lower(name) = 'dripfunnel';
update partner set product_name = 'Shopevy' where is_house and lower(product_name) = 'dripfunnel';
update partner set primary_color = '#121226', accent_color = '#8B75FF'
  where is_house and array[upper(primary_color), upper(accent_color)] <@ array['#EC844F', '#0A2A4A'];

update partner_branding b set product_name = 'Shopevy'
  from partner p where p.id = b.partner_id and p.is_house and lower(b.product_name) = 'dripfunnel';
update partner_branding b set primary_color = '#121226', accent_color = '#8B75FF'
  from partner p where p.id = b.partner_id and p.is_house and array[upper(b.primary_color), upper(b.accent_color)] <@ array['#EC844F', '#0A2A4A'];

update partner set submitted_by_label = 'Shopevy' where lower(submitted_by_label) = 'dripfunnel';
update partner_setup_item set done_by_label = 'Shopevy' where lower(done_by_label) = 'dripfunnel';
update partner_invitation set invited_by_label = 'Shopevy' where lower(invited_by_label) = 'dripfunnel';
update invitation set invited_by_label = 'Shopevy' where lower(invited_by_label) = 'dripfunnel';
update store set closed_by_label = 'Shopevy' where lower(closed_by_label) = 'dripfunnel';
update store set suspended_by_label = 'Shopevy' where lower(suspended_by_label) = 'dripfunnel';

-- Every live site that shows "Powered by" now reads "Powered by Shopevy": it waits for the automatic publish, as a
-- settings change does (markStorefrontWaiting), which rebuilds its live version without using the allowance.
update storefront f set
  changes_since = coalesce(f.changes_since, now()),
  changed_kinds = case when 'settings' = any(f.changed_kinds) then f.changed_kinds else array_append(f.changed_kinds, 'settings') end,
  change_seq = f.change_seq + 1
from store s join partner p on p.id = s.partner_id
where s.id = f.store_id and f.live_build_id is not null and s.status not in ('closed', 'suspended') and p.powered_by <> 'off'
  and not exists (
    select 1 from store_subscription sub join plan_entitlement e on e.plan_id = sub.plan_id and e.version = sub.plan_version
    where sub.store_id = s.id and e.key = 'powered_by_removal' and e.enabled);
