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
const SCREENSHOT_DIR = process.env.PHASE9_SCREENSHOT_DIR ?? "";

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

test.describe("Phase 9: Activity log, Reports, and Settings", () => {
  test.skip(!HAS_DEV_USERS, "Requires .env.test.local and .env.local with dev accounts");

  test("Settings notification toggle stops new_lead notifications, logs to Activity log, and Reports CSV exports cleanly", async ({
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

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    let createdLeadId: string | null = null;
    let createdCustomerId: string | null = null;

    try {
      await signInAs(
        page,
        "admin@slv-dev.local",
        TEST_ENV.DEV_TEST_PASSWORD!,
        TEST_ENV.DEV_ADMIN_TOTP_SECRET!,
      );

      // 1. Settings: Billing is hidden, turn off New lead alerts
      await page.goto("/settings");
      await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("button", { name: "Billing" })).toHaveCount(0);

      const newLeadSwitch = page.getByRole("switch", { name: "New lead alerts" });
      await expect(newLeadSwitch).toBeVisible({ timeout: 15_000 });
      if ((await newLeadSwitch.getAttribute("aria-checked")) === "true") {
        await newLeadSwitch.click();
      }
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Settings saved")).toBeVisible({ timeout: 10_000 });

      // 2. Create a lead while New lead alerts is OFF -> verify NO notification is created
      const uniquePhone = `+9197${String(Date.now()).slice(-8)}`;
      const leadRes = await page.request.post("/api/leads", {
        data: {
          new_customer: {
            full_name: `Silent Lead ${Date.now()}`,
            phone: uniquePhone,
            type: "buyer",
          },
          source: "website",
          assigned_to: agentProfile!.id,
          requirement: {
            listing_type: "sale",
            property_type: "apartment",
            bhk: 2,
            budget_min: 6000000,
            budget_max: 9000000,
            preferred_localities: ["Yelahanka"],
            possession: "ready",
          },
        },
      });
      expect(leadRes.status()).toBe(201);
      const leadJson = (await leadRes.json()) as { data: { id: string; customer_id: string } };
      createdLeadId = leadJson.data.id;
      createdCustomerId = leadJson.data.customer_id;

      const { data: notifRows } = await supabaseAdmin
        .from("notifications")
        .select("id")
        .eq("entity_table", "leads")
        .eq("entity_id", createdLeadId);
      expect(notifRows?.length ?? 0).toBe(0);

      // 3. Activity log: shows the settings update entry
      await page.goto("/activity-log");
      await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText(/notify\.new_lead/i).first()).toBeVisible({ timeout: 10_000 });

      // 4. Reports: Overview + CSV export
      await page.goto("/reports");
      await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("Leads by source")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("Sales funnel")).toBeVisible({ timeout: 15_000 });

      const csvRes = await page.request.get("/api/reports?days=30&tab=overview&export=csv");
      expect(csvRes.status()).toBe(200);
      expect(csvRes.headers()["content-type"]).toContain("text/csv");
      const csvText = await csvRes.text();
      expect(csvText).toContain("Total leads");
      expect(csvText).toContain("Funnel: Leads");

      // Screenshots at 1440px and 390px
      if (SCREENSHOT_DIR) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        for (const route of [
          { path: "/activity-log", name: "activity-log", heading: "Activity log" },
          { path: "/reports", name: "reports", heading: "Reports" },
          { path: "/settings", name: "settings", heading: "Settings" },
        ]) {
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.goto(route.path);
          await expect(page.getByRole("heading", { name: route.heading })).toBeVisible();
          await page.waitForLoadState("networkidle");
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${route.name}-1440.png`),
            fullPage: true,
          });

          await page.setViewportSize({ width: 390, height: 844 });
          await page.waitForTimeout(200);
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${route.name}-390.png`),
            fullPage: true,
          });
        }
      }
    } finally {
      // Restore notify.new_lead = true and clean up test lead/customer
      await supabaseAdmin
        .from("app_settings")
        .upsert({ key: "notify.new_lead", value: true }, { onConflict: "key" });
      if (createdLeadId) {
        await supabaseAdmin.from("leads").delete().eq("id", createdLeadId);
      }
      if (createdCustomerId) {
        await supabaseAdmin.from("customers").delete().eq("id", createdCustomerId);
      }
      await ctx.close();
    }
  });
});
