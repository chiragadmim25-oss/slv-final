-- =====================================================================
-- SLV Properties: 0010_matching_active_trigger_and_reminders.sql
-- 1. When a property becomes 'active', re-run matching for open leads
--    with the same listing_type and notify assigned agents.
-- 2. Add appointments.reminder_sent_at + send_due_appointment_reminders()
--    for ~1 hour before scheduled site visits.
-- =====================================================================

-- 1. Re-run matching & notify assigned agent when a property goes active
create or replace function notify_matches_on_property_active() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_lead record;
  v_score smallint;
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    for v_lead in
      select l.id, l.assigned_to, c.full_name as customer_name
      from leads l
      join customers c on c.id = l.customer_id
      where l.listing_type = new.listing_type
        and l.stage not in ('closed_won', 'closed_lost')
    loop
      perform refresh_matches(v_lead.id);

      select m.score into v_score
      from matches m
      where m.lead_id = v_lead.id
        and m.property_id = new.id
        and m.score >= 40;

      if v_score is not null and v_lead.assigned_to is not null then
        insert into notifications (user_id, kind, title, body, entity_table, entity_id)
        values (
          v_lead.assigned_to,
          'system',
          'New matching property is live',
          new.title || ' (' || new.locality || ') is a ' || v_score || '% match for ' || v_lead.customer_name || '.',
          'leads',
          v_lead.id
        );
      end if;
    end loop;
  end if;
  return new;
end $$;

drop trigger if exists trg_property_active_match on properties;
create trigger trg_property_active_match
  after update of status on properties
  for each row execute function notify_matches_on_property_active();

-- 2. Appointment reminder tracking & scheduled job helper
alter table appointments
  add column if not exists reminder_sent_at timestamptz;

create index if not exists idx_appointments_due_reminders
  on appointments (scheduled_at)
  where reminder_sent_at is null and status in ('pending', 'confirmed');

create or replace function send_due_appointment_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_appt record;
  v_sent integer := 0;
begin
  for v_appt in
    select a.id, a.assigned_to, a.scheduled_at, p.title as property_title, p.locality
    from appointments a
    join properties p on p.id = a.property_id
    where a.reminder_sent_at is null
      and a.assigned_to is not null
      and a.status in ('pending', 'confirmed')
      and a.scheduled_at >= now()
      and a.scheduled_at <= now() + interval '75 minutes'
  loop
    insert into notifications (user_id, kind, title, body, entity_table, entity_id)
    values (
      v_appt.assigned_to,
      'appointment_assigned',
      'Site visit reminder (~1 hour)',
      v_appt.property_title || ' (' || v_appt.locality || ') at ' ||
        to_char(v_appt.scheduled_at at time zone 'Asia/Kolkata', 'HH12:MI AM'),
      'appointments',
      v_appt.id
    );

    update appointments
       set reminder_sent_at = now()
     where id = v_appt.id;

    v_sent := v_sent + 1;
  end loop;

  return v_sent;
end $$;

revoke execute on function send_due_appointment_reminders() from public, anon, authenticated;
grant execute on function send_due_appointment_reminders() to service_role;
