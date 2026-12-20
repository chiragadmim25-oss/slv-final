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

test.describe("Phase 6: Appointments and Matching", () => {
  test.skip(!HAS_ENV, "Requires .env.local and .env.test.local.");

  test("blocks double booking for an employee, and books a visit atomically from Matching", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const admin = createClient(
      APP_ENV.NEXT_PUBLIC_SUPABASE_URL!,
      APP_ENV.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // Seed 1 active property (with verified docs) and 1 open lead for matching + appointment tests
    const suffix = String(Date.now()).slice(-6);
    const propTitle = `E2E Match Villa ${suffix}`;
    const leadName = `E2E Match Client ${suffix}`;

    const { data: salesProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", "sales@slv-dev.local")
      .single();
    expect(salesProfile?.id).toBeTruthy();

    const { data: cust, error: custErr } = await admin
      .from("customers")
      .insert({
        type: "buyer",
        full_name: leadName,
        phone: `+919899${suffix}`,
        assigned_to: salesProfile!.id,
      })
      .select("id")
      .single();
    if (custErr) throw custErr;

    const { data: prop, error: propErr } = await admin
      .from("properties")
      .insert({
        title: propTitle,
        listing_type: "sale",
        property_type: "villa",
        bhk: 3,
        price: 9_200_000,
        area_sqft: 2100,
        locality: "Hebbal",
        possession: "ready",
        status: "draft",
      })
      .select("id")
      .single();
    if (propErr) throw propErr;

    // Verify all seeded docs so property can go active
    await admin
      .from("property_documents")
      .update({ status: "verified" })
      .eq("property_id", prop.id);
    const { error: activateErr } = await admin
      .from("properties")
      .update({ status: "active" })
      .eq("id", prop.id);
    if (activateErr) throw activateErr;

    const { data: lead, error: leadErr } = await admin
      .from("leads")
      .insert({
        customer_id: cust.id,
        source: "website",
        stage: "new",
        listing_type: "sale",
        property_type: "villa",
        bhk: 3,
        budget_min: 8_000_000,
        budget_max: 10_000_000,
        preferred_localities: ["Hebbal"],
        possession: "ready",
        assigned_to: salesProfile!.id,
      })
      .select("id")
      .single();
    if (leadErr) throw leadErr;

    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signIn(page, "sales@slv-dev.local");

      // 1. Appointments: book slot #1 via API, then try overlapping slot #2 in UI -> must show "That time slot is already booked"
      const slot = new Date(Date.now() + 24 * 60 * 60 * 1000);
      slot.setHours(15, 0, 0, 0);
      const slotIso = slot.toISOString();
      const slotLocal = new Date(slot.getTime() - slot.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);

      const firstApptRes = await page.request.post("/api/appointments", {
        data: {
          property_id: prop.id,
          customer_id: cust.id,
          assigned_to: salesProfile!.id,
          scheduled_at: slotIso,
          duration_minutes: 60,
        },
      });
      expect(firstApptRes.status()).toBe(201);

      await page.goto("/appointments?range=30");
      await expect(page.getByRole("heading", { level: 1, name: "Appointments" })).toBeVisible();

      // Open + New appointment and submit overlapping slot
      await page.getByRole("button", { name: "New appointment" }).click();
      await page.getByRole("combobox", { name: "Select property" }).click();
      await page.getByRole("option", { name: new RegExp(propTitle) }).click();
      await page.getByRole("combobox", { name: "Assign employee" }).click();
      await page.getByRole("option", { name: /Rohan Sharma/ }).click();
      await page.getByLabel("Date & time").fill(slotLocal);
      await page.getByRole("button", { name: "Book appointment" }).click();

      await expect(
        page.getByRole("dialog").getByText("That time slot is already booked"),
      ).toBeVisible({ timeout: 10_000 });
      await page.keyboard.press("Escape");

      const shotDir = process.env.PHASE6_SCREENSHOT_DIR;
      if (shotDir) {
        fs.mkdirSync(shotDir, { recursive: true });
        await page.screenshot({ path: path.join(shotDir, "appointments-1440.png"), fullPage: true });
      }

      // 2. Matching: open Matching AI for our lead, run matching, and schedule a non-overlapping visit
      await page.goto(`/matching?range=30&lead_id=${lead.id}`);
      await expect(page.getByRole("heading", { level: 1, name: "Matching AI" })).toBeVisible();
      await expect(page.getByText("Rule-based matching")).toBeVisible();

      await page.getByRole("button", { name: "Run matching" }).click();
      await expect(page.getByText(new RegExp(propTitle))).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("100% match")).toBeVisible();
      await expect(page.getByText("Budget fit")).toBeVisible();
      await expect(page.getByText("Area fit")).toBeVisible();

      if (shotDir) {
        await page.screenshot({ path: path.join(shotDir, "matching-1440.png"), fullPage: true });
      }

      // Schedule visit at slot + 3 hours (no overlap)
      await page.getByRole("button", { name: "Schedule visit" }).first().click();
      const visitSlot = new Date(slot.getTime() + 3 * 60 * 60 * 1000);
      const visitLocal = new Date(visitSlot.getTime() - visitSlot.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
      await page.getByLabel("Date & time").fill(visitLocal);
      await page.getByRole("button", { name: "Confirm & schedule" }).click();

      await expect(page.getByText("Visit booked")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("Site visit").first()).toBeVisible();

      // Verify in DB: lead stage = site_visit, match status = visit_booked, appointment created
      const { data: updatedLead } = await admin
        .from("leads")
        .select("stage")
        .eq("id", lead.id)
        .single();
      expect(updatedLead?.stage).toBe("site_visit");

      const { data: updatedMatch } = await admin
        .from("matches")
        .select("status")
        .eq("lead_id", lead.id)
        .eq("property_id", prop.id)
        .single();
      expect(updatedMatch?.status).toBe("visit_booked");

      const { data: appts } = await admin
        .from("appointments")
        .select("id")
        .eq("lead_id", lead.id)
        .eq("property_id", prop.id);
      expect((appts ?? []).length).toBe(1);

      if (shotDir) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: path.join(shotDir, "matching-390.png"), fullPage: true });
        await page.goto("/appointments?range=30");
        await expect(page.getByRole("heading", { level: 1, name: "Appointments" })).toBeVisible();
        await page.screenshot({ path: path.join(shotDir, "appointments-390.png"), fullPage: true });
      }
    } finally {
      // Clean up test fixtures
      await admin.from("appointments").delete().eq("property_id", prop.id);
      await admin.from("leads").delete().eq("id", lead.id);
      await admin.from("properties").delete().eq("id", prop.id);
      await admin.from("customers").delete().eq("id", cust.id);
    }
  });
});
