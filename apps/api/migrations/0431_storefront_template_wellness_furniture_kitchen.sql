-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409, 0429 and 0430 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('wellness', 'Vital', 'Health & wellness', 'Calm sage and clay with soft rounded shapes. A floating pill header, a mindful hero and gentle daily-ritual cards.', '0.14.0'),
  ('furniture', 'Oak', 'Furniture', 'Warm oak and walnut with a classic serif. A walnut utility bar, a room-sized hero, a lookbook of spaces and big product photos.', '0.14.0'),
  ('kitchen', 'Hearth', 'Kitchen & dining', 'Warm and welcoming: tomato red, cream and a rich serif. A steaming hero, things for cooking and the table, and recipe-card tiles.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('health_wellness', 'wellness'), ('furniture', 'furniture'), ('kitchen_dining', 'kitchen')) as m (category_key, template_key)
where c.key = m.category_key;
