-- =====================================================================
-- SLV Properties: 0007_authenticated_table_grants.sql
-- Ensures `authenticated` has explicit table-level DML grants on
-- RLS-protected tables in Supabase Postgres (where default privileges
-- only granted REFERENCES/TRIGGER/TRUNCATE), while revoking TRUNCATE
-- from client roles and keeping restricted tables read/update-only.
-- =====================================================================

-- Defense-in-depth: never allow client roles to TRUNCATE any public table/view
revoke truncate on all tables in schema public from anon, authenticated;
revoke all on verification_queue, employee_performance, customer_overview from anon;

-- Full CRUD gated by Row Level Security
grant select, insert, update, delete on
  roles,
  role_permissions,
  profiles,
  customers,
  properties,
  property_media,
  required_documents,
  property_documents,
  leads,
  lead_activities,
  deals,
  appointments,
  matches,
  access_requests,
  app_settings
to authenticated;

-- Read-only tables (writes via triggers or SECURITY DEFINER RPCs only)
grant select on attendance, activity_log to authenticated;

-- Notifications: users can only read and mark-read their own rows
grant select, update on notifications to authenticated;
