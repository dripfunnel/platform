-- Classic and Market are gone from templates/storefront/themes and "Start from scratch" leaves the gallery (storefront
-- ARCHITECTURE §2.3). Stores keep the key they started from; baseline's theme stays as the upgrade fallback (§7).
update store_category set template_key = null where template_key in ('classic', 'market');
delete from storefront_template where key in ('classic', 'market');
update storefront_template set state = 'retired' where key = 'baseline';
