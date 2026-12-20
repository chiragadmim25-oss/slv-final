-- =====================================================================
-- SLV Properties: 0004_functions_views_storage.sql
-- Adds RPC functions, security_invoker views, hardened storage bucket
-- limits/policies, and locks down EXECUTE privileges.
-- =====================================================================

-- 1. Attendance RPCs (staff cannot write attendance table directly) ----
create or replace function check_in(p_notes text default null)
returns attendance
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_row attendance;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (select 1 from profiles where id = v_uid and status = 'active' and role_id is not null) then
    raise exception 'Only active staff can check in' using errcode = '42501';
  end if;

  insert into attendance (user_id, work_date, checked_in_at, status, notes)
  values (v_uid, v_today, now(), 'present', p_notes)
  on conflict (user_id, work_date) do update
    set checked_in_at = coalesce(attendance.checked_in_at, now()),
        status = 'present',
        notes = coalesce(excluded.notes, attendance.notes),
        updated_at = now()
  returning * into v_row;

  return v_row;
end $$;

create or replace function check_out(p_notes text default null)
returns attendance
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_row attendance;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  update attendance
     set checked_out_at = now(),
         notes = coalesce(p_notes, notes),
         updated_at = now()
   where user_id = v_uid
     and work_date = v_today
     and checked_in_at is not null
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Cannot check out before checking in today' using errcode = 'check_violation';
  end if;

  return v_row;
end $$;

create or replace function attendance_summary(
  p_date date default ((now() at time zone 'Asia/Kolkata')::date)
)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_total bigint;
  v_present bigint;
  v_on_leave bigint;
begin
  if not has_perm('employees', 'view') then
    raise exception 'Not allowed to view attendance summary' using errcode = '42501';
  end if;

  select count(*) into v_total
  from profiles
  where status = 'active' and role_id is not null;

  select count(*) filter (where a.status = 'present'),
         count(*) filter (where a.status = 'on_leave')
    into v_present, v_on_leave
  from attendance a
  join profiles p on p.id = a.user_id and p.status = 'active' and p.role_id is not null
  where a.work_date = p_date;

  return jsonb_build_object(
    'date', p_date,
    'team_members', v_total,
    'present', coalesce(v_present, 0),
    'on_leave', coalesce(v_on_leave, 0),
    'not_checked_in', greatest(v_total - coalesce(v_present, 0) - coalesce(v_on_leave, 0), 0)
  );
end $$;

-- 2. Matching AI: include leads.possession (budget 35, area 25, type 15, BHK 15, possession 10)
create or replace function match_properties(p_lead uuid, p_limit int default 10)
returns table (property_id uuid, score int, reasons jsonb)
language sql stable as $$
  select x.id, (x.b + x.a + x.t + x.k + x.pos)::int,
         to_jsonb(array_remove(array[
           case x.b when 35 then 'budget_fit' when 18 then 'slightly_over_budget' end,
           case when x.a = 25 then 'area_fit' end,
           case when x.t = 15 then 'type_fit' end,
           case when x.k = 15 then 'bhk_fit' end,
           case when x.pos = 10 then 'possession_fit' end
         ], null))
  from (
    select p.id,
      case when l.budget_max is null
                or p.price between coalesce(l.budget_min, 0) and l.budget_max then 35
           when p.price <= l.budget_max * 1.1 then 18 else 0 end as b,
      case when cardinality(l.preferred_localities) = 0
                or p.locality = any (l.preferred_localities) then 25 else 0 end as a,
      case when l.property_type is null or p.property_type = l.property_type then 15 else 0 end as t,
      case when l.bhk is null or p.bhk = l.bhk then 15 else 0 end as k,
      case when l.possession is null or p.possession = l.possession then 10 else 0 end as pos
    from leads l
    join properties p
      on p.listing_type = l.listing_type
     and p.status = 'active'
    where l.id = p_lead
  ) x
  where x.b + x.a + x.t + x.k + x.pos >= 40
  order by 2 desc, x.id
  limit greatest(coalesce(p_limit, 10), 1)
$$;

-- Recompute and store matches; prune stale 'suggested' rows that no longer qualify
create or replace function refresh_matches(p_lead uuid) returns integer
language plpgsql as $$
declare
  n integer;
begin
  delete from matches m
   where m.lead_id = p_lead
     and m.status = 'suggested'
     and not exists (
       select 1 from match_properties(p_lead, 50) mp where mp.property_id = m.property_id
     );

  insert into matches (lead_id, property_id, score, reasons, computed_at)
  select p_lead, property_id, score, reasons, now()
  from match_properties(p_lead, 20)
  on conflict (lead_id, property_id)
  do update set
    score = excluded.score,
    reasons = excluded.reasons,
    computed_at = now();

  get diagnostics n = row_count;
  return n;
