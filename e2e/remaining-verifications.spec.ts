import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

function loadEnv(filename: string): Record<string, string> {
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

const TEST_ENV = loadEnv(".env.test.local");
const APP_ENV = loadEnv(".env.local");
const HAS_ENV = Boolean(
  TEST_ENV.DEV_TEST_PASSWORD &&
    APP_ENV.NEXT_PUBLIC_SUPABASE_URL &&
    APP_ENV.SUPABASE_SERVICE_ROLE_KEY,
);

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_ENV.DEV_TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

test.describe("Remaining local verifications", () => {
  test.skip(!HAS_ENV, "Requires .env.local and .env.test.local.");

  test("optimistic drag rolls back with toast when server refuses PATCH /api/leads/[id]", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, "sales@slv-dev.local");

    const suffix = String(Date.now()).slice(-7);
    const createRes = await page.request.post("/api/leads", {
      data: {
        new_customer: {
          type: "buyer",
          full_name: `Rollback Lead ${suffix}`,
          phone: `+91986${suffix}`,
        },
        source: "website",
        listing_type: "sale",
        property_type: "apartment",
        bhk: 2,
        budget_max: 8_000_000,
      },
    });
    expect(createRes.status()).toBe(201);
    const { data: created } = (await createRes.json()) as { data: { id: string } };
    const leadId = created.id;

    try {
      await page.goto("/leads?range=30");
      const cardTestId = `lead-card-${leadId}`;
      const newCol = page.getByTestId("pipeline-col-new");
      await expect(newCol.getByTestId(cardTestId)).toBeVisible();

      // Intercept PATCH and return 403
      await page.route(`**/api/leads/${leadId}`, async (route) => {
        if (route.request().method() === "PATCH") {
          await route.fulfill({
            status: 403,
            contentType: "application/json",
            body: JSON.stringify({ error: "Simulated server refusal" }),
          });
          return;
        }
        await route.continue();
      });

      const card = page.getByTestId(cardTestId);
      const contactedCol = page.getByTestId("pipeline-col-contacted");
      const cardBox = await card.boundingBox();
      const colBox = await contactedCol.boundingBox();
      if (!cardBox || !colBox) throw new Error("Missing bounding boxes");

      await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(colBox.x + colBox.width / 2, colBox.y + 80, { steps: 10 });
      await page.mouse.up();

      // Error toast shown & card rolls back to New column
      await expect(page.getByText("Simulated server refusal")).toBeVisible({ timeout: 10_000 });
      await expect(newCol.getByTestId(cardTestId)).toBeVisible();
      await expect(contactedCol.getByTestId(cardTestId)).toHaveCount(0);
    } finally {
      await page.unroute(`**/api/leads/${leadId}`);
      await page.request.delete(`/api/leads/${leadId}`);
    }
  });

  test("public property view counter filters bots and throttles repeat visits via cookie", async ({
    playwright,
    baseURL,
  }) => {
    const admin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const { data: prop, error: propErr } = await admin
      .from("properties")
      .insert({
        title: `View Test Apt ${Date.now()}`,
        listing_type: "sale",
        property_type: "apartment",
        bhk: 2,
        price: 7_500_000,
        locality: "Yelahanka",
        status: "draft",
      })
      .select("id")
      .single();
    if (propErr) throw propErr;

    await admin.from("property_documents").update({ status: "verified" }).eq("property_id", prop.id);
    await admin.from("properties").update({ status: "active" }).eq("id", prop.id);

    const ctx = await playwright.request.newContext({ baseURL });
    try {
      // 1. Bot UA is filtered
      const botRes = await ctx.post(`/api/public/properties/${prop.id}/view`, {
        headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
      });
      expect(botRes.ok()).toBe(true);
      expect(await botRes.json()).toEqual({ counted: false, reason: "bot_filtered" });

      // 2. Normal browser UA counts once and sets slv_vp cookie
      const humanUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
      const firstRes = await ctx.post(`/api/public/properties/${prop.id}/view`, {
        headers: { "User-Agent": humanUa },
      });
      expect(firstRes.ok()).toBe(true);
      expect(await firstRes.json()).toEqual({ counted: true });

      // 3. Repeat visit in same cookie jar is throttled
      const repeatRes = await ctx.post(`/api/public/properties/${prop.id}/view`, {
        headers: { "User-Agent": humanUa },
      });
      expect(repeatRes.ok()).toBe(true);
      expect(await repeatRes.json()).toEqual({ counted: false, reason: "already_counted" });

      const { data: updated } = await admin
        .from("properties")
        .select("view_count")
        .eq("id", prop.id)
        .single();
      expect(updated?.view_count).toBe(1);
    } finally {
      await ctx.dispose();
      await admin.from("properties").delete().eq("id", prop.id);
    }
  });

  test("appointment reminders cron endpoint requires auth and notifies ~1h before visit", async ({
    request,
  }) => {
    const admin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // Unauthorized call returns 401
    const unauthRes = await request.post("/api/cron/appointment-reminders");
    expect(unauthRes.status()).toBe(401);

    const { data: salesProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", "sales@slv-dev.local")
      .single();

    const { data: prop } = await admin
      .from("properties")
      .insert({
        title: `Reminder Apt ${Date.now()}`,
        listing_type: "sale",
        property_type: "apartment",
        bhk: 2,
        price: 7_000_000,
        locality: "Hebbal",
        status: "draft",
      })
      .select("id")
      .single();

    const in45Min = new Date(Date.now() + 45 * 60_000).toISOString();
    const { data: appt } = await admin
      .from("appointments")
      .insert({
        property_id: prop!.id,
        assigned_to: salesProfile!.id,
        scheduled_at: in45Min,
        duration_minutes: 45,
        ends_at: in45Min,
        status: "confirmed",
      })
      .select("id")
      .single();

    try {
      const cronRes = await request.post("/api/cron/appointment-reminders", {
        headers: {
          Authorization: `Bearer ${APP_ENV.SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
      expect(cronRes.ok()).toBe(true);
      const body = (await cronRes.json()) as { reminders_sent: number };
      expect(body.reminders_sent).toBeGreaterThanOrEqual(1);

      const { data: updatedAppt } = await admin
        .from("appointments")
        .select("reminder_sent_at")
        .eq("id", appt!.id)
        .single();
      expect(updatedAppt?.reminder_sent_at).not.toBeNull();
    } finally {
      await admin.from("notifications").delete().eq("entity_id", appt!.id);
      await admin.from("appointments").delete().eq("id", appt!.id);
      await admin.from("properties").delete().eq("id", prop!.id);
    }
  });
});
