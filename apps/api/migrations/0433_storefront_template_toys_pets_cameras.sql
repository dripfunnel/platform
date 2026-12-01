-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 to 0432 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('toys', 'Romp', 'Toys & games', 'Bold primary colours and chunky rounded type. A blue header with a sticker logo, toy-block buttons and play, game and build cards.', '0.14.0'),
  ('pets', 'Wag', 'Pet supplies', 'Warm orange and navy with a friendly bold sans. A logo on a hanging pet tag, arch-framed photos and cards for cats, food and walks.', '0.14.0'),
  ('cameras', 'Shutter', 'Cameras & photography', 'Charcoal and paper with a red record dot and monospace labels. Viewfinder-framed photos and cards for lenses, tripods and film.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('toys_games', 'toys'), ('pet_supplies', 'pets'), ('cameras_photography', 'cameras')) as m (category_key, template_key)
where c.key = m.category_key;
