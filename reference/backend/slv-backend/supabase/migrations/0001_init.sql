-- =====================================================================
-- SLV Properties: core schema
-- Target: Supabase (PostgreSQL 15+). Run with `supabase db push`.
-- Sections: 1 types, 2 tables, 3 helpers, 4 triggers, 5 business logic,
--           6 row level security, 7 public views, 8 storage.
-- =====================================================================

create extension if not exists btree_gist;

-- 1. TYPES ------------------------------------------------------------
create type app_module as enum (
  'properties','leads','appointments','customers','matching',
  'verification','reports','employees','users_roles','activity_log','settings');
create type user_status as enum ('invited','active','suspended');
create type customer_type as enum ('buyer','tenant','owner');
create type listing_type as enum ('sale','rent');
create type property_type as enum ('apartment','villa','house','plot','commercial');
create type possession_status as enum ('ready','under_construction');
create type property_status as enum (
  'draft','pending_verification','in_review','active','on_hold','sold','rented');
create type doc_type as enum (
  'title_deed','tax_receipt','encumbrance_certificate',
  'approved_plan','owner_id_proof','sale_agreement');
create type doc_status as enum ('missing','received','verified','rejected');
create type lead_source as enum ('website','whatsapp','referral','walk_in','other');
create type lead_stage as enum (
  'new','contacted','site_visit','negotiation','closed_won','closed_lost');
create type appointment_status as enum (
  'pending','confirmed','completed','cancelled','no_show');
create type match_status as enum ('suggested','sent','dismissed','visit_booked');

-- 2. TABLES -----------------------------------------------------------
-- Users & roles screen
create table roles (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  sees_all    boolean not null default true,   -- false = only records assigned to the user
  is_system   boolean not null default false,  -- system roles cannot be deleted
  created_at  timestamptz not null default now()
);

create table role_permissions (
  role_id    uuid not null references roles(id) on delete cascade,
  module     app_module not null,
  can_view   boolean not null default false,
  can_create boolean not null default false,
  can_edit   boolean not null default false,
  can_delete boolean not null default false,
  primary key (role_id, module)
);

-- Employees screen (one row per Supabase auth user)
create table profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null default '',
  email          text,
  phone          text,
  job_title      text,
  role_id        uuid references roles(id),    -- null = no access
  status         user_status not null default 'invited',
  last_active_at timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on profiles (role_id);

