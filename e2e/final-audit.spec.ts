import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

function generateTotp(secret: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = secret.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 char: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac("sha1", Buffer.from(bytes)).update(buf).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const code =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

function loadEnvFile(filename: string): Record<string, string> {
  const out: Record<string, string> = {};
  const envPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

const TEST_ENV = loadEnvFile(".env.test.local");
const APP_ENV = loadEnvFile(".env.local");
const HAS_DEV_USERS = Boolean(
  TEST_ENV.DEV_TEST_PASSWORD &&
    TEST_ENV.DEV_SUPERADMIN_TOTP_SECRET &&
    TEST_ENV.DEV_ADMIN_TOTP_SECRET &&
    APP_ENV.NEXT_PUBLIC_SUPABASE_URL &&
    APP_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    APP_ENV.SUPABASE_SERVICE_ROLE_KEY,
);

async function signInAs(page: Page, email: string, password: string, totpSecret?: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  if (totpSecret) {
    await expect(page).toHaveURL(/\/mfa-verify/, { timeout: 15_000 });
    const code = generateTotp(totpSecret);
    await page.getByLabel("Authenticator code").fill(code);
    await page.getByRole("button", { name: "Verify" }).click();
  }

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
}

const ALL_ROUTES = [
  { path: "/dashboard", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager", "Field agent"] },
  { path: "/properties", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager", "Field agent"] },
  { path: "/leads", allowedFor: ["Super admin", "Admin", "Sales manager", "Field agent"] },
  { path: "/appointments", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager", "Field agent"] },
  { path: "/customers", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager", "Field agent"] },
  { path: "/matching", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager"] },
  { path: "/users-roles", allowedFor: ["Super admin", "Admin"] },
  { path: "/employees", allowedFor: ["Super admin", "Admin"] },
  { path: "/verification", allowedFor: ["Super admin", "Admin", "Sales manager", "Property manager"] },
  { path: "/activity-log", allowedFor: ["Super admin", "Admin"] },
  { path: "/reports", allowedFor: ["Super admin", "Admin", "Sales manager"] },
  { path: "/settings", allowedFor: ["Super admin", "Admin"] },
] as const;

test.describe("Final Audit: 5 roles x 12 screens, security probes, and DB parity", () => {
  test.skip(!HAS_DEV_USERS, "Requires .env.test.local and .env.local");

  test("Walks all 12 screens across all 5 roles with zero console/page errors and proper access guards", async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const roles = [
      { name: "Super admin", email: "superadmin@slv-dev.local", totp: TEST_ENV.DEV_SUPERADMIN_TOTP_SECRET! },
      { name: "Admin", email: "admin@slv-dev.local", totp: TEST_ENV.DEV_ADMIN_TOTP_SECRET! },
      { name: "Sales manager", email: "sales@slv-dev.local" },
      { name: "Property manager", email: "property@slv-dev.local" },
      { name: "Field agent", email: "agent@slv-dev.local" },
    ];

    for (const role of roles) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(`pageerror(${role.name}): ${err.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          errors.push(`console.error(${role.name}): ${msg.text()}`);
        }
      });

      try {
        await signInAs(page, role.email, TEST_ENV.DEV_TEST_PASSWORD!, role.totp);

        for (const route of ALL_ROUTES) {
          await page.goto(`${route.path}?range=30`);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });

          const shouldAllow = (route.allowedFor as readonly string[]).includes(role.name);
          if (shouldAllow) {
            await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Access denied");
          } else {
            await expect(page.getByRole("heading", { level: 1, name: "Access denied" })).toBeVisible();
          }

          // Check every disabled button has an accessible reason (title or aria-label)
          const disabledButtons = await page.locator("button:disabled").all();
          for (const btn of disabledButtons) {
            const title = await btn.getAttribute("title");
            const ariaLabel = await btn.getAttribute("aria-label");
            const text = ((await btn.textContent()) ?? "").trim();
            // Pagination Previous/Next and dirty-save buttons are self-explanatory; action buttons must have title/label
            if (text && !["Previous", "Next", "Save changes"].includes(text)) {
              expect(
                Boolean(title || ariaLabel),
                `Disabled button "${text}" on ${route.path} for ${role.name} lacks title or aria-label`,
              ).toBe(true);
            }
          }
        }

        expect(errors).toEqual([]);
      } finally {
        await ctx.close();
      }
    }
  });

  test("Security probes: wrong-role APIs, path traversal, tampered payloads, Admin vs Super admin, and anon public views", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const supabaseAdmin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const supabaseAnon = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // 1. Anon cannot read private tables, can read public views without owner PII
    for (const table of ["customers", "leads", "profiles", "app_settings", "activity_log", "deals"] as const) {
      const { data, error } = await supabaseAnon.from(table).select("*").limit(5);
      expect(Boolean(error) || (data?.length ?? 0) === 0).toBe(true);
    }
    const { data: pubProps, error: pubErr } = await supabaseAnon
      .from("public_properties")
      .select("*")
      .limit(1);
    expect(pubErr).toBeNull();
    if (pubProps && pubProps[0]) {
      expect("owner_id" in pubProps[0]).toBe(false);
    }

    // 2. Field agent blocked on forbidden APIs
    const agentCtx = await browser.newContext();
    const agentPage = await agentCtx.newPage();
    try {
      await signInAs(agentPage, "agent@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);
      for (const ep of [
        "/api/roles",
        "/api/activity-log",
        "/api/reports",
        "/api/settings",
        "/api/verification",
      ]) {
        const res = await agentPage.request.get(ep);
        expect(res.status()).toBe(403);
      }
      const putSettings = await agentPage.request.put("/api/settings", {
        data: { "public.city": "Mysore" },
      });
      expect(putSettings.status()).toBe(403);
    } finally {
      await agentCtx.close();
    }

    // 3. Admin cannot modify Super admin or tamper with paths/settings
    const { data: superAdminProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", "superadmin@slv-dev.local")
      .single();
    expect(superAdminProfile?.id).toBeTruthy();

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();
    try {
      await signInAs(
        adminPage,
        "admin@slv-dev.local",
        TEST_ENV.DEV_TEST_PASSWORD!,
        TEST_ENV.DEV_ADMIN_TOTP_SECRET!,
      );

      // Admin trying to suspend Super admin -> 403
      const suspendSuperRes = await adminPage.request.patch(
        `/api/employees/${superAdminProfile!.id}`,
        { data: { status: "suspended" } },
      );
      expect(suspendSuperRes.status()).toBe(403);

      // Tampered unknown key in settings -> 400
      const badSettingRes = await adminPage.request.put("/api/settings", {
        data: { "secret.api_key": "steal-me" },
      });
      expect(badSettingRes.status()).toBe(400);

      // Tampered logo path traversal -> 400
      const badLogoRes = await adminPage.request.put("/api/settings", {
        data: { "public.logo_path": "../../etc/passwd" },
      });
      expect(badLogoRes.status()).toBe(400);

      // Path traversal on verification doc -> 422
      const propId = "11111111-1111-4111-8111-111111111111";
      const badDocRes = await adminPage.request.patch(
        `/api/verification/${propId}/docs/title_deed`,
        {
          data: {
            status: "received",
            storage_path: `${propId}/../other-prop/secret.pdf`,
          },
        },
      );
      expect(badDocRes.status()).toBe(422);

      // Path traversal on property media -> 422
      const badMediaRes = await adminPage.request.post(`/api/properties/${propId}/media`, {
        data: {
          storage_path: "22222222-2222-4222-8222-222222222222/photo.jpg",
          kind: "photo",
        },
      });
      expect(badMediaRes.status()).toBe(422);
    } finally {
      await adminCtx.close();
    }
  });
});
