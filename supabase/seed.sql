-- =====================================================================
-- SLV Properties: starting roles, permissions and settings.
-- Contains no fake business data. Safe to run once on a new project.
-- =====================================================================

insert into roles (name, description, sees_all, is_system) values
  ('Super admin',      'Full access, including users and settings',      true,  true),
  ('Admin',            'Runs the business; cannot delete users or roles', true,  true),
  ('Sales manager',    'Leads, customers and appointments',               true,  false),
  ('Property manager', 'Listings, documents and verification',            true,  false),
  ('Field agent',      'Own appointments and assigned leads only',        false, false);

-- Permission matrix. Columns: role, module, view, create, edit, delete
with m(role, module, v, c, e, d) as (values
  -- Sales manager
  ('Sales manager','properties',   true,  true,  true,  false),
  ('Sales manager','leads',        true,  true,  true,  true),
  ('Sales manager','appointments', true,  true,  true,  false),
  ('Sales manager','customers',    true,  true,  true,  false),
  ('Sales manager','matching',     true,  true,  true,  false),
  ('Sales manager','verification', true,  false, false, false),
  ('Sales manager','reports',      true,  false, false, false),
  -- Property manager
  ('Property manager','properties',   true, true,  true,  true),
  ('Property manager','verification', true, true,  true,  false),
  ('Property manager','customers',    true, true,  true,  false),
  ('Property manager','appointments', true, false, false, false),
  ('Property manager','matching',     true, false, false, false),
  -- Field agent
  ('Field agent','appointments', true, false, true,  false),
  ('Field agent','properties',   true, false, false, false),
  ('Field agent','leads',        true, false, true,  false),
  ('Field agent','customers',    true, false, false, false)
)
insert into role_permissions (role_id, module, can_view, can_create, can_edit, can_delete)
select r.id, m.module::app_module, m.v, m.c, m.e, m.d
from m join roles r on r.name = m.role;

-- Super admin: everything. Admin: everything except deleting users and roles.
insert into role_permissions (role_id, module, can_view, can_create, can_edit, can_delete)
select r.id, mod, true, true, true,
       not (r.name = 'Admin' and mod = 'users_roles')
from roles r, unnest(enum_range(null::app_module)) mod
where r.name in ('Super admin', 'Admin');

insert into app_settings (key, value) values
  ('public.company_name',               '"SLV Properties"'),
  ('public.city',                       '"Bangalore"'),
  ('notify.new_lead',                   'true'),
  ('notify.appointment_reminder',       'true'),
  ('notify.daily_summary',              'false'),
  ('security.require_2fa_admins',       'true'),
  ('security.session_timeout_minutes',  '30');

-- Seeding is not user activity, so start the audit trail empty.
truncate activity_log;

-- After creating YOUR first user in Supabase Auth, make yourself Super admin:
--   update profiles
--      set role_id = (select id from roles where name = 'Super admin'), status = 'active'
--    where email = 'you@example.com';
