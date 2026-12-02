-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 to 0434 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('crafts', 'Palette', 'Arts & crafts', 'Gallery white with paint-box colours and a display serif. A swatch-striped header, taped-up cards and photos stacked on colour swatches.', '0.14.0'),
  ('gifts', 'Ribbon', 'Gifts & occasions', 'Festive plum, blush and gold with an elegant serif. A logo on a gold gift tag, photos tied with a gold ribbon and cards for hampers, parties and festivals.', '0.14.0'),
  ('hobbies', 'Curio', 'Collectibles & hobbies', 'A collector’s cabinet in deep teal, parchment and brass. A name on a brass label plate, framed photos with museum labels and cards to collect, build and explore.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('arts_crafts_diy', 'crafts'), ('gifts_occasions', 'gifts'), ('collectibles_hobbies', 'hobbies')) as m (category_key, template_key)
where c.key = m.category_key;
