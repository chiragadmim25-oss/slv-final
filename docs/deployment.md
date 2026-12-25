# SLV Properties — Deployment Guide (Vercel + Supabase Mumbai)

## 1. Architecture & Regions

- **Web / API**: Vercel (Next.js App Router), Region **Mumbai (`bom1`)** so SSR and API routes sit close to Bangalore users and the database.
- **Database / Auth / Storage / Realtime**: Supabase Postgres in **Mumbai (`ap-south-1`)**.
- **Public website vs. Internal dashboard**:
  - Public pages (`/`, `/listings`, `/listings/[id]`, `/list-property`, `/contact`) read only `public_properties`, `public_property_media`, and `public_company`.
  - All `/dashboard`, `/properties`, `/leads`, `/appointments`, `/customers`, `/matching`, `/verification`, `/users-roles`, `/employees`, `/activity-log`, `/reports`, `/settings` routes require an authenticated session and role permission.

## 2. Environment Variables

Configure these in **Vercel Project Settings -> Environment Variables** (separate values for Preview/Staging and Production):

| Variable | Scope | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Never prefix with `NEXT_PUBLIC_`. Used only in server routes (`invite`, `upload-url`, `webhooks`, `public/enquiry`). |
| `CRON_SECRET` | **Server only** | Bearer token for `POST /api/cron/appointment-reminders`. |
| `TURNSTILE_SECRET_KEY` | **Server only** | Cloudflare Turnstile secret for public enquiry & listing spam protection. |
| `WHATSAPP_API_TOKEN` | **Server only** | Meta WhatsApp Cloud API permanent token. |
| `WHATSAPP_PHONE_NUMBER_ID` | **Server only** | Meta WhatsApp phone number ID. |
| `WHATSAPP_WEBHOOK_SECRET` | **Server only** | App secret used to verify `x-hub-signature-256` on `/api/webhooks/whatsapp`. |
| `WHATSAPP_VERIFY_TOKEN` | **Server only** | Token used during Meta webhook `GET` challenge. |
| `RESEND_API_KEY` | **Server only** | Resend API key for invites & digest emails. |
| `EMAIL_FROM` | **Server only** | Verified sender address, e.g. `SLV Properties <noreply@slvproperties.in>`. |
| `SENTRY_DSN` | **Server only** | Optional Sentry DSN for `reportServerError()`. |

## 3. Database Migrations & Seed Order

Never edit an already-applied migration. Always run numbered migrations `0001` through `0014` in order, then `supabase/seed.sql`:

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

- **Production**: Do **NOT** run `supabase/seed.dev.sql` or `scripts/create-dev-users.mjs` against production.
- **Promote first Super admin** in production via SQL Editor after creating their account in Supabase Auth:
  ```sql
  update profiles
     set role_id = (select id from roles where name = 'Super admin'),
         status = 'active'
   where email = 'founder@slvproperties.in';
  ```

## 4. Backups & Monitoring

- **Point-in-Time Recovery (PITR)**: Enable Supabase PITR (Pro plan) in `ap-south-1` for daily snapshots + WAL recovery.
- **Weekly logical export**: Schedule `pg_dump --schema=public --no-owner` to encrypted object storage.
- **Health check**: Monitor `GET /api/health` (returns HTTP `200` with `{ ok: true, status: "healthy" }`, or `503` if DB is unreachable).
- **Cron job**: Configure Vercel Cron (`*/15 * * * *`) to `POST /api/cron/appointment-reminders` with `Authorization: Bearer $CRON_SECRET`.

## 5. Staging vs. Production

- Create two Supabase projects: `slv-staging` (`ap-south-1`) and `slv-prod` (`ap-south-1`).
- Map Vercel **Preview** deployments to `slv-staging` and **Production** (`main` branch) to `slv-prod`.
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `psql ... -f supabase/tests/01_security_and_rules.sql` in CI before promoting to production.

## 6. Launch Checklist

- [ ] Migrations `0001`–`0014` and `supabase/seed.sql` applied on `slv-prod`
- [ ] Database security tests (`supabase/tests/01_security_and_rules.sql`) pass on staging
- [ ] `security.require_2fa_admins` is `true` and Super admin / Admin accounts have MFA enrolled
- [ ] `TURNSTILE_SECRET_KEY` and `CRON_SECRET` set in Vercel Production
- [ ] WhatsApp webhook URL (`https://<domain>/api/webhooks/whatsapp`) verified with `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_WEBHOOK_SECRET`
- [ ] `GET /api/health` returns `200`
- [ ] PITR backups enabled in Supabase Dashboard
