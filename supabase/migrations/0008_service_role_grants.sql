-- =====================================================================
-- SLV Properties: 0008_service_role_grants.sql
-- Ensures `service_role` has full table/sequence/routine grants in
-- schema `public` on Supabase Postgres (for server-side admin routes
-- and dev provisioning scripts).
-- =====================================================================

grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
