-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 to 0431 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('garden', 'Grove', 'Garden & outdoor', 'Linen and forest green with a sturdy serif. A greenhouse hero, seasonal growing tips and earthy tiles for plants, pots and tools.', '0.14.0'),
  ('beverages', 'Brew', 'Beverages', 'Espresso and crema with a bold display serif. A slanted cream label logo, a latte-art hero and a menu board of drinks.', '0.14.0'),
  ('kids', 'Pebble', 'Baby & kids', 'Soft pastels and rounded type. Colourful pill menus, a scalloped header edge and playful cards for play, learning and little wardrobes.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('garden_outdoor', 'garden'), ('beverages', 'beverages'), ('baby_kids', 'kids')) as m (category_key, template_key)
where c.key = m.category_key;
