-- Phase 10: Configurable round-robin auto-assignment for new leads
insert into app_settings (key, value) values
  ('leads.auto_assign_round_robin', 'false'::jsonb)
on conflict (key) do nothing;

create or replace function auto_assign_lead_round_robin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_enabled boolean := false;
  v_last_id uuid;
  v_next_id uuid;
begin
  if new.assigned_to is not null then
    return new;
  end if;

  select coalesce((value)::boolean, false)
    into v_enabled
    from app_settings
   where key = 'leads.auto_assign_round_robin';

  if not coalesce(v_enabled, false) then
    return new;
  end if;

  select nullif(value #>> '{}', '')::uuid
    into v_last_id
    from app_settings
   where key = 'leads.round_robin_cursor';

  -- Pick next active sales staff member (Sales manager or Field agent) in ID order after cursor
  select p.id
    into v_next_id
    from profiles p
    join roles r on r.id = p.role_id
   where p.status = 'active'
     and r.name in ('Sales manager', 'Field agent')
     and (v_last_id is null or p.id > v_last_id)
   order by p.id asc
   limit 1;

  -- Wrap around to first eligible sales staff member
  if v_next_id is null then
    select p.id
      into v_next_id
      from profiles p
      join roles r on r.id = p.role_id
     where p.status = 'active'
       and r.name in ('Sales manager', 'Field agent')
     order by p.id asc
     limit 1;
  end if;

  if v_next_id is not null then
    new.assigned_to := v_next_id;
    insert into app_settings (key, value, updated_at)
    values ('leads.round_robin_cursor', to_jsonb(v_next_id::text), now())
    on conflict (key) do update
      set value = excluded.value,
          updated_at = excluded.updated_at;
  end if;

  return new;
end $$;

drop trigger if exists trg_auto_assign_lead_round_robin on leads;
create trigger trg_auto_assign_lead_round_robin
  before insert on leads
  for each row execute function auto_assign_lead_round_robin();
