# SLV Properties — Development Test Accounts

> **DEV ONLY.** Never run `scripts/create-dev-users.mjs` against a production Supabase project.

## Setup

1. Ensure `.env.local` contains:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only key from Supabase Dashboard → Project Settings → API)
2. Ensure migrations (`0001`–`0007`) and `supabase/seed.sql` have been applied so all 5 roles exist in `public.roles`.
3. Run the dev-user provisioning script:
   ```bash
   node scripts/create-dev-users.mjs
   ```
   You can override the default password by setting `DEV_TEST_PASSWORD` in your environment before running the script.

## Provisioned Accounts

Default password (unless `DEV_TEST_PASSWORD` is set): `SlvDev@2026!`

| Role | Email | Visible Sidebar Items | Notes |
|---|---|---|---|
| **Super admin** | `superadmin@slv-dev.local` | All 12 items (Workspace + Administration) | MFA required when `security.require_2fa_admins` is `true` |
| **Admin** | `admin@slv-dev.local` | All 12 items (cannot delete users/roles) | MFA required when `security.require_2fa_admins` is `true` |
| **Sales manager** | `sales@slv-dev.local` | Dashboard, Properties, Leads, Appointments, Customers, Matching AI, Verification, Reports | No Users & roles, Employees, Activity log, or Settings |
| **Property manager** | `property@slv-dev.local` | Dashboard, Properties, Appointments, Customers, Matching AI, Verification | No Leads, Users & roles, Employees, Activity log, Reports, or Settings |
| **Field agent** | `agent@slv-dev.local` | Dashboard, Properties, Leads, Appointments, Customers | No Matching AI or Administration section |

## Two-Factor Authentication (MFA) in Dev

- When `security.require_2fa_admins` is `true` (default in `supabase/seed.sql`), `Super admin` and `Admin` accounts must complete TOTP enrollment/verification before accessing `/dashboard`.
- `scripts/create-dev-users.mjs` enrolls a TOTP factor for `superadmin@slv-dev.local` and `admin@slv-dev.local` and writes their base32 secrets to `.env.test.local` (gitignored via `.env*.local`) so Playwright E2E tests can generate valid 6-digit codes automatically.
- To test the `/mfa-enroll` QR flow manually, delete the user's TOTP factor in Supabase Auth or sign in as a newly promoted admin without an existing factor.
