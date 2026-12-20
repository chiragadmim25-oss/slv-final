-- =====================================================================
-- SLV Properties: 0003_security_fixes_and_triggers.sql
-- Fixes security issues and bugs found in 0001_init.sql and adds
-- triggers for sold_at, deals, old/new audit trail, notifications,
-- and strict RLS across all tables.
-- =====================================================================

-- 1. CRITICAL SECURITY FIX: handle_new_user() must NEVER trust role_id
--    from user-modifiable raw_user_meta_data. New users start with role_id = NULL.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role_id, status)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    null,
    'invited'
  );
  return new;
end $$;

-- 2. SECURITY FIX: guard_profile_update()
--    - No user (even with users_roles:edit) can change their OWN role_id or status.
--    - Only users with users_roles:edit can change someone else's role_id or status.
create or replace function guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (new.role_id is distinct from old.role_id or new.status is distinct from old.status) then
    if new.id = auth.uid() then
      raise exception 'Users cannot change their own role or status' using errcode = '42501';
    end if;
    if not has_perm('users_roles', 'edit') then
      raise exception 'Not allowed to change role or status' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- 3. Properties: automatically maintain sold_at when status becomes sold or rented
create or replace function stamp_property_sold_at() returns trigger
language plpgsql as $$
begin
  if new.status in ('sold', 'rented') and old.status is distinct from new.status then
    new.sold_at := coalesce(old.sold_at, now());
  elsif new.status not in ('sold', 'rented') and old.status in ('sold', 'rented') then
    new.sold_at := null;
  end if;
  return new;
end $$;

drop trigger if exists trg_sold_at on properties;
create trigger trg_sold_at before update on properties
  for each row execute function stamp_property_sold_at();

-- 4. Seed required documents per property_type (instead of every enum value blindly)
create or replace function seed_required_docs() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into property_documents (property_id, doc_type)
  select new.id, rd.doc_type
  from required_documents rd
  where rd.property_type = new.property_type
    and rd.is_required = true
  order by rd.sort_order
  on conflict (property_id, doc_type) do nothing;
  return new;
end $$;

-- 5. Publish gate fix: verify ALL required_documents for property_type exist AND are verified
--    (closes the 0-row bypass bug from 0001_init.sql).
create or replace function enforce_publish_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_missing_count integer;
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    select count(*) into v_missing_count
    from required_documents rd
    left join property_documents pd
      on pd.property_id = new.id
     and pd.doc_type = rd.doc_type
    where rd.property_type = new.property_type
      and rd.is_required = true
      and (pd.id is null or pd.status <> 'verified');

    if v_missing_count > 0 then
      raise exception 'All required documents must be verified before publishing (% remaining)', v_missing_count
        using errcode = 'check_violation';
    end if;

    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;

