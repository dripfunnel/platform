-- Partner self sign-up (SAAS.md §3.2). Partners go Live themselves once the go-live checks pass (SAAS.md §3.2): a partner may now also
-- move Awaiting approval → Live, stamping approved_at the first time. The checks stay the
-- application's (saas/partnerConsole); pausing and its facts stay DripFunnel's.
create or replace function partner_self_update_guard() returns trigger
language plpgsql
as $$
begin
  if current_user = 'app_partner' and (
    (new.state is distinct from old.state and not (
      (old.state = 'draft' and new.state = 'awaiting') or (old.state = 'awaiting' and new.state = 'live')))
    or (new.approved_at is distinct from old.approved_at and not (old.approved_at is null and old.state = 'awaiting' and new.state = 'live'))
    or new.paused_at is distinct from old.paused_at
    or new.pause_reason is distinct from old.pause_reason
  ) then
    raise exception 'partner: a partner may only submit itself and go live' using errcode = 'insufficient_privilege';
  end if;
  return new;
end
$$;

-- A partner's own sign-up invites its Owner as 'self', so the invitation page words it as theirs.
alter table partner_invitation drop constraint partner_invitation_invited_by_kind_check;
alter table partner_invitation add constraint partner_invitation_invited_by_kind_check check (invited_by_kind in ('partner_user', 'staff', 'self'));
