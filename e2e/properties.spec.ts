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

// Valid 1x1 PNG buffer for real storage upload tests
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_ENV.DEV_TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

test.describe("Phase 4: Properties workflows", () => {
  test.skip(!HAS_DEV_USERS, "Run `node scripts/create-dev-users.mjs` first.");

  test("Property manager creates draft, uploads 3 photos, sets cover, and is blocked from publishing without verified docs", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, "property@slv-dev.local");

    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Properties" }).click();
    await expect(page).toHaveURL(/\/properties/);
    await expect(page.getByRole("heading", { level: 1, name: "Properties" })).toBeVisible();

    // Open + Post property wizard
    await page.getByRole("link", { name: "Post property" }).click();
    await expect(page).toHaveURL(/\/properties\/new/);

    // Step 1: Details
    const uniqueTitle = `E2E 2 BHK Apartment ${Date.now()}`;
    await page.getByLabel("Property title").fill(uniqueTitle);
    await page.getByLabel("Price (INR)").fill("8500000");
    await page.getByLabel("Area (sq.ft)").fill("1180");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 2: Location
    await page.getByLabel("Locality").fill("Yelahanka");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 3: Owner
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 4: Photos (stage none here, upload 3 on detail page to test LivePhotosManager directly)
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 5: Review & Save Draft
    await expect(page.getByText(uniqueTitle)).toBeVisible();
    await page.getByRole("button", { name: "Save draft property" }).click();

    await expect(page).toHaveURL(/\/properties\/[0-9a-f-]+/, { timeout: 20_000 });
    const createdUrl = page.url();
    const propertyId = createdUrl.match(/\/properties\/([0-9a-f-]+)/)?.[1] ?? "";
    expect(propertyId).not.toBe("");

    // Verify Documents tab has auto-seeded checklist
    await page.getByRole("tab", { name: /Documents/ }).click();
    await expect(page.getByText("Title deed")).toBeVisible();

    // Photos tab: upload 3 real PNGs via signed upload URLs
    await page.getByRole("tab", { name: /Photos/ }).click();
    const pngBuf = Buffer.from(TINY_PNG_BASE64, "base64");
    await page.locator('input[type="file"]').setInputFiles([
      { name: "front.png", mimeType: "image/png", buffer: pngBuf },
      { name: "living.png", mimeType: "image/png", buffer: pngBuf },
      { name: "kitchen.png", mimeType: "image/png", buffer: pngBuf },
    ]);

    await expect(page.getByRole("tab", { name: "Photos (3)" })).toBeVisible({ timeout: 25_000 });

    // Set photo #2 as Cover
    const setCoverButtons = page.getByRole("button", { name: "Set cover" });
    await setCoverButtons.first().click();
    await expect(page.getByText("Cover photo updated")).toBeVisible({ timeout: 10_000 });

    // Attempt to publish -> must show readable blocked message
    await page.getByRole("button", { name: /Status: Draft/i }).click();
    await page.getByRole("menuitem", { name: "Active (Publish)" }).click();

    await expect(page.getByText("Cannot publish property yet")).toBeVisible({ timeout: 10_000 });
    await expect(
      page
        .locator("#main-content")
        .getByText(/All required documents must be verified before publishing/i),
    ).toBeVisible();

    // Capture screenshots at 1440px and 390px if requested
    const shotDir = process.env.PHASE4_SCREENSHOT_DIR;
    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      await page.screenshot({ path: path.join(shotDir, "property-detail-1440.png"), fullPage: true });
      await page.goto("/properties?range=30");
      await expect(page.getByText(uniqueTitle)).toBeVisible();
      await page.screenshot({ path: path.join(shotDir, "properties-list-1440.png"), fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(shotDir, "properties-list-390.png"), fullPage: true });
      await page.goto(`/properties/${propertyId}?range=30`);
      await expect(page.getByRole("heading", { level: 1, name: uniqueTitle })).toBeVisible();
      await page.screenshot({ path: path.join(shotDir, "property-detail-390.png"), fullPage: true });
    }

    // Clean up test property via API (Property manager has properties:delete)
    const delRes = await page.request.delete(`/api/properties/${propertyId}`);
    expect(delRes.ok()).toBe(true);
  });

  test("Field agent can view Properties but cannot create or edit", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, "agent@slv-dev.local");

    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Properties" }).click();
    await expect(page).toHaveURL(/\/properties/);
    await expect(page.getByRole("heading", { level: 1, name: "Properties" })).toBeVisible();

    const postBtn = page.getByRole("button", { name: "Post property" });
    await expect(postBtn).toBeDisabled();

    // Direct visit to /properties/new is blocked
    await page.goto("/properties/new");
    await expect(page.getByText("You cannot post new properties")).toBeVisible();
  });
});
