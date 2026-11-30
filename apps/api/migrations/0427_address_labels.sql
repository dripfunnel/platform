-- A shopper's optional label on a saved address (#1801): home, work, or other with an optional name of 24 characters.
-- Nullable, so the previous release's inserts still work and existing addresses stay unlabelled. Only the shopper's side
-- reads and writes it; the merchant side does neither.
alter table customer_address
  add column label_kind text check (label_kind in ('home', 'work', 'other')),
  add column label_name text check (char_length(label_name) between 1 and 24),
  add constraint customer_address_label_name_other check (label_name is null or label_kind = 'other');

grant select (label_kind, label_name), insert (label_kind, label_name), update (label_kind, label_name) on customer_address to app_shop;
