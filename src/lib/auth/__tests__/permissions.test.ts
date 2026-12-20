import { describe, expect, it } from "vitest";
import {
  buildPermissionGrid,
  hasModulePermission,
  isAdminRoleName,
  isUserActiveWithRole,
} from "@/lib/auth/permissions";
import {
  forgotPasswordSchema,
  loginSchema,
  mfaCodeSchema,
  setPasswordSchema,
} from "@/lib/validators/auth";

describe("auth permissions helpers", () => {
  it("builds a permission grid and checks module actions", () => {
    const grid = buildPermissionGrid([
      {
        module: "leads",
        can_view: true,
        can_create: false,
        can_edit: true,
        can_delete: false,
      },
    ]);

    expect(hasModulePermission(grid, "leads", "view", true)).toBe(true);
    expect(hasModulePermission(grid, "leads", "edit", true)).toBe(true);
    expect(hasModulePermission(grid, "leads", "create", true)).toBe(false);
    expect(hasModulePermission(grid, "leads", "view", false)).toBe(false);
    expect(hasModulePermission(grid, "settings", "view", true)).toBe(false);
  });

  it("identifies admin roles and active-with-role status", () => {
    expect(isAdminRoleName("Super admin")).toBe(true);
    expect(isAdminRoleName("Admin")).toBe(true);
    expect(isAdminRoleName("Sales manager")).toBe(false);
    expect(isAdminRoleName(null)).toBe(false);

    const role = {
      id: "r1",
      name: "Field agent",
      description: null,
      seesAll: false,
      isSystem: false,
    };
    const activeProfile = {
      id: "u1",
      fullName: "Agent",
      email: "a@slv-dev.local",
      phone: null,
      jobTitle: null,
      status: "active" as const,
      roleId: "r1",
    };

    expect(isUserActiveWithRole(activeProfile, role)).toBe(true);
    expect(isUserActiveWithRole({ ...activeProfile, status: "suspended" }, role)).toBe(false);
    expect(isUserActiveWithRole({ ...activeProfile, roleId: null }, null)).toBe(false);
  });
});

describe("auth Zod validators", () => {
  it("validates login, forgot password, set password, and MFA code", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "secret" }).success).toBe(true);

    expect(forgotPasswordSchema.safeParse({ email: "a@b.com" }).success).toBe(true);

    expect(
      setPasswordSchema.safeParse({ password: "short", confirmPassword: "short" }).success,
    ).toBe(false);
    expect(
      setPasswordSchema.safeParse({ password: "Password123", confirmPassword: "Other" }).success,
    ).toBe(false);
    expect(
      setPasswordSchema.safeParse({ password: "Password123", confirmPassword: "Password123" })
        .success,
    ).toBe(true);

    expect(mfaCodeSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(mfaCodeSchema.safeParse({ code: "123456" }).success).toBe(true);
  });
});
