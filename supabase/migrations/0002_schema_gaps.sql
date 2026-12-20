-- =====================================================================
-- SLV Properties: 0002_schema_gaps.sql
-- Adds missing enum value, columns, tables, and indexes identified
-- during review of 0001_init.sql. Never edit applied migrations.
-- =====================================================================

-- 1. Property status: add 'rejected' (used in Verification screen)
--    Referenced only in later migrations so PostgreSQL commits the enum value first.
alter type property_status add value if not exists 'rejected';

-- 2. Leads: possession preference (ready / under_construction)
alter table leads
  add column if not exists possession possession_status;

-- 3. Lead activities: explicit structured stage columns for reliable funnel history
alter table lead_activities
  add column if not exists from_stage lead_stage,
  add column if not exists to_stage lead_stage;

create index if not exists idx_lead_activities_stage_history
  on lead_activities (lead_id, to_stage, created_at desc)
  where kind = 'stage_change';

-- 4. Properties: sold_at timestamp (maintained automatically when status -> sold/rented)
alter table properties
  add column if not exists sold_at timestamptz;

create index if not exists idx_properties_sold_at
  on properties (sold_at)
  where sold_at is not null;

-- 5. Activity log: human-readable snapshot label captured at change time
alter table activity_log
  add column if not exists label text;

-- 6. Deals table: created automatically when a lead is closed as won
create table if not exists deals (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null unique references leads(id) on delete restrict,
  property_id uuid references properties(id) on delete set null,
  customer_id uuid references customers(id) on delete set null,
  assigned_to uuid references profiles(id) on delete set null,
  final_price numeric(14,2) check (final_price is null or final_price > 0), -- INR
  commission  numeric(14,2) check (commission is null or commission >= 0),  -- INR
  closed_at   timestamptz not null default now(),
  notes       text,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_deals_closed_at on deals (closed_at desc);
create index if not exists idx_deals_assigned_to on deals (assigned_to);
create index if not exists idx_deals_property_id on deals (property_id);

-- 7. Required documents per property type (drives verification checklist & publish gate)
create table if not exists required_documents (
  property_type property_type not null,
  doc_type      doc_type not null,
  is_required   boolean not null default true,
  sort_order    smallint not null default 0,
  primary key (property_type, doc_type)
);

-- Default Bangalore verification checklist per property type
insert into required_documents (property_type, doc_type, is_required, sort_order) values
  -- Apartment: all 6 required
  ('apartment','title_deed',true,1),
  ('apartment','tax_receipt',true,2),
  ('apartment','encumbrance_certificate',true,3),
  ('apartment','approved_plan',true,4),
  ('apartment','owner_id_proof',true,5),
  ('apartment','sale_agreement',true,6),
  -- Villa: all 6 required
  ('villa','title_deed',true,1),
  ('villa','tax_receipt',true,2),
  ('villa','encumbrance_certificate',true,3),
  ('villa','approved_plan',true,4),
  ('villa','owner_id_proof',true,5),
  ('villa','sale_agreement',true,6),
  -- House: all 6 required
  ('house','title_deed',true,1),
  ('house','tax_receipt',true,2),
  ('house','encumbrance_certificate',true,3),
  ('house','approved_plan',true,4),
  ('house','owner_id_proof',true,5),
  ('house','sale_agreement',true,6),
  -- Commercial: all 6 required
  ('commercial','title_deed',true,1),
  ('commercial','tax_receipt',true,2),
  ('commercial','encumbrance_certificate',true,3),
  ('commercial','approved_plan',true,4),
  ('commercial','owner_id_proof',true,5),
  ('commercial','sale_agreement',true,6),
  -- Plot: 5 required, building approved_plan optional by default
  ('plot','title_deed',true,1),
  ('plot','tax_receipt',true,2),
  ('plot','encumbrance_certificate',true,3),
  ('plot','approved_plan',false,4),
  ('plot','owner_id_proof',true,5),
  ('plot','sale_agreement',true,6)
on conflict (property_type, doc_type) do nothing;

-- 8. Attendance table (staff cannot write directly; use check_in() / check_out())
create table if not exists attendance (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references profiles(id) on delete cascade,
  work_date      date not null default ((now() at time zone 'Asia/Kolkata')::date),
  checked_in_at  timestamptz,
  checked_out_at timestamptz,
  status         text not null default 'present'
                 check (status in ('present','on_leave','absent')),
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, work_date),
  check (checked_out_at is null or checked_in_at is null or checked_out_at >= checked_in_at)
);
create index if not exists idx_attendance_work_date on attendance (work_date desc);

-- 9. Notifications table (users can only read and mark-read their own)
create table if not exists notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  kind         text not null
               check (kind in ('new_lead','appointment_assigned','verification','access_request','system')),
  title        text not null,
  body         text,
  entity_table text,
  entity_id    uuid,
  is_read      boolean not null default false,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists idx_notifications_user_unread
  on notifications (user_id, is_read, created_at desc);

-- 10. Access requests table (Admin management strip on Dashboard)
create table if not exists access_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  module      app_module not null,
  reason      text not null check (char_length(trim(reason)) > 0),
  status      text not null default 'pending'
              check (status in ('pending','approved','rejected')),
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_access_requests_status
  on access_requests (status, created_at desc);
create index if not exists idx_access_requests_user
  on access_requests (user_id);

-- Keep updated_at current on new tables
create trigger trg_updated before update on deals
  for each row execute function set_updated_at();
create trigger trg_updated before update on attendance
  for each row execute function set_updated_at();
create trigger trg_updated before update on access_requests
  for each row execute function set_updated_at();