-- 6. Lead stage history on INSERT + UPDATE, and automatic deal creation when closed_won
create or replace function lead_inserted_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into lead_activities (lead_id, kind, body, from_stage, to_stage, created_by)
  values (new.id, 'stage_change', 'created -> ' || new.stage, null, new.stage, auth.uid());
  if new.stage = 'closed_won' then
    insert into deals (lead_id, property_id, customer_id, assigned_to, final_price, closed_at, created_by)
    values (
      new.id,
      new.property_id,
      new.customer_id,
      new.assigned_to,
      (select p.price from properties p where p.id = new.property_id),
      coalesce(new.closed_at, now()),
      auth.uid()
    )
    on conflict (lead_id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists trg_lead_inserted_history on leads;
create trigger trg_lead_inserted_history after insert on leads
  for each row execute function lead_inserted_history();

create or replace function lead_stage_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    new.closed_at := case when new.stage in ('closed_won','closed_lost') then now() else null end;

    insert into lead_activities (lead_id, kind, body, from_stage, to_stage, created_by)
    values (new.id, 'stage_change', old.stage || ' -> ' || new.stage, old.stage, new.stage, auth.uid());

    if new.stage = 'closed_won' then
      insert into deals (lead_id, property_id, customer_id, assigned_to, final_price, closed_at, created_by)
      values (
        new.id,
        new.property_id,
        new.customer_id,
        new.assigned_to,
        (select p.price from properties p where p.id = new.property_id),
        coalesce(new.closed_at, now()),
        auth.uid()
      )
      on conflict (lead_id) do nothing;
    end if;
  end if;
  return new;
end $$;

-- 7. Upgrade activity_log trigger: store { old, new } per changed field + readable label
create or replace function resolve_activity_label(p_table text, p_row jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_label text;
  v_prop_title text;
  v_cust_name text;
begin
  case p_table
    when 'properties' then
      v_label := concat_ws(', ', nullif(p_row->>'title',''), nullif(p_row->>'locality',''));
    when 'property_documents' then
      select title into v_prop_title from properties where id = nullif(p_row->>'property_id','')::uuid;
      v_label := concat_ws(' — ', replace(coalesce(p_row->>'doc_type',''), '_', ' '), v_prop_title);
    when 'customers' then
      v_label := nullif(p_row->>'full_name','');
    when 'leads' then
      select full_name into v_cust_name from customers where id = nullif(p_row->>'customer_id','')::uuid;
      v_label := concat_ws(' — ', v_cust_name, nullif(p_row->>'stage',''));
    when 'appointments' then
      select title into v_prop_title from properties where id = nullif(p_row->>'property_id','')::uuid;
      v_label := concat_ws(' · ', v_prop_title, to_char((nullif(p_row->>'scheduled_at','')::timestamptz) at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'));
    when 'deals' then
      select title into v_prop_title from properties where id = nullif(p_row->>'property_id','')::uuid;
      v_label := concat_ws(' — ', 'Deal', v_prop_title);
    when 'profiles' then
      v_label := coalesce(nullif(p_row->>'full_name',''), nullif(p_row->>'email',''));
    when 'roles' then
      v_label := nullif(p_row->>'name','');
    when 'role_permissions' then
      select name into v_label from roles where id = nullif(p_row->>'role_id','')::uuid;
      v_label := concat_ws(' · ', v_label, nullif(p_row->>'module',''));
    when 'access_requests' then
      v_label := concat_ws(' · ', 'Access request', nullif(p_row->>'module',''));
    when 'app_settings' then
      v_label := nullif(p_row->>'key','');
    when 'required_documents' then
      v_label := concat_ws(' · ', nullif(p_row->>'property_type',''), nullif(p_row->>'doc_type',''));
    else
      v_label := p_table;
  end case;
  return nullif(v_label, '');
end $$;

create or replace function log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb;
  n jsonb;
  d jsonb;
  r jsonb;
begin
  if tg_op = 'INSERT' then
    r := to_jsonb(new);
    select coalesce(jsonb_object_agg(k, jsonb_build_object('old', null, 'new', r->k)), '{}'::jsonb)
      into d
      from jsonb_object_keys(r) k
      where k not in ('search','updated_at','view_count','last_active_at');
  elsif tg_op = 'UPDATE' then
    o := to_jsonb(old);
    n := to_jsonb(new);
    r := n;
    select coalesce(
      jsonb_object_agg(k, jsonb_build_object('old', o->k, 'new', n->k)),
      '{}'::jsonb
    )
    into d
    from jsonb_object_keys(n) k
    where k not in ('search','updated_at','view_count','last_active_at')
      and n->k is distinct from o->k;
    if d = '{}'::jsonb then
      return new;
    end if;
  else
    r := to_jsonb(old);
    select coalesce(jsonb_object_agg(k, jsonb_build_object('old', r->k, 'new', null)), '{}'::jsonb)
      into d
      from jsonb_object_keys(r) k
      where k not in ('search','updated_at','view_count','last_active_at');
  end if;

  insert into activity_log (actor_id, module, action, entity_table, entity_id, label, changes)
  values (
    auth.uid(),
    tg_argv[0]::app_module,
    lower(tg_op),
    tg_table_name,
    nullif(r->>'id','')::uuid,
    resolve_activity_label(tg_table_name, r),
    d
  );
  return coalesce(new, old);
end $$;

-- Strictly append-only activity_log (blocks UPDATE and DELETE even outside RLS)
create or replace function prevent_activity_log_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'activity_log is append-only and cannot be modified or deleted'
    using errcode = '42501';
end $$;

drop trigger if exists trg_immutable_activity_log on activity_log;
create trigger trg_immutable_activity_log
  before update or delete on activity_log
  for each row execute function prevent_activity_log_mutation();

-- Audit triggers for newly added tables
drop trigger if exists audit on deals;
create trigger audit after insert or update or delete on deals
  for each row execute function log_activity('leads');

drop trigger if exists audit on access_requests;
create trigger audit after insert or update or delete on access_requests
  for each row execute function log_activity('users_roles');

drop trigger if exists audit on required_documents;
create trigger audit after insert or update or delete on required_documents
  for each row execute function log_activity('verification');

-- 8. Notifications guard trigger: recipients may only toggle is_read / read_at
create or replace function guard_notification_update() returns trigger
language plpgsql as $$
begin
  if new.user_id is distinct from old.user_id
     or new.kind is distinct from old.kind
     or new.title is distinct from old.title
     or new.body is distinct from old.body
     or new.entity_table is distinct from old.entity_table
     or new.entity_id is distinct from old.entity_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Only read status can be updated on notifications' using errcode = '42501';
  end if;
  if new.is_read and not old.is_read then
    new.read_at := coalesce(new.read_at, now());
  elsif not new.is_read then
    new.read_at := null;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_notification on notifications;
create trigger trg_guard_notification before update on notifications
  for each row execute function guard_notification_update();

-- 9. Notification triggers: new lead & appointment assigned
create or replace function notify_lead_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_customer_name text;
begin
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

drop trigger if exists trg_notify_lead on leads;
create trigger trg_notify_lead after insert or update of assigned_to on leads
  for each row execute function notify_lead_event();

create or replace function notify_appointment_assigned() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_prop_title text;
begin
  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    select title into v_prop_title from properties where id = new.property_id;
    insert into notifications (user_id, kind, title, body, entity_table, entity_id)
    values (
      new.assigned_to,
      'appointment_assigned',
      'Site visit assigned',
      coalesce(v_prop_title, 'Property') || ' · ' ||
        to_char(new.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM'),
      'appointments',
      new.id
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_notify_appointment on appointments;
create trigger trg_notify_appointment after insert or update of assigned_to on appointments
  for each row execute function notify_appointment_assigned();

-- 10. RLS FIXES & NEW TABLE POLICIES ----------------------------------

-- Defense-in-depth: anon has zero direct access to base tables
revoke all on all tables in schema public from anon;

-- Enable RLS on new tables
alter table deals              enable row level security;
alter table required_documents enable row level security;
alter table attendance         enable row level security;
alter table notifications      enable row level security;
alter table access_requests    enable row level security;

-- Revoke truncate from client roles on activity_log
revoke truncate, update, delete, insert on activity_log from anon, authenticated;

-- Tighten leads policies (add sees_all() / assigned_to = auth.uid() to INSERT/UPDATE WITH CHECK & DELETE)
drop policy if exists leads_insert on leads;
drop policy if exists leads_update on leads;
drop policy if exists leads_delete on leads;

create policy leads_insert on leads for insert to authenticated
  with check (has_perm('leads','create') and (sees_all() or assigned_to = auth.uid()));
create policy leads_update on leads for update to authenticated
  using (has_perm('leads','edit') and (sees_all() or assigned_to = auth.uid()))
  with check (has_perm('leads','edit') and (sees_all() or assigned_to = auth.uid()));
create policy leads_delete on leads for delete to authenticated
  using (has_perm('leads','delete') and (sees_all() or assigned_to = auth.uid()));

-- Tighten appointments policies
drop policy if exists appts_insert on appointments;
drop policy if exists appts_update on appointments;
drop policy if exists appts_delete on appointments;

create policy appts_insert on appointments for insert to authenticated
  with check (has_perm('appointments','create') and (sees_all() or assigned_to = auth.uid()));
create policy appts_update on appointments for update to authenticated
  using (has_perm('appointments','edit') and (sees_all() or assigned_to = auth.uid()))
  with check (has_perm('appointments','edit') and (sees_all() or assigned_to = auth.uid()));
create policy appts_delete on appointments for delete to authenticated
  using (has_perm('appointments','delete') and (sees_all() or assigned_to = auth.uid()));

-- FIX: lead_activities scoped to parent lead's visibility (closes field agent cross-lead leak!)
drop policy if exists lead_activities_select on lead_activities;
drop policy if exists lead_activities_insert on lead_activities;
drop policy if exists lead_activities_update on lead_activities;
drop policy if exists lead_activities_delete on lead_activities;

create policy lead_activities_select on lead_activities for select to authenticated
  using (
    has_perm('leads','view')
    and exists (
      select 1 from leads l
      where l.id = lead_activities.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy lead_activities_insert on lead_activities for insert to authenticated
  with check (
    has_perm('leads','edit')
    and exists (
      select 1 from leads l
      where l.id = lead_activities.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy lead_activities_update on lead_activities for update to authenticated
  using (
    has_perm('leads','edit')
    and exists (
      select 1 from leads l
      where l.id = lead_activities.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  )
  with check (
    has_perm('leads','edit')
    and exists (
      select 1 from leads l
      where l.id = lead_activities.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy lead_activities_delete on lead_activities for delete to authenticated
  using (
    has_perm('leads','delete')
    and exists (
      select 1 from leads l
      where l.id = lead_activities.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );

-- FIX: matches scoped to parent lead's visibility (closes field agent cross-lead leak!)
-- Also allow a field agent with leads:view to read matches for their own leads if desired
-- only when they have matching:view (or keep strict module permission: matching:view!).
drop policy if exists matches_select on matches;
drop policy if exists matches_insert on matches;
drop policy if exists matches_update on matches;
drop policy if exists matches_delete on matches;

create policy matches_select on matches for select to authenticated
  using (
    has_perm('matching','view')
    and exists (
      select 1 from leads l
      where l.id = matches.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy matches_insert on matches for insert to authenticated
  with check (
    has_perm('matching','create')
    and exists (
      select 1 from leads l
      where l.id = matches.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy matches_update on matches for update to authenticated
  using (
    has_perm('matching','edit')
    and exists (
      select 1 from leads l
      where l.id = matches.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  )
  with check (
    has_perm('matching','edit')
    and exists (
      select 1 from leads l
      where l.id = matches.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );
create policy matches_delete on matches for delete to authenticated
  using (
    has_perm('matching','delete')
    and exists (
      select 1 from leads l
      where l.id = matches.lead_id
        and (sees_all() or l.assigned_to = auth.uid())
    )
  );

-- Tighten profiles_select so field agents (sees_all = false) do not read all employee profiles
drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select to authenticated
  using (
    id = auth.uid()
    or has_perm('employees','view')
    or has_perm('users_roles','view')
    or (sees_all() and (has_perm('leads','view') or has_perm('appointments','view')))
  );

-- Deals RLS: scoped to leads permissions and sees_all()
create policy deals_select on deals for select to authenticated
  using (has_perm('leads','view') and (sees_all() or assigned_to = auth.uid()));
create policy deals_insert on deals for insert to authenticated
  with check (has_perm('leads','create') and (sees_all() or assigned_to = auth.uid()));
create policy deals_update on deals for update to authenticated
  using (has_perm('leads','edit') and (sees_all() or assigned_to = auth.uid()))
  with check (has_perm('leads','edit') and (sees_all() or assigned_to = auth.uid()));
create policy deals_delete on deals for delete to authenticated
  using (has_perm('leads','delete') and (sees_all() or assigned_to = auth.uid()));

-- Required documents RLS
create policy req_docs_select on required_documents for select to authenticated
  using (has_perm('verification','view') or has_perm('properties','view'));
create policy req_docs_insert on required_documents for insert to authenticated
  with check (has_perm('verification','edit') or has_perm('settings','edit'));
create policy req_docs_update on required_documents for update to authenticated
  using (has_perm('verification','edit') or has_perm('settings','edit'))
  with check (has_perm('verification','edit') or has_perm('settings','edit'));
create policy req_docs_delete on required_documents for delete to authenticated
  using (has_perm('verification','edit') or has_perm('settings','edit'));

-- Attendance RLS: read own or employees:view; NO direct client write policies
create policy attendance_select on attendance for select to authenticated
  using (user_id = auth.uid() or has_perm('employees','view'));
revoke insert, update, delete on attendance from anon, authenticated;

-- Notifications RLS: strictly own rows (select & mark-read only)
create policy notifications_select on notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
revoke insert, delete on notifications from anon, authenticated;

-- Access requests RLS
create policy access_requests_select on access_requests for select to authenticated
  using (user_id = auth.uid() or has_perm('users_roles','view'));
create policy access_requests_insert on access_requests for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and exists (select 1 from profiles p where p.id = auth.uid())
  );
create policy access_requests_update on access_requests for update to authenticated
  using (has_perm('users_roles','edit') and user_id <> auth.uid())
  with check (has_perm('users_roles','edit') and user_id <> auth.uid());
create policy access_requests_delete on access_requests for delete to authenticated
  using (has_perm('users_roles','delete') or (user_id = auth.uid() and status = 'pending'));
