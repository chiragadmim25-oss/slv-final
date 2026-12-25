# SLV Properties — Final Security & Engineering Audit Report

**Date:** 2026-12-20  
**Scope:** Full-stack audit across all 12 internal screens × 5 roles (`Super admin`, `Admin`, `Sales manager`, `Property manager`, `Field agent`), public website routes, API routes, Supabase RLS/views/triggers, client bundle, database number parity, and visual parity against `reference/dashboard-design.pdf`.

---

## 1. Executive Summary

- **Critical findings:** 0 open
- **High findings:** 4 found and **fixed** (each covered by automated regression tests)
- **Medium findings:** 3 (2 UI tooltip gaps fixed; 1 architectural note for production scaling)
- **Low findings:** 2 (minor visual polish / mobile tab wrapping notes)
- **Client bundle secret scan:** `SUPABASE_SERVICE_ROLE_KEY` does not appear anywhere in `.next/static` or client components; `src/lib/supabase/admin.ts` enforces `import "server-only"`.
- **Fake data scan:** Zero fake/sample data in `src/` production code (`Sample data` badges were removed when screens were wired to live Supabase data).
- **Database parity:** Dashboard KPIs, Admin management counters, and Reports deal/revenue figures match direct Supabase Postgres queries.

---

## 2. Findings Ranked by Severity

### High (All Fixed & Tested)

1. **[HIGH — FIXED] Missing `ModuleAccessGuard` on 5 protected module pages (`/leads`, `/matching`, `/appointments`, `/customers`, `/properties`)**
   - **Risk:** Although sidebar links were hidden and Supabase RLS/APIs blocked unauthorized data access, a user typing `/leads` as `Property manager` or `/matching` as `Field agent` saw an empty workspace shell instead of the `Access denied` page.
   - **Fix:** Wrapped `/leads`, `/matching`, `/appointments`, `/customers`, and `/properties` in `ModuleAccessGuard` (`src/components/auth/permission-gate.tsx`), matching `/verification`, `/users-roles`, `/employees`, `/activity-log`, `/reports`, and `/settings`.
   - **Verification:** `e2e/final-audit.spec.ts` walks all 12 routes across all 5 roles and asserts `Access denied` on every forbidden route.

2. **[HIGH — FIXED] Verification document `storage_path` lacked traversal character checks**
   - **Risk:** `PATCH /api/verification/[propertyId]/docs/[docType]` checked `.startsWith("${propertyId}/")` but did not reject `..`, `\`, or unsafe characters, and `GET .../view` did not re-validate `storage_path` before creating a 60s signed URL.
   - **Fix:** Enforced strict `^[a-zA-Z0-9._-]+$` suffix validation without `..` or `\` in `src/app/api/verification/[propertyId]/docs/[docType]/route.ts` and `view/route.ts`.
   - **Verification:** `e2e/final-audit.spec.ts` sends `${propId}/../other-prop/secret.pdf` and asserts HTTP `422`.

3. **[HIGH — FIXED] `Admin` could modify or suspend a `Super admin` via `PATCH /api/employees/[id]`**
   - **Risk:** `PATCH /api/employees/[id]` blocked assigning the `Super admin` role unless the caller was `Super admin`, but did not block an `Admin` from suspending or editing an existing `Super admin` user (when >1 Super admin exists).
   - **Fix:** Added a server-side check in `src/app/api/employees/[id]/route.ts` returning `403` whenever a non-`Super admin` attempts to modify a user whose current role is `Super admin`.
   - **Verification:** `e2e/final-audit.spec.ts` tests `Admin` attempting `PATCH /api/employees/<superadminId>` (`status: "suspended"`) and asserts HTTP `403`.

4. **[HIGH — FIXED] `public.logo_path` in `PUT /api/settings` allowed arbitrary path strings**
   - **Risk:** `updateSettingsSchema` accepted any string up to 300 characters for `public.logo_path`, which is later used to construct a public Storage URL.
   - **Fix:** Restricted `public.logo_path` in `src/lib/validators/phase9.ts` to `""`, `null`, or `^branding\/[a-zA-Z0-9._-]+$`.
   - **Verification:** Unit test in `src/lib/__tests__/phase9.test.ts` and E2E probe in `e2e/final-audit.spec.ts` (`PUT /api/settings` with `../../etc/passwd` -> HTTP `400`).

---

### Medium

5. **[MEDIUM — FIXED] Disabled action buttons on `/matching` and `/verification` lacked tooltip reasons**
   - **Finding:** `Run matching` (when no lead is selected) and `Verify` / `Reject` / `Approve` / `Request documents` (for `Sales manager` with view-only verification) had `disabled` without a `title` attribute.
   - **Fix:** Added descriptive `title` attributes in `src/components/matching/matching-view.tsx` and `src/components/verification/verification-view.tsx`.
   - **Verification:** `e2e/final-audit.spec.ts` asserts every disabled action button across all 60 role-screen visits has a `title` or `aria-label`.

6. **[MEDIUM — OPEN / ARCHITECTURAL] In-memory IP rate limiter on public forms**
   - **Finding:** `src/lib/rate-limit.ts` uses an in-memory `Map`, which resets per serverless instance on Vercel.
   - **Mitigation:** Pair with `TURNSTILE_SECRET_KEY` (already wired in `/api/public/enquiry` and `/api/public/list-property`) and/or Upstash Redis before high-volume ad campaigns.

7. **[MEDIUM — OPEN / ENV] Third-party provider credentials unset in local environment**
   - **Finding:** `WHATSAPP_API_TOKEN`, `WHATSAPP_WEBHOOK_SECRET`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, and `SENTRY_DSN` are placeholders in `.env.example` and unset in `.env.local`.
   - **Mitigation:** Configure production secrets in Vercel Environment Variables per `docs/deployment.md` before launch.

---

### Low

8. **[LOW — OPEN] Reports 5-tab bar horizontal overhang at `390px` mobile width**
   - **Finding:** On `/reports` at `390px`, the 5-item `TabsList` slightly overhangs the right edge of the glass container; adding `flex-wrap` or horizontal scroll on mobile would tighten it.

9. **[LOW — INFO] `vitest.config.ts` CommonJS/ESM loader warning**
   - **Finding:** Vitest prints an informational notice about ESM syntax in `vitest.config.ts`; all 40 unit tests pass.

---

## 3. Visual Comparison vs. `reference/dashboard-design.pdf`

All 12 screens were compared at `1440px` and `390px` against `reference/dashboard-design.pdf`:
- **Consistent across all screens:** Lavender glass frame, `#4A4AE0` indigo primary actions, `#1B2540` / `#4A5578` typography, `Inter` font, `22px` card radius, green/amber/red/indigo status badges, collapsed mobile drawer below `1000px`.
- **Intentional differences from PDF:**
  - `Sample data` pill badges in the PDF headers are omitted because all screens run on live Supabase data.
  - `Billing` item in Settings left nav is intentionally hidden per Phase 9 scope.
  - `Matching AI` includes a `"Rule-based"` badge and `"How is this scored?"` popover per Phase 6 transparency rules.

---

## 4. Verification Summary

- `npm.cmd run typecheck`: Passed
- `npm.cmd run lint`: Passed (0 errors)
- `npm.cmd test` (Vitest): 11 files, 40 tests passed
- `npm.cmd run build`: Passed (50 routes)
- `npm.cmd run test:e2e` (Playwright): All 28 E2E tests passed (including `e2e/final-audit.spec.ts`)
- Lighthouse (production `next start` on `/`): Performance **98**, Accessibility **100**, Best Practices **100**, SEO **91**
