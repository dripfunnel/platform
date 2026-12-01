-- Three more category templates (storefront ARCHITECTURE §2.3), each its category's starting theme (DATA-MODEL §7.2), as
-- 0409 and 0429 to 0435 added the others. Adds rows; nothing destructive. Re-runnable.
insert into storefront_template (key, name, tag, description, core_min_version) values
  ('tools', 'Anvil', 'Tools & hardware', 'Steel grey and safety orange with heavy capitals. A header over a hazard-stripe edge, a pegboard hero and tool-tag cards to fix, drill and measure.', '0.14.0'),
  ('office', 'Ledger', 'Business & industrial', 'Crisp indigo and paper with a clean grotesk. Folder-tab menus, a graph-paper hero with a clipboard photo and filed cards for the desk, storage and safety.', '0.14.0'),
  ('spiritual', 'Lotus', 'Religious & spiritual', 'Warm maroon, saffron and cream with a graceful serif. A festive zigzag edge under the header, temple-arch photos and cards for meditation, pooja and sound.', '0.14.0')
on conflict (key) do update set name = excluded.name, tag = excluded.tag, description = excluded.description;

update store_category c set template_key = m.template_key
from (values ('tools_hardware', 'tools'), ('business_industrial', 'office'), ('religious_spiritual', 'spiritual')) as m (category_key, template_key)
where c.key = m.category_key;
