-- =====================================================================
-- SLV Properties: 0009_self_role_and_permissions_read.sql
-- Allows any active authenticated user to read their OWN assigned role
-- and their OWN role_permissions rows so the app can load their
-- permission grid without granting users_roles:view to non-admins.
-- =====================================================================

create or replace function my_role_id() returns uuid
language sql stable security definer set search_path = public as $$
  select role_id from profiles where id = auth.uid() and status = 'active'
$$;

revoke execute on function my_role_id() from public, anon;
grant execute on function my_role_id() to authenticated, service_role;

drop policy if exists roles_select on roles;
create policy roles_select on roles for select to authenticated
  using (has_perm('users_roles', 'view') or id = my_role_id());

drop policy if exists role_permissions_select on role_permissions;
create policy role_permissions_select on role_permissions for select to authenticated
  using (has_perm('users_roles', 'view') or role_id = my_role_id());
