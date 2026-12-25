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
    TEST_ENV.DEV_ADMIN_TOTP_SECRET &&
    APP_ENV.NEXT_PUBLIC_SUPABASE_URL &&
    APP_ENV.SUPABASE_SERVICE_ROLE_KEY,
);
const SCREENSHOT_DIR = process.env.PHASE7_SCREENSHOT_DIR ?? "";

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

test.describe("Phase 7: Admin modules (Verification, Users & roles, Employees)", () => {
  test.skip(!HAS_DEV_USERS, "Requires .env.test.local and .env.local with dev accounts");

  test("Admin updates Sales manager permission grid and Sales manager sees the effect immediately", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const password = TEST_ENV.DEV_TEST_PASSWORD!;
    const adminTotp = TEST_ENV.DEV_ADMIN_TOTP_SECRET!;

    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();

    try {
      await signInAs(adminPage, "admin@slv-dev.local", password, adminTotp);
      await adminPage.goto("/users-roles");
      await expect(adminPage.getByRole("heading", { name: "Users & roles" })).toBeVisible();

      // Select Sales manager role
      await adminPage.getByRole("option", { name: /Sales manager/i }).click();

      const activityViewSwitch = adminPage.getByRole("switch", {
        name: "Activity log View",
      });
      await expect(activityViewSwitch).toBeVisible();
      const wasChecked = (await activityViewSwitch.getAttribute("aria-checked")) === "true";

      if (!wasChecked) {
        await activityViewSwitch.click();
        await expect(activityViewSwitch).toHaveAttribute("aria-checked", "true");
        await adminPage.getByRole("button", { name: "Save changes" }).click();
        await expect(adminPage.getByText(/Permissions saved/i)).toBeVisible({
          timeout: 10_000,
        });
      }

      // Now sign in as Sales manager in a fresh context and confirm Activity log is visible
      const salesCtx = await browser.newContext();
      const salesPage = await salesCtx.newPage();
      try {
        await signInAs(salesPage, "sales@slv-dev.local", password);
        await expect(salesPage.locator("aside").getByText("Activity log")).toBeVisible();
      } finally {
        await salesCtx.close();
      }
    } finally {
      // Always restore Sales manager's Activity log View = false so auth-and-roles stays green
      try {
        await adminPage.goto("/users-roles");
        await adminPage.getByRole("option", { name: /Sales manager/i }).click();
        const sw = adminPage.getByRole("switch", { name: "Activity log View" });
        if ((await sw.getAttribute("aria-checked")) === "true") {
          await sw.click();
          await adminPage.getByRole("button", { name: "Save changes" }).click();
          await expect(adminPage.getByText(/Permissions saved/i)).toBeVisible({
            timeout: 10_000,
          });
        }
      } finally {
        await adminCtx.close();
      }
    }
  });

  test("Invited user is activated on first sign-in", async ({ browser }) => {
    const supabaseAdmin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const { data: agentRole, error: roleErr } = await supabaseAdmin
      .from("roles")
      .select("id")
      .eq("name", "Field agent")
      .single();
    expect(roleErr).toBeNull();
    expect(agentRole?.id).toBeTruthy();

    const tempEmail = `invited-e2e-${Date.now()}@slv-dev.local`;
    const tempPassword = TEST_ENV.DEV_TEST_PASSWORD!;
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: tempEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { full_name: "Invited E2E User" },
    });
    expect(createErr).toBeNull();
    const userId = created.user?.id;
    expect(userId).toBeTruthy();

    const ctx = await browser.newContext();
    const page = await ctx.newPage();

    try {
      await supabaseAdmin
        .from("profiles")
        .update({
          full_name: "Invited E2E User",
          role_id: agentRole!.id,
          status: "invited",
          job_title: "Field agent",
        })
        .eq("id", userId!);

      await signInAs(page, tempEmail, tempPassword);
      await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible({
        timeout: 15_000,
      });

      const { data: updatedProfile } = await supabaseAdmin
        .from("profiles")
        .select("status")
        .eq("id", userId!)
        .single();
      expect(updatedProfile?.status).toBe("active");
    } finally {
      await ctx.close();
      if (userId) {
        await supabaseAdmin.from("profiles").delete().eq("id", userId);
        await supabaseAdmin.auth.admin.deleteUser(userId);
      }
    }
  });

  test("Lower role (Field agent) is blocked from forbidden admin APIs with 403", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await signInAs(page, "agent@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);

      const rolesRes = await page.request.get("/api/roles");
      expect(rolesRes.status()).toBe(403);

      const inviteRes = await page.request.post("/api/employees/invite", {
        data: {
          email: "unauth-test@slv-dev.local",
          full_name: "Blocked User",
          role_id: "11111111-1111-4111-8111-111111111111",
        },
      });
      expect(inviteRes.status()).toBe(403);

      const rulesRes = await page.request.put("/api/verification/rules", {
        data: {
          property_type: "plot",
          rules: [{ doc_type: "title_deed", label: "Title deed", is_required: true }],
        },
      });
      expect(rulesRes.status()).toBe(403);
    } finally {
      await ctx.close();
    }
  });

  test("Verification, Users & roles, and Employees render at 1440px and 390px", async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await adminCtx.newPage();

    try {
      await signInAs(
        page,
        "admin@slv-dev.local",
        TEST_ENV.DEV_TEST_PASSWORD!,
        TEST_ENV.DEV_ADMIN_TOTP_SECRET!,
      );

      const routes = [
        { path: "/verification", name: "verification", heading: "Verification" },
        { path: "/users-roles", name: "users-roles", heading: "Users & roles" },
        { path: "/employees", name: "employees", heading: "Employees" },
      ];

      for (const route of routes) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(route.path);
        await expect(page.getByRole("heading", { name: route.heading })).toBeVisible();
        await page.waitForLoadState("networkidle");
        if (SCREENSHOT_DIR) {
          fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${route.name}-1440.png`),
            fullPage: true,
          });
        }

        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(200);
        if (SCREENSHOT_DIR) {
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${route.name}-390.png`),
            fullPage: true,
          });
        }
      }
    } finally {
      await adminCtx.close();
    }
  });
});