end $$;

-- 3. Schedule visit from a match (enforces permissions, no double booking, updates match & lead)
create or replace function schedule_visit(
  p_match            uuid,
  p_scheduled_at     timestamptz,
  p_assigned_to      uuid default null,
  p_duration_minutes int default 45,
  p_notes            text default null
)
returns appointments
language plpgsql security definer set search_path = public as $$
declare
  v_match matches;
  v_lead leads;
  v_appt appointments;
  v_assignee uuid;
begin
  if not has_perm('appointments', 'create') then
    raise exception 'Not allowed to create appointments' using errcode = '42501';
  end if;

  select * into v_match from matches where id = p_match;
  if v_match.id is null then
    raise exception 'Match not found' using errcode = 'no_data_found';
  end if;

  select * into v_lead from leads where id = v_match.lead_id;
  if v_lead.id is null then
    raise exception 'Lead not found' using errcode = 'no_data_found';
  end if;

  if not sees_all() and v_lead.assigned_to is distinct from auth.uid() then
    raise exception 'Not allowed to schedule visits for this lead' using errcode = '42501';
  end if;

  v_assignee := coalesce(p_assigned_to, v_lead.assigned_to, auth.uid());
  if not sees_all() and v_assignee is distinct from auth.uid() then
    raise exception 'Field agents may only schedule visits for themselves' using errcode = '42501';
  end if;

  insert into appointments (
    property_id, lead_id, customer_id, assigned_to,
    scheduled_at, duration_minutes, status, notes, created_by
  )
  values (
    v_match.property_id, v_lead.id, v_lead.customer_id, v_assignee,
    p_scheduled_at, p_duration_minutes, 'pending', p_notes, auth.uid()
  )
  returning * into v_appt;

  update matches set status = 'visit_booked' where id = p_match;

  if v_lead.stage in ('new', 'contacted') then
    update leads set stage = 'site_visit' where id = v_lead.id;
  end if;

  insert into lead_activities (lead_id, kind, body, created_by)
  values (
    v_lead.id,
    'visit',
    'Site visit scheduled for ' || to_char(p_scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM'),
    auth.uid()
  );

  return v_appt;
end $$;

-- 4. Atomic permission grid update for Users & roles screen
create or replace function set_role_permissions(p_role_id uuid, p_grid jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role roles;
  v_item jsonb;
  v_mod app_module;
begin
  if not has_perm('users_roles', 'edit') then
    raise exception 'Not allowed to update role permissions' using errcode = '42501';
  end if;

  select * into v_role from roles where id = p_role_id;
  if v_role.id is null then
    raise exception 'Role not found' using errcode = 'no_data_found';
  end if;

  if jsonb_typeof(p_grid) <> 'array' then
    raise exception 'Permission grid must be a JSON array' using errcode = 'invalid_parameter_value';
  end if;

  for v_item in select * from jsonb_array_elements(p_grid)
  loop
    v_mod := (v_item->>'module')::app_module;

    -- Prevent accidental lockout of Super admin from users_roles
    if v_role.name = 'Super admin' and v_mod = 'users_roles'
       and (coalesce((v_item->>'can_view')::boolean, false) = false
            or coalesce((v_item->>'can_edit')::boolean, false) = false) then
      raise exception 'Super admin must retain view and edit access to users_roles'
        using errcode = 'check_violation';
    end if;

    insert into role_permissions (role_id, module, can_view, can_create, can_edit, can_delete)
    values (
      p_role_id,
      v_mod,
      coalesce((v_item->>'can_view')::boolean, false),
      coalesce((v_item->>'can_create')::boolean, false),
      coalesce((v_item->>'can_edit')::boolean, false),
      coalesce((v_item->>'can_delete')::boolean, false)
    )
    on conflict (role_id, module) do update
      set can_view = excluded.can_view,
          can_create = excluded.can_create,
          can_edit = excluded.can_edit,
          can_delete = excluded.can_delete;
  end loop;
end $$;

-- 5. Global search (security invoker so every table's RLS applies automatically)
create or replace function global_search(p_query text, p_limit int default 20)
returns table (
  kind     text,
  id       uuid,
  title    text,
  subtitle text,
  href     text
)
language sql stable as $$
  with q as (
    select nullif(trim(coalesce(p_query, '')), '') as term,
           greatest(least(coalesce(p_limit, 20), 50), 1) as lim
  ),
  hits as (
    select 'property'::text as kind, p.id, p.title,
           concat_ws(' · ', p.locality, replace(p.status::text, '_', ' ')) as subtitle,
           '/properties?focus=' || p.id::text as href, 1 as rank_order
      from properties p, q
     where q.term is not null
       and (p.title ilike '%' || q.term || '%'
            or p.locality ilike '%' || q.term || '%'
            or coalesce(p.address, '') ilike '%' || q.term || '%')
    union all
    select 'lead'::text, l.id, c.full_name,
           concat_ws(' · ', replace(l.stage::text, '_', ' '), array_to_string(l.preferred_localities, ', ')) as subtitle,
           '/leads?focus=' || l.id::text, 2
      from leads l
      join customers c on c.id = l.customer_id, q
     where q.term is not null
       and (c.full_name ilike '%' || q.term || '%'
            or coalesce(c.phone, '') ilike '%' || q.term || '%'
            or coalesce(array_to_string(l.preferred_localities, ' '), '') ilike '%' || q.term || '%')
    union all
    select 'customer'::text, c.id, c.full_name,
           concat_ws(' · ', initcap(c.type::text), c.phone) as subtitle,
           '/customers?focus=' || c.id::text, 3
      from customers c, q
     where q.term is not null
       and (c.full_name ilike '%' || q.term || '%'
            or coalesce(c.phone, '') ilike '%' || q.term || '%'
            or coalesce(c.email, '') ilike '%' || q.term || '%')
    union all
    select 'employee'::text, pr.id, coalesce(nullif(pr.full_name, ''), pr.email, 'User'),
           concat_ws(' · ', pr.job_title, pr.email) as subtitle,
           '/employees?focus=' || pr.id::text, 4
      from profiles pr, q
     where q.term is not null
       and (pr.full_name ilike '%' || q.term || '%'
            or coalesce(pr.email, '') ilike '%' || q.term || '%'
            or coalesce(pr.job_title, '') ilike '%' || q.term || '%')
  )
  select h.kind, h.id, h.title, h.subtitle, h.href
  from hits h, q
  order by h.rank_order, h.title
  limit (select lim from q)
$$;

-- 6. Dashboard summary (uses deals table + admin management counts)
create or replace function dashboard_summary(p_days int default 30) returns jsonb
language sql stable as $$
  with w as (
    select greatest(coalesce(p_days, 30), 1) as days,
           now() - make_interval(days => greatest(coalesce(p_days, 30), 1)) as cur,
           now() - make_interval(days => 2 * greatest(coalesce(p_days, 30), 1)) as prev
  )
  select jsonb_build_object(
    'days', (select days from w),
    'properties', (
      select jsonb_build_object(
        'total',    count(*) filter (where status <> 'draft'),
        'active',   count(*) filter (where status = 'active'),
        'current',  count(*) filter (where created_at >= w.cur),
        'previous', count(*) filter (where created_at >= w.prev and created_at < w.cur)
      ) from properties, w
    ),
    'leads', (
      select jsonb_build_object(
        'total',    count(*),
        'current',  count(*) filter (where created_at >= w.cur),
        'previous', count(*) filter (where created_at >= w.prev and created_at < w.cur)
      ) from leads, w
    ),
    'appointments', (
      select jsonb_build_object(
        'total',    count(*),
        'current',  count(*) filter (where scheduled_at >= w.cur),
        'previous', count(*) filter (where scheduled_at >= w.prev and scheduled_at < w.cur)
      ) from appointments, w
    ),
    'closed_deals', (
      select jsonb_build_object(
        'total',         count(*),
        'current',       count(*) filter (where closed_at >= w.cur),
        'previous',      count(*) filter (where closed_at >= w.prev and closed_at < w.cur),
        'current_value', coalesce(sum(final_price) filter (where closed_at >= w.cur), 0)
      ) from deals, w
    ),
    'admin', jsonb_build_object(
      'active_users',          (select count(*) from profiles where status = 'active' and role_id is not null),
      'properties_to_verify',  (select count(*) from properties where status in ('draft','pending_verification','in_review')),
      'access_requests',       (select count(*) from access_requests where status = 'pending'),
      'documents_expiring',    (select count(*) from property_documents where expires_at is not null and expires_at <= ((now() at time zone 'Asia/Kolkata')::date + 30))
    )
  )
$$;

-- 7. Dashboard daily series (one row per day in Asia/Kolkata, zero-filled)
create or replace function dashboard_series(p_days int default 30)
returns table (
  day          date,
  leads        bigint,
  appointments bigint,
  deals        bigint
)
language sql stable as $$
  with bounds as (
    select ((now() at time zone 'Asia/Kolkata')::date - (greatest(coalesce(p_days, 30), 1) - 1)) as start_day,
           (now() at time zone 'Asia/Kolkata')::date as end_day
  ),
  days as (
    select generate_series(start_day, end_day, interval '1 day')::date as day
    from bounds
  ),
  lead_counts as (
    select (l.created_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
    from leads l, bounds b
    where (l.created_at at time zone 'Asia/Kolkata')::date between b.start_day and b.end_day
    group by 1
  ),
  appt_counts as (
    select (a.scheduled_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
    from appointments a, bounds b
    where (a.scheduled_at at time zone 'Asia/Kolkata')::date between b.start_day and b.end_day
    group by 1
  ),
  deal_counts as (
    select (d.closed_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
    from deals d, bounds b
    where (d.closed_at at time zone 'Asia/Kolkata')::date between b.start_day and b.end_day
    group by 1
  )
  select
    days.day,
    coalesce(lc.n, 0)::bigint as leads,
    coalesce(ac.n, 0)::bigint as appointments,
    coalesce(dc.n, 0)::bigint as deals
  from days
  left join lead_counts lc on lc.day = days.day
  left join appt_counts ac on ac.day = days.day
  left join deal_counts dc on dc.day = days.day
  order by days.day asc
$$;

-- 8. Reports overview: funnel counts leads that REACHED each stage via stage history
create or replace function report_overview(p_days int default 30) returns jsonb
language sql stable as $$
  with w as (
    select now() - make_interval(days => greatest(coalesce(p_days, 30), 1)) as cur
  ),
  cohort_leads as (
    select l.id, l.source, l.stage
    from leads l, w
    where l.created_at >= w.cur
  ),
  reached as (
    select distinct la.lead_id, la.to_stage
    from lead_activities la
    join cohort_leads cl on cl.id = la.lead_id
    where la.kind = 'stage_change'
      and la.to_stage is not null
  ),
  counts as (
    select
      (select count(*) from cohort_leads) as total_leads,
      (select count(distinct lead_id) from reached where to_stage in ('contacted','site_visit','negotiation','closed_won')) as reached_contacted,
      (select count(distinct lead_id) from reached where to_stage in ('site_visit','negotiation','closed_won')) as reached_site_visit,
      (select count(distinct lead_id) from reached where to_stage in ('negotiation','closed_won')) as reached_negotiation,
      (select count(*) from deals d, w where d.closed_at >= w.cur) as closed_won,
      (select count(*) from appointments a, w where a.scheduled_at >= w.cur) as appointments,
      (select coalesce(sum(d.final_price), 0) from deals d, w where d.closed_at >= w.cur) as revenue
  )
  select jsonb_build_object(
    'by_source', coalesce((
      select jsonb_object_agg(source, n)
      from (select source, count(*) as n from cohort_leads group by source) s
    ), '{}'::jsonb),
    'funnel', jsonb_build_object(
      'leads',        c.total_leads,
      'contacted',    c.reached_contacted,
      'site_visit',   c.reached_site_visit,
      'appointments', c.appointments,
      'negotiation',  c.reached_negotiation,
      'closed_won',   c.closed_won
    ),
    'conversion_rate', case when c.total_leads > 0
                            then round((c.closed_won::numeric / c.total_leads::numeric) * 100, 1)
                            else 0 end,
    'total_revenue', c.revenue
  )
  from counts c
$$;

-- 9. Views (all security_invoker = true so caller RLS applies!) ----------
drop view if exists verification_queue;
create view verification_queue with (security_invoker = true) as
select
  p.id as property_id,
  p.title,
  p.property_type,
  p.locality,
  p.status,
  p.owner_id,
  c.full_name as owner_name,
  p.created_at,
  count(rd.doc_type) filter (where pd.status = 'verified') as docs_verified,
  count(rd.doc_type) filter (where pd.status in ('received','verified')) as docs_received,
  count(rd.doc_type) filter (where pd.id is null or pd.status in ('missing','rejected')) as docs_missing,
  count(rd.doc_type) as docs_required
from properties p
left join customers c on c.id = p.owner_id
join required_documents rd
  on rd.property_type = p.property_type
 and rd.is_required = true
left join property_documents pd
  on pd.property_id = p.id
 and pd.doc_type = rd.doc_type
where p.status in ('draft','pending_verification','in_review')
group by p.id, c.full_name;

create or replace view employee_performance with (security_invoker = true) as
with today as (
  select (now() at time zone 'Asia/Kolkata')::date as d
)
select
  pr.id as user_id,
  pr.full_name,
  pr.email,
  pr.job_title,
  pr.status as user_status,
  r.name as role_name,
  coalesce(l_stats.active_leads, 0)::bigint as active_leads,
  coalesce(a_stats.visits, 0)::bigint as visits,
  coalesce(d_stats.closed_deals, 0)::bigint as closed_deals,
  case
    when coalesce(l_stats.total_leads, 0) > 0
      then round((coalesce(d_stats.closed_deals, 0)::numeric / l_stats.total_leads::numeric) * 100, 1)
    else 0
  end as conversion_rate,
  coalesce(att.status, 'not_checked_in') as attendance_status,
  att.checked_in_at,
  att.checked_out_at
from profiles pr
left join roles r on r.id = pr.role_id
left join lateral (
  select
    count(*) filter (where stage not in ('closed_won','closed_lost')) as active_leads,
    count(*) as total_leads
  from leads l
  where l.assigned_to = pr.id
) l_stats on true
left join lateral (
  select count(*) as visits
  from appointments a
  where a.assigned_to = pr.id
    and a.status in ('pending','confirmed','completed')
) a_stats on true
left join lateral (
  select count(*) as closed_deals
  from deals d
  where d.assigned_to = pr.id
) d_stats on true
left join today t on true
left join attendance att
  on att.user_id = pr.id
 and att.work_date = t.d;

create or replace view customer_overview with (security_invoker = true) as
select
  c.id as customer_id,
  c.full_name,
  c.type,
  c.phone,
  c.email,
  c.assigned_to,
  c.created_at,
  open_counts.open_lead_count,
  latest.id as latest_lead_id,
  latest.stage as latest_lead_stage,
  latest.listing_type as latest_lead_listing_type,
  latest.property_type as latest_lead_property_type,
  latest.bhk as latest_lead_bhk,
  latest.budget_min as latest_lead_budget_min,
  latest.budget_max as latest_lead_budget_max,
  latest.preferred_localities as latest_lead_localities,
  latest.possession as latest_lead_possession,
  latest.assigned_to as latest_lead_assigned_to,
  latest.created_at as latest_lead_created_at
from customers c
left join lateral (
  select count(*)::bigint as open_lead_count
  from leads l
  where l.customer_id = c.id
    and l.stage not in ('closed_won','closed_lost')
) open_counts on true
left join lateral (
  select l.*
  from leads l
  where l.customer_id = c.id
    and l.stage not in ('closed_won','closed_lost')
  order by l.updated_at desc, l.created_at desc
  limit 1
) latest on true;

grant select on verification_queue, employee_performance, customer_overview to authenticated;

-- 10. Storage buckets: explicit size & MIME limits + public read policy --
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'property-media',
    'property-media',
    true,
    10485760, -- 10 MB
    array['image/jpeg','image/png','image/webp','video/mp4','application/pdf']
  ),
  (
    'property-documents',
    'property-documents',
    false,
    15728640, -- 15 MB
    array['application/pdf','image/jpeg','image/png','image/webp']
  )
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists media_select on storage.objects;
create policy media_select on storage.objects for select to anon, authenticated
  using (bucket_id = 'property-media');

-- 11. Lock down function execute privileges -----------------------------
revoke execute on function check_in(text) from public, anon;
revoke execute on function check_out(text) from public, anon;
revoke execute on function attendance_summary(date) from public, anon;
revoke execute on function match_properties(uuid, int) from public, anon;
revoke execute on function refresh_matches(uuid) from public, anon;
revoke execute on function schedule_visit(uuid, timestamptz, uuid, int, text) from public, anon;
revoke execute on function set_role_permissions(uuid, jsonb) from public, anon;
revoke execute on function global_search(text, int) from public, anon;
revoke execute on function dashboard_summary(int) from public, anon;
revoke execute on function dashboard_series(int) from public, anon;
revoke execute on function report_overview(int) from public, anon;

grant execute on function check_in(text) to authenticated;
grant execute on function check_out(text) to authenticated;
grant execute on function attendance_summary(date) to authenticated;
grant execute on function match_properties(uuid, int) to authenticated;
grant execute on function refresh_matches(uuid) to authenticated;
grant execute on function schedule_visit(uuid, timestamptz, uuid, int, text) to authenticated;
grant execute on function set_role_permissions(uuid, jsonb) to authenticated;
grant execute on function global_search(text, int) to authenticated;
grant execute on function dashboard_summary(int) to authenticated;
grant execute on function dashboard_series(int) to authenticated;
grant execute on function report_overview(int) to authenticated;

-- Explicitly ensure public views remain accessible and expose zero owner data
grant select on public_properties, public_property_media, public_company to anon, authenticated;
grant execute on function track_property_view(uuid) to anon, authenticated;
