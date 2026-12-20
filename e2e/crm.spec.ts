import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

function loadTestEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  const envPath = path.join(process.cwd(), ".env.test.local");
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

const TEST_ENV = loadTestEnv();
const HAS_DEV_USERS = Boolean(TEST_ENV.DEV_TEST_PASSWORD);

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_ENV.DEV_TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

async function dragLeadToColumn(page: Page, cardTestId: string, colTestId: string) {
  const card = page.getByTestId(cardTestId);
  const col = page.getByTestId(colTestId);
  const cardBox = await card.boundingBox();
  const colBox = await col.boundingBox();
  if (!cardBox || !colBox) {
    throw new Error(`Missing bounding box for ${cardTestId} or ${colTestId}`);
  }
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(colBox.x + colBox.width / 2, colBox.y + 80, { steps: 10 });
  await page.mouse.up();
}

test.describe("Phase 5: Customers and Leads", () => {
  test.skip(!HAS_DEV_USERS, "Run `node scripts/create-dev-users.mjs` first.");

  test("Sales manager drags a lead through every stage, creates a deal, and sees timeline entries; Field agent sees only own leads", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, "sales@slv-dev.local");

    // 1. Create a lead assigned to Sales manager (unassigned to Field agent!) via API
    const uniqueSuffix = String(Date.now()).slice(-7);
    const uniqueName = `E2E Lead ${uniqueSuffix}`;
    const uniquePhone = `+91987${uniqueSuffix}`;

    const createRes = await page.request.post("/api/leads", {
      data: {
        new_customer: {
          type: "buyer",
          full_name: uniqueName,
          phone: uniquePhone,
        },
        source: "website",
        listing_type: "sale",
        property_type: "apartment",
        bhk: 2,
        budget_min: 6_000_000,
        budget_max: 8_500_000,
        preferred_localities: ["Yelahanka"],
        possession: "ready",
      },
    });
    expect(createRes.status()).toBe(201);
    const createdJson = (await createRes.json()) as {
      data: { id: string; customer_id: string };
    };
    const leadId = createdJson.data.id;

    // 2. Open /leads Pipeline and drag through every stage
    await page.goto("/leads?range=30");
    await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();

    const cardTestId = `lead-card-${leadId}`;
    await expect(page.getByTestId("pipeline-col-new").getByTestId(cardTestId)).toBeVisible();

    // Drag New -> Contacted
    await dragLeadToColumn(page, cardTestId, "pipeline-col-contacted");
    await expect(page.getByText("Moved lead to Contacted")).toBeVisible({ timeout: 10_000 });

    // Drag Contacted -> Site visit
    await dragLeadToColumn(page, cardTestId, "pipeline-col-site_visit");
    await expect(page.getByText("Moved lead to Site visit")).toBeVisible({ timeout: 10_000 });

    // Drag Site visit -> Negotiation
    await dragLeadToColumn(page, cardTestId, "pipeline-col-negotiation");
    await expect(page.getByText("Moved lead to Negotiation")).toBeVisible({ timeout: 10_000 });

    // Drag Negotiation -> Closed (Won) -> opens Final price modal
    await dragLeadToColumn(page, cardTestId, "pipeline-col-closed_won");
    await expect(page.getByRole("heading", { name: "Close lead as won" })).toBeVisible();
    await page.getByLabel("Final price (INR)").fill("8400000");
    await page.getByRole("button", { name: "Create deal & close won" }).click();

    await expect(page.getByText("Moved lead to Closed won")).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByTestId("pipeline-col-closed_won").getByTestId(cardTestId),
    ).toBeVisible();

    // Capture Leads screenshots at 1440px and 390px
    const shotDir = process.env.PHASE5_SCREENSHOT_DIR;
    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      await page.screenshot({ path: path.join(shotDir, "leads-pipeline-1440.png"), fullPage: true });
    }

    // Open Lead detail sheet and verify stage-change timeline entries
    await page.getByTestId(cardTestId).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("new -> contacted")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("contacted -> site_visit")).toBeVisible();
    await expect(page.getByText("site_visit -> negotiation")).toBeVisible();
    await expect(page.getByText("negotiation -> closed_won")).toBeVisible();
    await expect(page.getByText("Closed deal: ₹84 L")).toBeVisible();

    await page.keyboard.press("Escape");

    // 3. Visit /customers and verify Customer snapshot panel
    await page.goto("/customers?range=30");
    await expect(page.getByRole("heading", { level: 1, name: "Customers" })).toBeVisible();
    await expect(page.getByText(uniqueName).first()).toBeVisible();
    await page.getByText(uniqueName).first().click();
    await expect(page.getByText("Customer snapshot")).toBeVisible();

    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, "customers-1440.png"), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(shotDir, "customers-390.png"), fullPage: true });
      await page.goto("/leads?range=30");
      await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
      await page.screenshot({ path: path.join(shotDir, "leads-390.png"), fullPage: true });
    }

    // 4. Field agent logs in in a separate context and CANNOT see Sales manager's lead
    const agentContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const agentPage = await agentContext.newPage();
    try {
      await signIn(agentPage, "agent@slv-dev.local");
      await agentPage.goto("/leads?range=30");
      await expect(agentPage.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
      await expect(agentPage.getByText(uniqueName)).toHaveCount(0);
    } finally {
      await agentContext.close();
    }

    // Clean up test lead (and deal via API or leave test clean)
    const delLeadRes = await page.request.delete(`/api/leads/${leadId}`);
    expect(delLeadRes.ok()).toBe(true);
  });
});
