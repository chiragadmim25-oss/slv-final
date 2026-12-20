# SLV Properties: backend

One PostgreSQL database (Supabase) behind two apps: the admin dashboard and the public website.
**Security lives in the database**, so a mistake in the app code cannot leak data.

```
 Public website ──► public_* views (live listings only, no owner data)
        │            POST /api/public/enquiries (validated, service role)
        ▼
 Next.js API routes (Zod validation, one consistent error format)
        │  signed-in user's session
        ▼
 Supabase: Auth ─ PostgreSQL + Row Level Security ─ Storage
```

## Screen → data

| Dashboard screen | Tables / functions |
|---|---|
| Dashboard | `dashboard_summary(days)`, `appointments`, `properties` |
| Properties | `properties`, `property_media`, bucket `property-media` |
| Leads | `leads`, `lead_activities` (timeline is written automatically) |
| Appointments | `appointments` (double booking is blocked by the database) |
| Customers | `customers` (buyers, tenants, owners) |
| Matching AI | `match_properties(lead)`, `refresh_matches(lead)`, `matches` |
| Users & roles | `roles`, `role_permissions` (the permission grid) |
| Employees | `profiles` |
| Verification | `property_documents`, `verification_queue`, bucket `property-documents` |
| Activity log | `activity_log` (filled by triggers, read only) |
| Reports | `report_overview(days)` |
| Settings | `app_settings` |

## Rules the database enforces
- **Permissions per role and module** (view / create / edit / delete), checked in every policy through `has_perm()`.
- **Field agents** (`sees_all = false`) only see leads and appointments assigned to them.
- A new user has **no access** until an admin assigns a role. Nobody can change their own role or status.
- A property can only go **live when all 6 documents are verified**; the checklist is created automatically.
- An employee cannot be **double booked**. System roles cannot be deleted.
- Every change to properties, documents, leads, appointments, customers, employees, roles, permissions and settings is written to the **activity log** with the user and the fields changed.
- The website can read **only** `public_properties`, `public_property_media` and `public_company`.

## Setup
1. Create a Supabase project, then `supabase link --project-ref <ref>`.
2. `supabase db push`, then run `supabase/seed.sql` (SQL editor or `psql`). It creates the 5 roles and their permissions.
3. In Supabase Auth, create your own user. Then run the `update profiles ...` statement at the bottom of `seed.sql` to make yourself Super admin.
4. Copy `.env.example` to `.env.local` and fill it in.
5. In your Next.js project (path alias `@/*` → `src/*`): `npm i @supabase/ssr @supabase/supabase-js zod server-only`, then copy `src/` across.
6. Optional: `supabase gen types typescript --linked > src/lib/database.types.ts` for typed queries.

Invite an employee: Supabase Auth invite with `{"full_name": "...", "role_id": "<uuid>"}` as user metadata; their profile is created automatically.

## API routes included
| Route | Purpose |
|---|---|
| `GET /api/properties` | Search, filter, paginate (Properties screen) |
| `POST /api/properties` | Create a draft listing |
| `POST /api/leads/:id/matches` | Recompute and return ranked matches |
| `GET /api/dashboard?days=30` | KPI cards (current vs previous period) |
| `POST /api/public/enquiries` | Website enquiry form, creates customer and lead |

These five show the pattern. The other screens follow it: validate with Zod, query with the user's session client, let row level security decide, return errors through `fail()`.

## What was tested
The migration and seed were run on PostgreSQL 16 (with stand-ins for Supabase's `auth` and `storage`), and 14 scenarios were checked: role permissions, field-agent scoping, publish rule, double booking, matching scores, stage timeline, privilege escalation, empty-role user, audit log visibility, dashboard and report functions, public views. This turned up and fixed two bugs. The API code passes `tsc --strict` with Next 16, Zod 4 and supabase-js 2. **Not tested:** the routes against a live Supabase project, and Supabase Storage policies (stubbed).

## Before going live
- Add **rate limiting** and a CAPTCHA to `/api/public/enquiries`.
- Turn on **MFA** for admin accounts (`security.require_2fa_admins` is stored, but must be enforced in the app).
- Add notifications (WhatsApp, email), follow-up reminders and document-expiry alerts.
- Matching is a transparent rule-based score (budget 40, area 30, type 15, BHK 15). Upgrade it later if you want smarter ranking.
- Write automated tests for the API routes, and set up backups (Supabase point-in-time recovery).
- Missing routes: update and delete for properties, leads and appointments, document upload, user invites, reports and settings endpoints.
