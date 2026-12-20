# SLV Properties — Database Architecture & Rules

PostgreSQL (Supabase) schema backing both the internal admin dashboard and the public website. **Security is enforced inside Postgres via Row Level Security (RLS), triggers, and constraints** so bugs in application code cannot expose or corrupt data.

## Migrations (forward-only)

| File | Purpose |
|---|---|
| `supabase/migrations/0001_init.sql` | Unmodified baseline copied from `reference/backend/supabase/migrations/0001_init.sql`. |
| `supabase/migrations/0002_schema_gaps.sql` | Adds `'rejected'` property status, `leads.possession`, `lead_activities.from_stage/to_stage`, `properties.sold_at`, `activity_log.label`, `deals`, `required_documents` (seeded per property type), `attendance`, `notifications`, and `access_requests`. |
| `supabase/migrations/0003_security_fixes_and_triggers.sql` | Security hardening & triggers: fixes `handle_new_user()`, self-role protection, `sold_at`, publish gate using `required_documents`, auto `deals` creation on `closed_won`, `{ old, new }` + `label` audit log with immutability trigger, notification triggers, strict RLS across all tables, and `REVOKE ALL` from `anon`. |
| `supabase/migrations/0004_functions_views_storage.sql` | RPC functions, `security_invoker` views, storage bucket size/MIME limits & public read policy, and explicit `EXECUTE` grants/revokes. |
| `supabase/migrations/0005_khata_doc_type.sql` | Adds `'khata_certificate'` to the `doc_type` enum in its own transaction. |
| `supabase/migrations/0006_plot_and_khata_rules.sql` | Adds editable `required_documents.label`, makes `approved_plan` **required** for `plot` with label `"Approved layout / conversion order"`, and adds `"Khata certificate"` (`is_required = false`) for all 5 property types. |
| `supabase/migrations/0007_authenticated_table_grants.sql` | Grants explicit `SELECT/INSERT/UPDATE/DELETE` (or `SELECT`/`UPDATE` for `attendance`, `activity_log`, `notifications`) to `authenticated` on RLS-protected tables and revokes `TRUNCATE` from `anon`/`authenticated`. |
| `supabase/migrations/0008_service_role_grants.sql` | Grants full `public` schema table/sequence/function privileges to `service_role` on Supabase Postgres. |
| `supabase/migrations/0009_self_role_and_permissions_read.sql` | Allows active users to read their own assigned `roles` and `role_permissions` rows via `my_role_id()` without granting `users_roles:view`. |

## Seeds