-- Customers screen (buyers, tenants and property owners)
create table customers (
  id          uuid primary key default gen_random_uuid(),
  type        customer_type not null default 'buyer',
  full_name   text not null,
  phone       text,
  email       text,
  notes       text,
  assigned_to uuid references profiles(id) on delete set null,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on customers (phone);
create index on customers (assigned_to);

-- Properties screen
create table properties (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  listing_type  listing_type not null,
  property_type property_type not null,
  bhk           smallint check (bhk between 1 and 20),
  price         numeric(14,2) not null check (price > 0),   -- INR, rent is per month
  area_sqft     numeric(10,2) check (area_sqft > 0),
  locality      text not null,
  city          text not null default 'Bangalore',
  address       text,
  latitude      numeric(9,6),
  longitude     numeric(9,6),
  description   text,
  amenities     text[] not null default '{}',
  possession    possession_status,
  status        property_status not null default 'draft',
  owner_id      uuid references customers(id) on delete restrict,
  assigned_to   uuid references profiles(id) on delete set null,
  view_count    integer not null default 0,
  published_at  timestamptz,
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  search        tsvector generated always as (to_tsvector('simple',
                  coalesce(title,'')||' '||coalesce(locality,'')||' '||coalesce(address,''))) stored
);
create index on properties (status);
create index on properties (listing_type, property_type, locality);
create index on properties (price);
create index on properties (owner_id);
create index on properties using gin (search);

create table property_media (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references properties(id) on delete cascade,
  storage_path text not null,                  -- path inside the property-media bucket
  kind         text not null default 'photo' check (kind in ('photo','video','floorplan')),
  sort_order   integer not null default 0,
  is_cover     boolean not null default false,
  created_at   timestamptz not null default now()
);
create index on property_media (property_id, sort_order);
create unique index on property_media (property_id) where is_cover;

-- Verification screen: one row per required document, created automatically
create table property_documents (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references properties(id) on delete cascade,
  doc_type     doc_type not null,
  status       doc_status not null default 'missing',
  storage_path text,                           -- path inside the property-documents bucket
  expires_at   date,
  verified_by  uuid references profiles(id) on delete set null,
  verified_at  timestamptz,
  note         text,
  updated_at   timestamptz not null default now(),
  unique (property_id, doc_type)
);

-- Leads screen: the requirement lives on the lead and drives Matching AI
create table leads (
  id                   uuid primary key default gen_random_uuid(),
  customer_id          uuid not null references customers(id) on delete cascade,
  property_id          uuid references properties(id) on delete set null,  -- enquired property
  source               lead_source not null default 'other',
  stage                lead_stage not null default 'new',
  listing_type         listing_type not null default 'sale',
  property_type        property_type,
  bhk                  smallint,
  budget_min           numeric(14,2) check (budget_min >= 0),
  budget_max           numeric(14,2) check (budget_max >= 0),
  preferred_localities text[] not null default '{}',
  assigned_to          uuid references profiles(id) on delete set null,
  next_follow_up_at    timestamptz,
  notes                text,
  closed_at            timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (budget_max is null or budget_min is null or budget_max >= budget_min)
);
create index on leads (stage);
create index on leads (assigned_to, stage);
create index on leads (customer_id);
create index on leads (created_at);

create table lead_activities (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references leads(id) on delete cascade,
  kind       text not null check (kind in ('note','call','whatsapp','stage_change','visit')),
  body       text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on lead_activities (lead_id, created_at desc);

-- Appointments screen
create table appointments (
  id               uuid primary key default gen_random_uuid(),
  property_id      uuid not null references properties(id) on delete cascade,
  lead_id          uuid references leads(id) on delete set null,
  customer_id      uuid references customers(id) on delete set null,
  assigned_to      uuid references profiles(id) on delete set null,
  scheduled_at     timestamptz not null,
  duration_minutes integer not null default 45 check (duration_minutes between 5 and 480),
  ends_at          timestamptz not null,       -- maintained by trigger
  status           appointment_status not null default 'pending',
  notes            text,
  created_by       uuid references profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- an employee cannot have two live appointments at the same time
  constraint no_double_booking exclude using gist (
    assigned_to with =, tstzrange(scheduled_at, ends_at) with &&
  ) where (status in ('pending','confirmed'))
);
create index on appointments (scheduled_at);
create index on appointments (assigned_to, scheduled_at);

-- Matching AI screen
create table matches (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references leads(id) on delete cascade,
  property_id uuid not null references properties(id) on delete cascade,
  score       smallint not null check (score between 0 and 100),
  reasons     jsonb not null default '[]',
  status      match_status not null default 'suggested',
  computed_at timestamptz not null default now(),
  unique (lead_id, property_id)
);
create index on matches (lead_id, score desc);

-- Activity log screen (append only, written by triggers)
create table activity_log (
  id           bigint generated always as identity primary key,
  actor_id     uuid,
  module       app_module not null,
  action       text not null,                  -- insert | update | delete
  entity_table text not null,
  entity_id    uuid,
  changes      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index on activity_log (created_at desc);
create index on activity_log (actor_id, created_at desc);
create index on activity_log (module, created_at desc);

-- Settings screen
create table app_settings (
  key        text primary key,                 -- keys starting with "public." are shown on the website
  value      jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- 3. HELPERS ----------------------------------------------------------
-- Does the signed-in, active user have this permission? Used by every policy.
create function has_perm(m app_module, a text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case a when 'view'   then rp.can_view
                  when 'create' then rp.can_create
                  when 'edit'   then rp.can_edit
                  when 'delete' then rp.can_delete end
    from profiles p
    join role_permissions rp on rp.role_id = p.role_id and rp.module = m
    where p.id = auth.uid() and p.status = 'active'), false)
$$;

-- Can the signed-in user see every record, or only records assigned to them?
create function sees_all() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select r.sees_all from profiles p join roles r on r.id = p.role_id
    where p.id = auth.uid() and p.status = 'active'), false)
$$;

-- 4. TRIGGERS ---------------------------------------------------------
create function set_updated_at() returns trigger language plpgsql as $$
begin
  -- a view counter bump alone should not count as an edit
  if (to_jsonb(new) - 'view_count' - 'updated_at') = (to_jsonb(old) - 'view_count' - 'updated_at') then
    new.updated_at := old.updated_at;
  else
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger trg_updated before update on profiles           for each row execute function set_updated_at();
create trigger trg_updated before update on customers          for each row execute function set_updated_at();
create trigger trg_updated before update on properties         for each row execute function set_updated_at();
create trigger trg_updated before update on property_documents for each row execute function set_updated_at();
create trigger trg_updated before update on leads              for each row execute function set_updated_at();
create trigger trg_updated before update on appointments       for each row execute function set_updated_at();

-- A new Supabase auth user gets a profile with no role (so no access until an admin assigns one)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role_id)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          nullif(new.raw_user_meta_data->>'role_id','')::uuid);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Only users with edit access to Users & roles may change a role or status
create function guard_profile_update() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null
     and (new.role_id is distinct from old.role_id or new.status is distinct from old.status)
     and not has_perm('users_roles','edit') then
    raise exception 'Not allowed to change role or status' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_guard before update on profiles
  for each row execute function guard_profile_update();

