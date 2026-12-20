import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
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
const HAS_DEV_USERS = Boolean(TEST_ENV.DEV_TEST_PASSWORD && TEST_ENV.DEV_SUPERADMIN_TOTP_SECRET);

async function signInAs(page: Page, email: string, totpSecret?: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_ENV.DEV_TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();

  if (totpSecret) {
    await expect(page).toHaveURL(/\/mfa-verify/, { timeout: 15_000 });
    const code = generateTotp(totpSecret);
    await page.getByLabel("Authenticator code").fill(code);
    await page.getByRole("button", { name: "Verify" }).click();
  }

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
}

const ALL_12 = [
  "Dashboard",
  "Properties",
  "Leads",
  "Appointments",
  "Customers",
  "Matching AI",
  "Users & roles",
  "Employees",
  "Verification",
  "Activity log",
  "Reports",
  "Settings",
];

const ROLE_CASES = [
  {
    name: "Super admin",
    email: "superadmin@slv-dev.local",
    totp: TEST_ENV.DEV_SUPERADMIN_TOTP_SECRET,
    visible: ALL_12,
    hidden: [] as string[],
  },
  {
    name: "Admin",
    email: "admin@slv-dev.local",
    totp: TEST_ENV.DEV_ADMIN_TOTP_SECRET,
    visible: ALL_12,
    hidden: [] as string[],
  },
  {
    name: "Sales manager",
    email: "sales@slv-dev.local",
    visible: [
      "Dashboard",
      "Properties",
      "Leads",
      "Appointments",
      "Customers",
      "Matching AI",
      "Verification",
      "Reports",
    ],
    hidden: ["Users & roles", "Employees", "Activity log", "Settings"],
  },
  {
    name: "Property manager",
    email: "property@slv-dev.local",
    visible: [
      "Dashboard",
      "Properties",
      "Appointments",
      "Customers",
      "Matching AI",
      "Verification",
    ],
    hidden: ["Leads", "Users & roles", "Employees", "Activity log", "Reports", "Settings"],
  },
  {
    name: "Field agent",
    email: "agent@slv-dev.local",
    visible: ["Dashboard", "Properties", "Leads", "Appointments", "Customers"],
    hidden: [
      "Matching AI",
      "Users & roles",
      "Employees",
      "Verification",
      "Activity log",
      "Reports",
      "Settings",
    ],
  },
];

test.describe("Phase 3: Role-based sidebar, route guards & sign-out", () => {
  test.skip(!HAS_DEV_USERS, "Run `node scripts/create-dev-users.mjs` first to provision dev test accounts.");

  for (const roleCase of ROLE_CASES) {
    test(`${roleCase.name} sees only allowed sidebar items`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signInAs(page, roleCase.email, roleCase.totp);

      const nav = page.getByRole("navigation", { name: "Main navigation" });
      for (const label of roleCase.visible) {
        await expect(nav.getByRole("link", { name: label })).toBeVisible();
      }
      for (const label of roleCase.hidden) {
        await expect(nav.getByRole("link", { name: label })).toHaveCount(0);
      }

      if (process.env.ROLE_SCREENSHOT_DIR) {
        const slug = roleCase.name.toLowerCase().replace(/\s+/g, "-");
        fs.mkdirSync(process.env.ROLE_SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({
          path: path.join(process.env.ROLE_SCREENSHOT_DIR, `sidebar-${slug}.png`),
        });
      }
    });
  }

  test("Field agent navigating to an admin URL is blocked, and sign-out clears session", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAs(page, "agent@slv-dev.local");

    await page.goto("/users-roles?range=30");
    await expect(page.getByRole("heading", { level: 1, name: "Access denied" })).toBeVisible();
    await expect(page.getByText("You cannot access Users & roles")).toBeVisible();

    await page.goto("/settings?range=30");
    await expect(page.getByRole("heading", { level: 1, name: "Access denied" })).toBeVisible();

    // Sign out clears session
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });

    // Trying to go back to /dashboard redirects to /login
    await page.goto("/dashboard?range=30");
    await expect(page).toHaveURL(/\/login/);
  });
});