- `supabase/seed.sql` — Roles (`Super admin`, `Admin`, `Sales manager`, `Property manager`, `Field agent`), permission matrix, and base `app_settings` (safe for new environments; no fake business data).
- `supabase/seed.dev.sql` — **DEV ONLY.** Fictional Bangalore sample data matching `reference/dashboard-design.pdf` (employees, owners/buyers/tenants, 7 properties across statuses, 8 leads across stages, stage history, 1 deal, 5 appointments this week, computed matches, today's attendance, 1 pending access request).

## Draft Review: Bugs & Security Issues Fixed

1. **Privilege escalation in `handle_new_user()`** — Draft read `role_id` directly from user-modifiable `raw_user_meta_data`. Fixed in `0003` so new users always start with `role_id = NULL` and `status = 'invited'`.
2. **Self role/status change** — Draft allowed a user with `users_roles:edit` to modify their own role or status. Fixed in `guard_profile_update()` so no user can ever change their own `role_id` or `status`.
3. **Cross-agent leak on `lead_activities` & `matches`** — Draft only checked module permissions, not parent lead ownership. Fixed in `0003` so field agents (`sees_all = false`) only see/edit timeline notes and matches belonging to their own leads.
4. **Missing `sees_all()` check in `leads`/`appointments` `WITH CHECK` & `DELETE`** — Tightened so field agents cannot reassign leads/appointments away or delete others' rows.
5. **Over-broad `profiles_select`** — Draft allowed field agents to read all colleague profiles. Tightened in `0003`.
6. **0-row publish gate bypass** — Draft `enforce_publish_rules()` returned `false` (allowing publish) if a property had zero rows in `property_documents`. Fixed in `0003` to left-join `required_documents` per `property_type` and require every required doc row to exist and be `'verified'`.
7. **`activity_log` lacked old values, label, and immutability trigger** — Upgraded in `0003` to store `{ field: { old, new } }`, a readable `label` snapshot, and added a `BEFORE UPDATE OR DELETE` trigger blocking mutations even outside RLS.
8. **Storage buckets lacked size & MIME limits** — Added 10 MB (`property-media`) and 15 MB (`property-documents`) limits, MIME allow-lists, and explicit public `SELECT` policy for `property-media`.
9. **Default Postgres `EXECUTE` grants** — Revoked `EXECUTE` from `PUBLIC, anon` on internal/admin RPCs (`dashboard_summary`, `dashboard_series`, `report_overview`, `refresh_matches`, `match_properties`, `schedule_visit`, `set_role_permissions`, `global_search`, `check_in`, `check_out`, `attendance_summary`); only `track_property_view(uuid)` stays public.
10. **Funnel accuracy & `deals` table** — Draft `report_overview()` counted only leads *currently* in `negotiation`. Fixed using `lead_activities` (`from_stage`/`to_stage`) history plus a dedicated `deals` table auto-populated when a lead closes as `closed_won`.
11. **`refresh_matches()` stale rows & `possession`** — Added `leads.possession` to scoring (budget 35, area 25, type 15, BHK 15, possession 10) and pruned stale `suggested` rows on refresh.

## Entity Relationships

```mermaid
erDiagram
  roles ||--o{ role_permissions : defines
  roles ||--o{ profiles : assigned_to
  profiles ||--o{ attendance : logs
  profiles ||--o{ notifications : receives
  profiles ||--o{ access_requests : submits
  customers ||--o{ properties : owns
  customers ||--o{ leads : creates
  properties ||--o{ property_media : has
  properties ||--o{ property_documents : requires
  required_documents ||--o{ property_documents : templates
  leads ||--o{ lead_activities : tracks
  leads ||--o{ matches : ranks
  properties ||--o{ matches : candidate
  leads ||--o| deals : closes_into
  properties ||--o{ deals : sold_in
  properties ||--o{ appointments : visited_at
  leads ||--o{ appointments : scheduled_for
```

## Key Tables

| Table | Access Pattern |
|---|---|
| `roles`, `role_permissions` | Managed via `users_roles` permission; system roles cannot be deleted. |
| `profiles` | One row per `auth.users` row; new users start with `role_id = NULL` (zero access). |
| `customers` | Buyers, tenants, and property owners. |
| `properties` | Listings (`draft`, `pending_verification`, `in_review`, `active`, `on_hold`, `sold`, `rented`, `rejected`). `sold_at` auto-maintained. |
| `required_documents` | Per-`property_type` checklist with editable `label` and `is_required` flag. Default: 6 required docs across all types (for `plot`, `approved_plan` is required and labeled `"Approved layout / conversion order"`). `khata_certificate` (`"Khata certificate"`) is optional by default for all types. Editable in Verification rules; final list subject to legal review. |
| `property_documents` | Verification checklist rows auto-seeded on property insert. |
| `property_media` | Paths inside public `property-media` bucket; one cover per property. |
| `leads` | Requirements including `possession`, budget, locality, BHK, stage. |
| `lead_activities` | Timeline + structured `from_stage`/`to_stage` history. |
| `deals` | Auto-created on `closed_won` (lead, property, customer, assignee, `final_price`, `commission`, `closed_at`). |
| `appointments` | `EXCLUDE USING GIST` prevents overlapping `pending`/`confirmed` visits per employee. |
| `matches` | Cached transparent match scores (`0–100`) and reason codes. |
| `attendance` | Read-only for staff directly; write only via `check_in()` / `check_out()`. |
| `notifications` | Users can only read and mark-read their own rows (`is_read`/`read_at`). |
| `access_requests` | Users submit requests for themselves; admins cannot approve their own request. |
| `activity_log` | Strictly append-only audit log with `label` and `{ old, new }` diffs. |
| `app_settings` | Key/value config; `public.*` keys exposed via `public_company`. |

## Views

- `verification_queue` (`security_invoker`) — active verification queue with `docs_verified`, `docs_received`, `docs_missing`, `docs_required`, `owner_name`.
- `employee_performance` (`security_invoker`) — per-employee active leads, visits, closed deals, conversion %, and today's attendance (`Asia/Kolkata`).
- `customer_overview` (`security_invoker`) — customer directory joined with open lead count and latest open lead.
- `public_properties`, `public_property_media`, `public_company` — public website views (`anon` + `authenticated`), live `active` listings only, zero owner details.

## RPC Functions

- `check_in(p_notes?)` / `check_out(p_notes?)` — staff attendance mutations in `Asia/Kolkata`.
- `attendance_summary(p_date?)` — team attendance counts (`employees:view` required).
- `match_properties(p_lead, p_limit?)` / `refresh_matches(p_lead)` — rule-based scoring including `possession`.
- `schedule_visit(p_match, p_scheduled_at, p_assigned_to?, p_duration_minutes?, p_notes?)` — creates visit, enforces double-booking block, updates match & lead stage, logs timeline entry.
- `set_role_permissions(p_role_id, p_grid)` — atomic permission matrix update (`users_roles:edit`, blocks Super admin lockout).
- `global_search(p_query, p_limit?)` — RLS-respecting search across properties, leads, customers, and employees.
- `dashboard_summary(p_days?)` — KPI totals (current vs previous period) + deals value + admin strip counts.
- `dashboard_series(p_days?)` — zero-filled daily rows (`day`, `leads`, `appointments`, `deals`) in `Asia/Kolkata`.
- `report_overview(p_days?)` — source breakdown, stage-history funnel, conversion rate, revenue.
- `track_property_view(p_id)` — public view counter increment for `active` listings only.

## Storage Buckets

| Bucket | Visibility | Size Limit | Allowed MIME Types |
|---|---|---|---|
| `property-media` | Public | 10 MB | `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `application/pdf` |
| `property-documents` | Private | 15 MB | `application/pdf`, `image/jpeg`, `image/png`, `image/webp` |

## How to Run the Database Tests

The test suite lives at [supabase/tests/01_security_and_rules.sql](../supabase/tests/01_security_and_rules.sql). It runs inside a single transaction ending in `ROLLBACK`, so it leaves **no test rows** behind.

> **Prerequisite:** Never run `supabase db reset` or `supabase/seed.dev.sql` against a production project. Use local Supabase or a dedicated hosted **dev** project only.

### Option A: Local Supabase (Docker + Supabase CLI)

1. Install Docker Desktop and the Supabase CLI (`supabase`).
2. Start local Supabase from the project root:
   ```bash
   supabase start
   ```
3. Apply all migrations (`0001`–`0006`) and the production-safe base seed (`supabase/seed.sql`) cleanly from scratch:
   ```bash
   supabase db reset
   ```
4. Run the test suite against Supabase's local Postgres (`127.0.0.1:54322`):
   ```bash
   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
     -v ON_ERROR_STOP=1 \
     -f supabase/tests/01_security_and_rules.sql
   ```
   Confirm the output ends with:
   ```text
   ALL 18 DATABASE TEST GROUPS PASSED
   ROLLBACK
   ```
5. *(Optional, dev only)* Load realistic sample data matching the design:
   ```bash
   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
     -v ON_ERROR_STOP=1 \
     -f supabase/seed.dev.sql
   ```
6. Regenerate exact TypeScript types directly from Supabase's live schema:
   ```bash
   supabase gen types typescript --local > src/lib/database.types.ts
   ```

### Option B: Hosted Supabase **Dev** Project

1. Link your CLI to your dedicated **dev** project (find the ref in Dashboard → Project Settings → General):
   ```bash
   supabase link --project-ref <DEV_PROJECT_REF>
   ```
2. Push all numbered migrations (`0001`–`0006`):
   ```bash
   supabase db push
   ```
3. If this is a brand-new empty dev database, run the base roles/permissions/settings seed **once**:
   ```bash
   psql "<DEV_DB_CONNECTION_STRING>" -v ON_ERROR_STOP=1 -f supabase/seed.sql
   ```
   *(Get `<DEV_DB_CONNECTION_STRING>` from Dashboard → Connect → Direct connection / Session pooler. Do not commit it or paste it into chat.)*
4. Run the database test suite (rolls back all test fixtures automatically):
   ```bash
   psql "<DEV_DB_CONNECTION_STRING>" \
     -v ON_ERROR_STOP=1 \
     -f supabase/tests/01_security_and_rules.sql
   ```
   If you see `ERROR:` or a non-zero exit code, stop and share the failing line. A green run prints all 18 `PASS` summaries followed by `ROLLBACK`.
5. *(Optional, dev project only)* Load sample data:
   ```bash
   psql "<DEV_DB_CONNECTION_STRING>" -v ON_ERROR_STOP=1 -f supabase/seed.dev.sql
   ```
6. Regenerate TypeScript types from the linked dev project:
   ```bash
   supabase gen types typescript --linked > src/lib/database.types.ts
   ```

### Notes for Verification on Hosted Supabase
- Running `01_security_and_rules.sql` on Supabase requires a connection string with privileges to execute `SET LOCAL ROLE anon` / `SET LOCAL ROLE authenticated` and insert temporary rows into `auth.users` (the standard `postgres` DB connection string from Supabase Dashboard has this).
- On Windows PowerShell, wrap the connection string in double quotes and use a single line or backtick `` ` `` line continuation instead of `\`.
- If you previously created `seed.sql` rows on a hosted dev project, **do not re-run `seed.sql`** without resetting, or `roles.name` unique constraints will stop it safely.
- **No Phase 3 work begins** until these tests pass on Supabase's own Postgres.