create function protect_system_roles() returns trigger language plpgsql as $$
begin
  if old.is_system then raise exception 'System roles cannot be deleted' using errcode = '42501'; end if;
  return old;
end $$;
create trigger trg_protect before delete on roles
  for each row execute function protect_system_roles();

-- Every new property gets its checklist of required documents
create function seed_required_docs() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into property_documents (property_id, doc_type)
  select new.id, d from unnest(enum_range(null::doc_type)) d;
  return new;
end $$;
create trigger trg_seed_docs after insert on properties
  for each row execute function seed_required_docs();

-- A property can only go live once every document is verified
-- (security definer so the check sees every document, whatever the editor is allowed to view)
create function enforce_publish_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    if exists (select 1 from property_documents
               where property_id = new.id and status <> 'verified') then
      raise exception 'All required documents must be verified before publishing'
        using errcode = 'check_violation';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
create trigger trg_publish before update on properties
  for each row execute function enforce_publish_rules();

-- Appointment end time and verification timestamps
create function set_appointment_end() returns trigger language plpgsql as $$
begin
  new.ends_at := new.scheduled_at + make_interval(mins => new.duration_minutes);
  return new;
end $$;
create trigger trg_end before insert or update on appointments
  for each row execute function set_appointment_end();

create function stamp_document_verification() returns trigger language plpgsql as $$
begin
  if new.status = 'verified' and old.status is distinct from 'verified' then
    new.verified_by := auth.uid(); new.verified_at := now();
  end if;
  return new;
end $$;
create trigger trg_verify before update on property_documents
  for each row execute function stamp_document_verification();

-- Lead stage changes: stamp closed_at and write a timeline entry
create function lead_stage_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    new.closed_at := case when new.stage in ('closed_won','closed_lost') then now() end;
    insert into lead_activities (lead_id, kind, body, created_by)
    values (new.id, 'stage_change', old.stage || ' -> ' || new.stage, auth.uid());
  end if;
  return new;
end $$;
create trigger trg_stage before update on leads
  for each row execute function lead_stage_changed();

-- Audit trail: records who changed what. Argument 1 = module shown on the Activity log screen.
create function log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; d jsonb; r jsonb;
begin
  if tg_op = 'INSERT' then
    r := to_jsonb(new); d := r;
  elsif tg_op = 'UPDATE' then
    o := to_jsonb(old); n := to_jsonb(new); r := n;
    select coalesce(jsonb_object_agg(k, n->k), '{}') into d
      from jsonb_object_keys(n) k
      where k not in ('updated_at','view_count','last_active_at') and n->k is distinct from o->k;
    if d = '{}'::jsonb then return new; end if;
  else
    r := to_jsonb(old); d := r;
  end if;
  if not (r ? 'id') then d := d || jsonb_build_object('_row', r); end if;
  insert into activity_log (actor_id, module, action, entity_table, entity_id, changes)
  values (auth.uid(), tg_argv[0]::app_module, lower(tg_op), tg_table_name,
          nullif(r->>'id','')::uuid, d);
  return coalesce(new, old);
end $$;

create trigger audit after insert or update or delete on properties          for each row execute function log_activity('properties');
create trigger audit after insert or update or delete on property_documents  for each row execute function log_activity('verification');
create trigger audit after insert or update or delete on leads               for each row execute function log_activity('leads');
create trigger audit after insert or update or delete on appointments        for each row execute function log_activity('appointments');
create trigger audit after insert or update or delete on customers           for each row execute function log_activity('customers');
create trigger audit after insert or update or delete on profiles            for each row execute function log_activity('employees');
create trigger audit after insert or update or delete on roles               for each row execute function log_activity('users_roles');
create trigger audit after insert or update or delete on role_permissions    for each row execute function log_activity('users_roles');
create trigger audit after insert or update or delete on app_settings        for each row execute function log_activity('settings');

