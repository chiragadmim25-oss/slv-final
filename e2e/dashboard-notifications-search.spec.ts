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
const SCREENSHOT_DIR = process.env.PHASE8_SCREENSHOT_DIR ?? "";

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

test.describe("Phase 8: Dashboard, Notifications, and Search", () => {
  test.skip(!HAS_DEV_USERS, "Requires .env.test.local and .env.local with dev accounts");

  test("Dashboard KPIs equal direct database queries, refresh on date range, and hide Admin block from Field agent", async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const supabaseAdmin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await adminCtx.newPage();

    try {
      await signInAs(
        page,
        "admin@slv-dev.local",
        TEST_ENV.DEV_TEST_PASSWORD!,
        TEST_ENV.DEV_ADMIN_TOTP_SECRET!,
      );

      await expect(page.getByTestId("kpi-properties-total")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("admin-management-block")).toBeVisible();

      // Compare every KPI & admin counter against direct DB queries
      const [propsRes, leadsRes, apptsRes, dealsRes, usersRes, verifyRes, reqsRes] =
        await Promise.all([
          supabaseAdmin
            .from("properties")
            .select("id", { count: "exact", head: true })
            .neq("status", "draft"),
          supabaseAdmin.from("leads").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("appointments").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("deals").select("id", { count: "exact", head: true }),
          supabaseAdmin
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("status", "active")
            .not("role_id", "is", null),
          supabaseAdmin
            .from("properties")
            .select("id", { count: "exact", head: true })
            .in("status", ["draft", "pending_verification", "in_review"]),
          supabaseAdmin
            .from("access_requests")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
        ]);

      await expect(page.getByTestId("kpi-properties-total")).toHaveText(
        String(propsRes.count ?? 0),
      );
      await expect(page.getByTestId("kpi-leads-total")).toHaveText(String(leadsRes.count ?? 0));
      await expect(page.getByTestId("kpi-appointments-total")).toHaveText(
        String(apptsRes.count ?? 0),
      );
      await expect(page.getByTestId("kpi-deals-total")).toHaveText(String(dealsRes.count ?? 0));

      const apiRes = await page.request.get("/api/dashboard?days=30");
      expect(apiRes.status()).toBe(200);
      const apiJson = (await apiRes.json()) as {
        admin: {
          counters: {
            active_users: number;
            properties_to_verify: number;
            access_requests: number;
          };
        };
      };
      expect(apiJson.admin.counters.active_users).toBe(usersRes.count ?? 0);
      expect(apiJson.admin.counters.properties_to_verify).toBe(verifyRes.count ?? 0);
      expect(apiJson.admin.counters.access_requests).toBe(reqsRes.count ?? 0);

      // Date range change triggers ?range=7 and refreshes dashboard
      const dash7Promise = page.waitForResponse(
        (res) => res.url().includes("/api/dashboard?days=7") && res.status() === 200,
      );
      await page.getByLabel("Select date range").click();
      await page.getByRole("option", { name: "Last 7 days" }).click();
      await dash7Promise;
      await expect(page).toHaveURL(/range=7/);

      // Switch back to Last 30 days for clean screenshots (may come from TanStack Query cache)
      await page.getByLabel("Select date range").click();
      await page.getByRole("option", { name: "Last 30 days" }).click();
      await expect(page).toHaveURL(/range=30/);
      await page.waitForLoadState("networkidle");

      if (SCREENSHOT_DIR) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "dashboard-1440.png"),
          fullPage: true,
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(250);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "dashboard-390.png"),
          fullPage: true,
        });
      }
    } finally {
      await adminCtx.close();
    }

    // Field agent does NOT see Admin management block
    const agentCtx = await browser.newContext();
    const agentPage = await agentCtx.newPage();
    try {
      await signInAs(agentPage, "agent@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);
      await expect(agentPage.getByTestId("kpi-leads-total")).toBeVisible({ timeout: 15_000 });
      await expect(agentPage.getByTestId("admin-management-block")).toHaveCount(0);
    } finally {
      await agentCtx.close();
    }
  });

  test("Notification bell updates live via Supabase Realtime when a lead is created in another session", async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const supabaseAdmin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const { data: agentProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", "agent@slv-dev.local")
      .single();
    expect(agentProfile?.id).toBeTruthy();

    const agentCtx = await browser.newContext();
    const agentPage = await agentCtx.newPage();
    const salesCtx = await browser.newContext();
    const salesPage = await salesCtx.newPage();

    let createdLeadId: string | null = null;
    let createdCustomerId: string | null = null;

    try {
      await signInAs(agentPage, "agent@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);
      await expect(agentPage.getByTestId("notifications-bell")).toBeVisible();
      await agentPage.waitForTimeout(1000); // Allow Realtime channel subscription to settle

      const initialBadgeText =
        (await agentPage.getByTestId("notifications-unread-badge").count()) > 0
          ? await agentPage.getByTestId("notifications-unread-badge").innerText()
          : "0";
      const initialCount = Number.parseInt(initialBadgeText, 10) || 0;

      // Tab 2: Sales manager creates a lead assigned to Field agent
      await signInAs(salesPage, "sales@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);
      const uniquePhone = `+9198${String(Date.now()).slice(-8)}`;
      const createRes = await salesPage.request.post("/api/leads", {
        data: {
          new_customer: {
            full_name: `Realtime Lead ${Date.now()}`,
            phone: uniquePhone,
            type: "buyer",
          },
          source: "website",
          assigned_to: agentProfile!.id,
          requirement: {
            listing_type: "sale",
            property_type: "apartment",
            bhk: 3,
            budget_min: 8000000,
            budget_max: 12000000,
            preferred_localities: ["Jakkur"],
            possession: "ready",
          },
        },
      });
      expect(createRes.status()).toBe(201);
      const createdJson = (await createRes.json()) as {
        data: { id: string; customer_id: string };
      };
      createdLeadId = createdJson.data.id;
      createdCustomerId = createdJson.data.customer_id;

      // Tab 1 (Field agent) bell badge updates live without reload
      await expect(agentPage.getByTestId("notifications-unread-badge")).toHaveText(
        String(initialCount + 1),
        { timeout: 15_000 },
      );

      // Open dropdown and verify notification is listed, then mark read
      await agentPage.getByTestId("notifications-bell").click();
      await expect(agentPage.getByText(/New lead/i).first()).toBeVisible();
    } finally {
      await agentCtx.close();
      await salesCtx.close();
      if (createdLeadId) {
        await supabaseAdmin
          .from("notifications")
          .delete()
          .eq("entity_table", "leads")
          .eq("entity_id", createdLeadId);
        await supabaseAdmin.from("leads").delete().eq("id", createdLeadId);
      }
      if (createdCustomerId) {
        await supabaseAdmin.from("customers").delete().eq("id", createdCustomerId);
      }
    }
  });

  test("Global search (Ctrl+K) returns visible records and supports keyboard navigation", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await signInAs(page, "sales@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);
      await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible({
        timeout: 15_000,
      });

      await page.keyboard.press("Control+k");
      const searchInput = page.getByLabel("Global search query");
      await expect(searchInput).toBeVisible();

      await searchInput.fill("Yelahanka");
      const firstOption = page.getByRole("option").first();
      await expect(firstOption).toBeVisible({ timeout: 10_000 });

      await searchInput.press("Enter");
      await expect(page).toHaveURL(/\/(properties|leads|customers)/, { timeout: 10_000 });
    } finally {
      await ctx.close();
    }
  });
});
