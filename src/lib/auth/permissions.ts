import type { AppModule, UserStatus } from "@/lib/database.types";

export type PermissionAction = "view" | "create" | "edit" | "delete";

export interface ModulePermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export type PermissionGrid = Partial<Record<AppModule, ModulePermission>>;

export interface CurrentUserProfile {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  status: UserStatus;
  roleId: string | null;
}

export interface CurrentUserRole {
  id: string;
  name: string;
  description: string | null;
  seesAll: boolean;
  isSystem: boolean;
}

export interface SecuritySettings {
  require2faAdmins: boolean;
  sessionTimeoutMinutes: number;
}

export interface CurrentUserSnapshot {
  userId: string;
  email: string | null;
  profile: CurrentUserProfile | null;
  role: CurrentUserRole | null;
  permissions: PermissionGrid;
  security: SecuritySettings;
  mfa: {
    currentLevel: string | null;
    nextLevel: string | null;
    hasVerifiedTotp: boolean;
  };
}

export interface RolePermissionRow {
  module: AppModule;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

export function buildPermissionGrid(rows: RolePermissionRow[]): PermissionGrid {
  const grid: PermissionGrid = {};
  for (const row of rows) {
    grid[row.module] = {
      view: row.can_view,
      create: row.can_create,
      edit: row.can_edit,
      delete: row.can_delete,
    };
  }
  return grid;
}

export function hasModulePermission(
  grid: PermissionGrid,
  module: AppModule,
  action: PermissionAction,
  isActive: boolean,
): boolean {
  if (!isActive) return false;
  const entry = grid[module];
  if (!entry) return false;
  return entry[action] === true;
}

export function isAdminRoleName(roleName: string | null | undefined): boolean {
  return roleName === "Super admin" || roleName === "Admin";
}

export function isUserActiveWithRole(
  profile: CurrentUserProfile | null,
  role: CurrentUserRole | null,
): boolean {
  return Boolean(profile && profile.status === "active" && profile.roleId && role);
}