-- 5. BUSINESS LOGIC ---------------------------------------------------
-- Matching AI v1: transparent rule-based scoring out of 100
--   budget 40 (20 if up to 10% over) + area 30 + property type 15 + BHK 15.
-- Only live properties with the same listing type (sale/rent) are considered.
create function match_properties(p_lead uuid, p_limit int default 10)
returns table (property_id uuid, score int, reasons jsonb)
language sql stable as $$
  select x.id, (x.b + x.a + x.t + x.k)::int,
         to_jsonb(array_remove(array[
           case x.b when 40 then 'budget_fit' when 20 then 'slightly_over_budget' end,
           case when x.a = 30 then 'area_fit' end,
           case when x.t = 15 then 'type_fit' end,
           case when x.k = 15 then 'bhk_fit' end], null))
  from (
    select p.id,
      case when l.budget_max is null
                or p.price between coalesce(l.budget_min, 0) and l.budget_max then 40
           when p.price <= l.budget_max * 1.1 then 20 else 0 end as b,
      case when cardinality(l.preferred_localities) = 0
                or p.locality = any (l.preferred_localities) then 30 else 0 end as a,
      case when l.property_type is null or p.property_type = l.property_type then 15 else 0 end as t,
      case when l.bhk is null or p.bhk = l.bhk then 15 else 0 end as k
    from leads l
    join properties p on p.listing_type = l.listing_type and p.status = 'active'
    where l.id = p_lead) x
  where x.b + x.a + x.t + x.k >= 40
  order by 2 desc
  limit p_limit
$$;

-- Saves the current top matches for a lead; returns how many were stored
create function refresh_matches(p_lead uuid) returns integer
language plpgsql as $$
declare n integer;
begin
  insert into matches (lead_id, property_id, score, reasons)
  select p_lead, property_id, score, reasons from match_properties(p_lead)
  on conflict (lead_id, property_id)
  do update set score = excluded.score, reasons = excluded.reasons, computed_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- Dashboard KPI cards: current period vs the previous period of the same length
create function dashboard_summary(p_days int default 30) returns jsonb
language sql stable as $$
  with w as (select now() - make_interval(days => p_days)     as cur,
                    now() - make_interval(days => 2 * p_days) as prev)
  select jsonb_build_object(
    'properties', (select jsonb_build_object(
        'total',    count(*) filter (where status <> 'draft'),
        'current',  count(*) filter (where created_at >= w.cur),
        'previous', count(*) filter (where created_at >= w.prev and created_at < w.cur))
      from properties, w),
    'leads', (select jsonb_build_object(
        'total',    count(*),
        'current',  count(*) filter (where created_at >= w.cur),
        'previous', count(*) filter (where created_at >= w.prev and created_at < w.cur))
      from leads, w),
    'appointments', (select jsonb_build_object(
        'total',    count(*),
        'current',  count(*) filter (where scheduled_at >= w.cur and scheduled_at <= now()),
        'previous', count(*) filter (where scheduled_at >= w.prev and scheduled_at < w.cur))
      from appointments, w),
    'closed_deals', (select jsonb_build_object(
        'total',    count(*),
        'current',  count(*) filter (where closed_at >= w.cur),
        'previous', count(*) filter (where closed_at >= w.prev and closed_at < w.cur))
      from leads, w where stage = 'closed_won'))
$$;

-- Reports screen: leads by source and the sales funnel
create function report_overview(p_days int default 30) returns jsonb
language sql stable as $$
  with w as (select now() - make_interval(days => p_days) as cur)
  select jsonb_build_object(
    'by_source', coalesce((select jsonb_object_agg(source, n) from (
        select source, count(*) n from leads, w where created_at >= w.cur group by source) s), '{}'),
    'funnel', jsonb_build_object(
        'leads',        (select count(*) from leads, w where created_at >= w.cur),
        'appointments', (select count(*) from appointments, w where scheduled_at >= w.cur),
        'negotiation',  (select count(*) from leads where stage = 'negotiation'),
        'closed_won',   (select count(*) from leads, w where stage = 'closed_won' and closed_at >= w.cur)))
$$;

-- Verification queue: documents received vs required, per property
create view verification_queue with (security_invoker = true) as
select p.id as property_id, p.title, p.locality, p.status, p.owner_id, p.created_at,
       count(d.*) filter (where d.status in ('received','verified')) as docs_received,
       count(d.*)                                                       as docs_required
from properties p
join property_documents d on d.property_id = p.id
where p.status in ('draft','pending_verification','in_review')
group by p.id;

-- 6. ROW LEVEL SECURITY ----------------------------------------------
alter table roles              enable row level security;
alter table role_permissions   enable row level security;
alter table profiles           enable row level security;
alter table customers          enable row level security;
alter table properties         enable row level security;
alter table property_media     enable row level security;
alter table property_documents enable row level security;
alter table leads              enable row level security;
alter table lead_activities    enable row level security;
alter table appointments       enable row level security;
alter table matches            enable row level security;
alter table activity_log       enable row level security;
alter table app_settings       enable row level security;

