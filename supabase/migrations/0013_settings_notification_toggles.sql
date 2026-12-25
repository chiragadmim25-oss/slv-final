-- Phase 9: Respect app_settings notification toggles in DB triggers
create or replace function notify_lead_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_customer_name text;
  v_enabled boolean := true;
begin
  select coalesce((value)::boolean, true)
    into v_enabled
    from app_settings
   where key = 'notify.new_lead';

  if not coalesce(v_enabled, true) then
    return new;
  end if;

  select full_name into v_customer_name from customers where id = new.customer_id;

  if tg_op = 'INSERT' then
    if new.assigned_to is not null then
      insert into notifications (user_id, kind, title, body, entity_table, entity_id)
      values (
        new.assigned_to,
        'new_lead',
        'New lead assigned',
        coalesce(v_customer_name, 'New enquiry') || ' (' || replace(new.source::text, '_', ' ') || ')',
        'leads',
        new.id
      );
    else
      -- Notify active managers/admins who have sees_all + leads:view
      insert into notifications (user_id, kind, title, body, entity_table, entity_id)
      select distinct p.id, 'new_lead', 'New unassigned lead',
             coalesce(v_customer_name, 'New enquiry') || ' (' || replace(new.source::text, '_', ' ') || ')',
             'leads', new.id
      from profiles p
      join roles r on r.id = p.role_id
      join role_permissions rp on rp.role_id = p.role_id and rp.module = 'leads'
      where p.status = 'active' and r.sees_all = true and rp.can_view = true;
    end if;
  elsif tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
    insert into notifications (user_id, kind, title, body, entity_table, entity_id)
    values (
      new.assigned_to,
      'new_lead',
      'Lead assigned to you',
      coalesce(v_customer_name, 'Lead') || ' moved to your queue.',
      'leads',
      new.id
    );
  end if;
  return new;
end $$;
