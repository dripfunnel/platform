-- #1879: a plan name is unique, ignoring case, among the partner's Live plans only (SAAS.md §6.1).
-- Looser than 0007's rule but for case, so a partner with two Live plans differing only in case stops here.
do $$
begin
  if exists (select 1 from plan where status = 'live' group by partner_id, lower(name) having count(*) > 1) then
    raise exception 'A partner has two Live plans whose names differ only in case; rename one before this migration (#1879).';
  end if;
end $$;

alter table plan drop constraint plan_partner_id_name_key;
create unique index plan_partner_live_name_key on plan (partner_id, lower(name)) where status = 'live';
