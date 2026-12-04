-- Where the shop shows a product's questions (#1827, #1903; CATALOG-DESIGN §6 U, DATA-MODEL §7.3). The questions themselves are untouched.

alter table product add column customise_display text not null default 'modal' check (customise_display in ('modal', 'product_page', 'hidden'));
grant update (customise_display) on product to app_request, app_supplier;
grant select (customise_display) on product to app_shop;