-- Tables whose access depends only on a module permission
do $$
declare t record;
begin
  for t in select * from (values
      ('roles','users_roles'), ('role_permissions','users_roles'),
      ('customers','customers'), ('properties','properties'),
      ('property_media','properties'), ('property_documents','verification'),
      ('matches','matching'), ('lead_activities','leads'),
      ('app_settings','settings')) v(tbl, m)
  loop
    execute format('create policy %1$s_select on %1$s for select to authenticated using (has_perm(%2$L::app_module, ''view''))', t.tbl, t.m);
    execute format('create policy %1$s_insert on %1$s for insert to authenticated with check (has_perm(%2$L::app_module, ''create''))', t.tbl, t.m);
    execute format('create policy %1$s_update on %1$s for update to authenticated using (has_perm(%2$L::app_module, ''edit'')) with check (has_perm(%2$L::app_module, ''edit''))', t.tbl, t.m);
    execute format('create policy %1$s_delete on %1$s for delete to authenticated using (has_perm(%2$L::app_module, ''delete''))', t.tbl, t.m);
  end loop;
end $$;

-- Leads and appointments: roles with sees_all = false only see their own
create policy leads_select on leads for select to authenticated
  using (has_perm('leads','view') and (sees_all() or assigned_to = auth.uid()));
create policy leads_insert on leads for insert to authenticated
  with check (has_perm('leads','create'));
create policy leads_update on leads for update to authenticated
  using (has_perm('leads','edit') and (sees_all() or assigned_to = auth.uid()))
  with check (has_perm('leads','edit'));
create policy leads_delete on leads for delete to authenticated
  using (has_perm('leads','delete'));

create policy appts_select on appointments for select to authenticated
  using (has_perm('appointments','view') and (sees_all() or assigned_to = auth.uid()));
create policy appts_insert on appointments for insert to authenticated
  with check (has_perm('appointments','create'));
create policy appts_update on appointments for update to authenticated
  using (has_perm('appointments','edit') and (sees_all() or assigned_to = auth.uid()))
  with check (has_perm('appointments','edit'));
create policy appts_delete on appointments for delete to authenticated
  using (has_perm('appointments','delete'));

-- Profiles: you can see yourself and colleagues you work with; role/status edits are guarded by a trigger
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or has_perm('employees','view')
         or has_perm('leads','view') or has_perm('appointments','view'));
create policy profiles_update on profiles for update to authenticated
  using (id = auth.uid() or has_perm('employees','edit'))
  with check (id = auth.uid() or has_perm('employees','edit'));

-- Activity log is read only for staff; rows are written by triggers
create policy activity_select on activity_log for select to authenticated
  using (has_perm('activity_log','view'));

-- 7. PUBLIC WEBSITE VIEWS -------------------------------------------
-- The website reads only these views. They expose live listings and safe columns,
-- never owner details, documents or internal notes.
create view public_properties as
select p.id, p.title, p.listing_type, p.property_type, p.bhk, p.price, p.area_sqft,
       p.locality, p.city, p.description, p.amenities, p.possession, p.published_at,
       p.latitude, p.longitude,
       (select m.storage_path from property_media m where m.property_id = p.id
         order by m.is_cover desc, m.sort_order limit 1) as cover_path
from properties p where p.status = 'active';

create view public_property_media as
select m.property_id, m.storage_path, m.kind, m.sort_order
from property_media m join properties p on p.id = m.property_id and p.status = 'active';

create view public_company as
select key, value from app_settings where key like 'public.%';

grant select on public_properties, public_property_media, public_company to anon, authenticated;

create function track_property_view(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update properties set view_count = view_count + 1 where id = p_id and status = 'active'
$$;
grant execute on function track_property_view(uuid) to anon, authenticated;

-- 8. STORAGE ----------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('property-media', 'property-media', true),
  ('property-documents', 'property-documents', false)
on conflict (id) do nothing;

create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'property-media' and has_perm('properties','edit'));
create policy media_update on storage.objects for update to authenticated
  using (bucket_id = 'property-media' and has_perm('properties','edit'));
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'property-media' and has_perm('properties','edit'));

create policy docs_select on storage.objects for select to authenticated
  using (bucket_id = 'property-documents' and has_perm('verification','view'));
create policy docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'property-documents' and has_perm('verification','create'));
create policy docs_update on storage.objects for update to authenticated
  using (bucket_id = 'property-documents' and has_perm('verification','edit'));
create policy docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'property-documents' and has_perm('verification','delete'));
