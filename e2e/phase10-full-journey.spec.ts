import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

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
    APP_ENV.NEXT_PUBLIC_SUPABASE_URL &&
    APP_ENV.SUPABASE_SERVICE_ROLE_KEY,
);

async function signInAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
}

test.describe("Phase 10: Public website, hardening, and full end-to-end journey", () => {
  test("Health endpoint and security headers respond cleanly", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    const headers = res?.headers() ?? {};
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");

    const healthRes = await page.request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; status: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.status).toBe("healthy");
  });

  test("Full journey: website enquiry -> lead -> assign -> match -> visit -> complete -> deal -> report", async ({
    browser,
  }) => {
    test.skip(!HAS_DEV_USERS, "Requires .env.test.local and .env.local with dev accounts");
    test.setTimeout(90_000);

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
    const { data: salesProfile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("email", "sales@slv-dev.local")
      .single();
    expect(agentProfile?.id).toBeTruthy();
    expect(salesProfile?.id).toBeTruthy();

    const uniqueSuffix = String(Date.now()).slice(-8);
    const phone = `+9196${uniqueSuffix}`;
    const buyerName = `Journey Buyer ${uniqueSuffix}`;
    let createdPropId: string | null = null;
    let createdLeadId: string | null = null;
    let createdCustomerId: string | null = null;
    let createdApptId: string | null = null;

    const visitorCtx = await browser.newContext();
    const visitorPage = await visitorCtx.newPage();
    const salesCtx = await browser.newContext();
    const salesPage = await salesCtx.newPage();

    try {
      // Seed an active property directly for matching
      const { data: prop, error: propErr } = await supabaseAdmin
        .from("properties")
        .insert({
          title: `Journey Villa ${uniqueSuffix}`,
          listing_type: "sale",
          property_type: "apartment",
          bhk: 3,
          price: 9000000,
          area_sqft: 1550,
          locality: "Jakkur",
          city: "Bangalore",
          possession: "ready",
          status: "draft",
          created_by: salesProfile!.id,
          assigned_to: salesProfile!.id,
        })
        .select("id")
        .single();
      expect(propErr).toBeNull();
      createdPropId = prop!.id;

      // Mark required docs verified so DB allows publishing to active
      const { data: reqDocs } = await supabaseAdmin
        .from("required_documents")
        .select("doc_type")
        .eq("property_type", "apartment")
        .eq("is_required", true);
      for (const d of reqDocs ?? []) {
        await supabaseAdmin.from("property_documents").upsert(
          {
            property_id: createdPropId,
            doc_type: d.doc_type,
            status: "verified",
            verified_by: salesProfile!.id,
            verified_at: new Date().toISOString(),
          },
          { onConflict: "property_id,doc_type" },
        );
      }
      const { error: pubErr } = await supabaseAdmin
        .from("properties")
        .update({ status: "active" })
        .eq("id", createdPropId);
      expect(pubErr).toBeNull();

      // 1. Public website enquiry on /listings/[id]
      await visitorPage.goto(`/listings/${createdPropId}`);
      await expect(visitorPage.getByRole("heading", { name: `Journey Villa ${uniqueSuffix}` })).toBeVisible();
      await visitorPage.getByLabel("Full name").fill(buyerName);
      await visitorPage.getByLabel("Mobile number (+91)").fill(phone);
      await visitorPage.getByRole("button", { name: "Request callback" }).click();
      await expect(visitorPage.getByText(/received your enquiry/i)).toBeVisible({ timeout: 15_000 });

      // Locate created customer + lead
      const { data: cust } = await supabaseAdmin
        .from("customers")
        .select("id")
        .eq("phone", phone)
        .single();
      expect(cust?.id).toBeTruthy();
      createdCustomerId = cust!.id;

      const { data: lead } = await supabaseAdmin
        .from("leads")
        .select("id, source, stage")
        .eq("customer_id", createdCustomerId)
        .single();
      expect(lead?.id).toBeTruthy();
      expect(lead?.source).toBe("website");
      createdLeadId = lead!.id;

      // 2. Sales manager signs in, assigns lead, runs matching, books visit, completes, closes deal
      await signInAs(salesPage, "sales@slv-dev.local", TEST_ENV.DEV_TEST_PASSWORD!);

      const assignRes = await salesPage.request.patch(`/api/leads/${createdLeadId}`, {
        data: { assigned_to: agentProfile!.id },
      });
      expect(assignRes.status()).toBe(200);

      const matchRes = await salesPage.request.post("/api/matching/refresh", {
        data: { lead_id: createdLeadId },
      });
      expect(matchRes.status()).toBe(200);

      const { data: matchRow } = await supabaseAdmin
        .from("matches")
        .select("id")
        .eq("lead_id", createdLeadId)
        .eq("property_id", createdPropId)
        .single();
      expect(matchRow?.id).toBeTruthy();

      const futureIso = new Date(Date.now() + 2 * 86_400_000).toISOString();
      const visitRes = await salesPage.request.post("/api/matching/schedule-visit", {
        data: {
          match_id: matchRow!.id,
          scheduled_at: futureIso,
          assigned_to: agentProfile!.id,
          duration_minutes: 30,
        },
      });
      expect(visitRes.status()).toBe(201);
      const visitJson = (await visitRes.json()) as { data: { id: string } };
      createdApptId = visitJson.data.id;

      const completeRes = await salesPage.request.patch(`/api/appointments/${createdApptId}`, {
        data: { status: "completed", notes: "Client liked the layout" },
      });
      expect(completeRes.status()).toBe(200);

      const closeRes = await salesPage.request.patch(`/api/leads/${createdLeadId}`, {
        data: { stage: "closed_won", final_price: 8900000, commission: 178000 },
      });
      expect(closeRes.status()).toBe(200);

      // 3. Reports reflects the closed deal
      const reportRes = await salesPage.request.get("/api/reports?days=30&tab=revenue");
      expect(reportRes.status()).toBe(200);
      const reportJson = (await reportRes.json()) as {
        deals: Array<{ customer_name: string; final_price: number }>;
      };
      expect(
        reportJson.deals.some(
          (d) => d.customer_name === buyerName && d.final_price === 8900000,
        ),
      ).toBe(true);
    } finally {
      await visitorCtx.close();
      await salesCtx.close();
      if (createdLeadId) {
        await supabaseAdmin.from("deals").delete().eq("lead_id", createdLeadId);
        await supabaseAdmin
          .from("notifications")
          .delete()
          .eq("entity_table", "leads")
          .eq("entity_id", createdLeadId);
      }
      if (createdApptId) {
        await supabaseAdmin
          .from("notifications")
          .delete()
          .eq("entity_table", "appointments")
          .eq("entity_id", createdApptId);
        await supabaseAdmin.from("appointments").delete().eq("id", createdApptId);
      }
      if (createdLeadId) {
        await supabaseAdmin.from("matches").delete().eq("lead_id", createdLeadId);
        await supabaseAdmin.from("leads").delete().eq("id", createdLeadId);
      }
      if (createdCustomerId) {
        await supabaseAdmin.from("customers").delete().eq("id", createdCustomerId);
      }
      if (createdPropId) {
        await supabaseAdmin.from("property_documents").delete().eq("property_id", createdPropId);
        await supabaseAdmin.from("properties").delete().eq("id", createdPropId);
      }
    }
  });
});
