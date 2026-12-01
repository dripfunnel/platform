-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 added the first six. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('footwear', 'Stride', 'Footwear', 'Bold and sporty: condensed capitals, a clean white header under a find-your-pair bar, a studio shoe hero and square product shots.', '0.14.0'),
  ('bags', 'Carry', 'Bags & luggage', 'Calm sand and deep teal with soft rounded shapes. A split travel hero, big collection cards and a trip-by-trip guide.', '0.14.0'),
  ('watches', 'Dial', 'Watches', 'Quiet luxury: a midnight hero, ivory pages, a fine serif and champagne details, with centred collections and a craft story.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('footwear', 'footwear'), ('bags_luggage', 'bags'), ('watches', 'watches')) as m (category_key, template_key)
where c.key = m.category_key;
