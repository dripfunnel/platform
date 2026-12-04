-- Customisation (#1827; CATALOG-DESIGN §6 U, DATA-MODEL §7.3): where the shop shows a product's options, and every product's
-- questions turned into one optional list of options. Placed orders keep their own answers (order_line.answers).

alter table product add column customise_display text not null default 'modal' check (customise_display in ('modal', 'product_page', 'hidden'));
grant update (customise_display) on product to app_request, app_supplier;
grant select (customise_display) on product to app_shop;

-- A product's choices in the order they were shown; past the 50 one list holds they go.
delete from product_question_choice c using (
  select c.id, row_number() over (partition by c.product_id order by q.position, c.position) as n
  from product_question_choice c join product_question q on q.id = c.question_id where q.kind = 'choice'
) m where m.id = c.id and m.n > 50;

-- The rest move to the product's first list. A repeated name gains its list's name, then its place if that still repeats
-- (cut to 100), since the editor refuses two options of one name.
update product_question_choice c set question_id = m.target, position = m.n, max_quantity = 1,
  label = case when m.repeat = 1 then left(m.wanted, 100) else left(m.wanted, 100 - length(' (' || m.n || ')')) || ' (' || m.n || ')' end
from (
  select w.*, row_number() over (partition by w.target, lower(left(w.wanted, 100)) order by w.n) as repeat
  from (
    select c.id,
      first_value(q.id) over (partition by c.product_id order by q.position) as target,
      row_number() over (partition by c.product_id order by q.position, c.position) as n,
      case when row_number() over (partition by c.product_id, lower(c.label) order by q.position, c.position) = 1 then c.label
        else c.label || ' (' || q.label || ')' end as wanted
    from product_question_choice c join product_question q on q.id = c.question_id where q.kind = 'choice'
  ) w
) m where m.id = c.id;

delete from product_question q where q.kind <> 'choice' or not exists (select 1 from product_question_choice c where c.question_id = q.id);
delete from product_question_version;
update product_question set position = 1, help = null, required = false, min_picks = 0, max_picks = 50, free_picks = 0, shown_if_choice_id = null;

-- The list's own words aren't shown any more (the shop's "Customisation" is); a removed choice's go with it.
delete from translation t where t.entity = 'question';
delete from translation t where t.entity = 'question_choice' and not exists (select 1 from product_question_choice c where c.id::text = t.entity_id);
