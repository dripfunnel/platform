-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('general', 'Corner', 'General', 'Friendly everyday store: cobalt and sunshine yellow, a big search up top, departments in round tiles and quick-to-scan grids.', '0.14.0'),
  ('accessories', 'Clasp', 'Fashion accessories', 'Editorial blush and black with an italic serif. A portrait-led hero, numbered collections and a styled-with story.', '0.14.0'),
  ('perfumes', 'Essence', 'Perfumes & fragrances', 'Quiet apothecary style: paper tones, typewriter labels and a fine serif. A dark still-life hero, scent notes and an index of collections.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('general', 'general'), ('fashion_accessories', 'accessories'), ('perfumes_fragrances', 'perfumes')) as m (category_key, template_key)
where c.key = m.category_key;
