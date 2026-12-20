import { expect, test } from "@playwright/test";

test("unauthenticated visitors are redirected to /login", async ({ page }) => {
  await page.goto("/dashboard?range=30");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.goto("/users-roles");
  await expect(page).toHaveURL(/\/login\?next=%2Fusers-roles/);
});

test("login form validates inputs with Zod and shows accessible errors", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Work email").fill("not-an-email");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByText("Password is required")).toBeVisible();
});

test("forgot-password and accept-invite pages render cleanly", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { name: "Reset password" })).toBeVisible();

  await page.goto("/accept-invite");
  await expect(page.getByRole("heading", { name: "Set your password" })).toBeVisible();
  await expect(page.getByText(/expired or is missing a valid session/i)).toBeVisible();
});
