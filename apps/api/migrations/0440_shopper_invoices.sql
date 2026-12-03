-- The shopper's GST/VAT invoice: issued once when the order is confirmed, numbered in the store's own series for its
-- financial year, kept as an order_document (DATA-MODEL §7.6, invoice_series, "order" buyer_*). Additive: the previous
-- release writes no invoice and never reads the new columns.

-- A business buying: its name and tax id (an Indian GSTIN), given at checkout and printed on the invoice.
alter table "order"
  add column buyer_business_name text check (char_length(buyer_business_name) between 1 and 200),
  add column buyer_tax_id text check (buyer_tax_id ~ '^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');
grant select (buyer_business_name, buyer_tax_id) on "order" to app_request, app_shop;
grant update (buyer_business_name, buyer_tax_id) on "order" to app_shop;

alter table order_document drop constraint order_document_kind_check;
alter table order_document add constraint order_document_kind_check check (kind in ('label', 'invoice'));
alter table order_document
  add column number text check (char_length(number) between 1 and 16),
  add constraint order_document_invoice check (kind <> 'invoice' or (number is not null and seller_id is null));
create unique index order_document_invoice_key on order_document (order_id) where kind = 'invoice';
create unique index order_document_invoice_number_key on order_document (store_id, number) where kind = 'invoice';

-- A shopper sees its own order's invoice (the order's own policy decides whose), never a label or the file's key.
grant select (id, order_id, store_id, kind, number, issued_at) on order_document to app_shop;
create policy order_document_shop on order_document for select to app_shop
  using (app_setting_text('app.scope') = 'shop' and store_id = app_setting_uuid('app.store_id') and kind = 'invoice'
    and exists (select 1 from "order" o where o.id = order_document.order_id));
create policy shop_scope on order_document as restrictive for all to app_shop
  using (app_setting_text('app.scope') = 'shop') with check (false);

-- The last invoice number a store issued in a financial year ('2026-27' in India, '2026' elsewhere); consecutive, no gaps.
create table invoice_series (
  store_id uuid not null references store (id),
  period text not null check (period ~ '^\d{4}(-\d{2})?$'),
  last_number integer not null check (last_number > 0),
  primary key (store_id, period)
);
grant select, insert, update on invoice_series to app_system;
alter table invoice_series enable row level security;
alter table invoice_series force row level security;
create policy invoice_series_system on invoice_series for all to app_system using (true) with check (true);
create policy request_scope on invoice_series as restrictive for all to app_request, app_supplier, app_shop using (false) with check (false);
create policy partner_scope on invoice_series as restrictive for all to app_partner using (false) with check (false);
create policy platform_scope on invoice_series as restrictive for all to app_platform using (false) with check (false);
create policy system_scope on invoice_series as restrictive for all to app_system
  using (app_setting_text('app.scope') = 'system') with check (app_setting_text('app.scope') = 'system');
