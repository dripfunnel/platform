-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 to 0433 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('sports', 'Pulse', 'Sports & fitness', 'High-energy black and coral with italic condensed capitals. Slanted menu chips, a diagonal-cut hero and cards to train, play and move.', '0.14.0'),
  ('auto', 'Torque', 'Automotive', 'Charcoal and racing yellow with wide black capitals. A chequered strip over the header, yellow-framed photos and cards to wash, drive and hit the road.', '0.14.0'),
  ('books', 'Folio', 'Books & stationery', 'Cream paper, burgundy and a classic serif. A header ruled like a notebook page, a book-cover hero and cards to read, write and draw.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('sports_fitness', 'sports'), ('automotive', 'auto'), ('books_stationery', 'books')) as m (category_key, template_key)
where c.key = m.category_key;
