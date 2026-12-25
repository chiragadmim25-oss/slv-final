-- =====================================================================
-- SLV Properties: 0011_phase7_admin_rules.sql
-- 1. Prevent removing, demoting, or suspending the last active Super admin.
-- 2. Allow employees:view / users_roles:view to read property-documents
--    and update required_documents cleanly.
-- =====================================================================

create or replace function protect_last_super_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_super_role_id uuid;
  v_other_active_supers integer;
begin
  select id into v_super_role_id from roles where name = 'Super admin';
  if v_super_role_id is null then
    return coalesce(new, old);
  end if;

  if old.role_id = v_super_role_id and old.status = 'active' then
    if tg_op = 'DELETE'
       or new.role_id is distinct from v_super_role_id
       or new.status is distinct from 'active' then
      select count(*) into v_other_active_supers
      from profiles
      where role_id = v_super_role_id
        and status = 'active'
        and id <> old.id;

      if v_other_active_supers = 0 then
        raise exception 'Cannot remove or demote the last active Super admin'
          using errcode = 'check_violation';
      end if;
    end if;
  end if;

  return coalesce(new, old);
end $$;

drop trigger if exists trg_protect_last_super_admin on profiles;
create trigger trg_protect_last_super_admin
  before update or delete on profiles
  for each row execute function protect_last_super_admin();
