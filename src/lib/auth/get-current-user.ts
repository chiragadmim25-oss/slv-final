import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildPermissionGrid,
  type CurrentUserProfile,
  type CurrentUserRole,
  type CurrentUserSnapshot,
  type RolePermissionRow,
  type SecuritySettings,
} from "@/lib/auth/permissions";

async function loadSecuritySettings(): Promise<SecuritySettings> {
  const defaults: SecuritySettings = {
    require2faAdmins: true,
    sessionTimeoutMinutes: 30,
  };

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || serviceKey === "YOUR_SERVICE_ROLE_KEY") {
    return defaults;
  }

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("app_settings")
      .select("key, value")
      .in("key", ["security.require_2fa_admins", "security.session_timeout_minutes"]);

    if (!data) return defaults;

    let require2faAdmins = defaults.require2faAdmins;
    let sessionTimeoutMinutes = defaults.sessionTimeoutMinutes;

    for (const row of data) {
      if (row.key === "security.require_2fa_admins") {
        require2faAdmins = row.value === true || row.value === "true";
      }
      if (row.key === "security.session_timeout_minutes") {
        const parsed = Number(row.value);
        if (Number.isFinite(parsed) && parsed >= 1) {
          sessionTimeoutMinutes = Math.round(parsed);
        }
      }
    }

    return { require2faAdmins, sessionTimeoutMinutes };
  } catch {
    return defaults;
  }
}

export const getCurrentUserSnapshot = cache(async (): Promise<CurrentUserSnapshot | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const [{ data: profileRow }, { data: aalData }, { data: factorsData }, security] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, phone, job_title, role_id, status")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
      loadSecuritySettings(),
    ]);

  let profile: CurrentUserProfile | null = profileRow
    ? {
        id: profileRow.id,
        fullName: profileRow.full_name,
        email: profileRow.email,
        phone: profileRow.phone,
        jobTitle: profileRow.job_title,
        status: profileRow.status,
        roleId: profileRow.role_id,
      }
    : null;

  // Activate an invited user on their first authenticated sign-in when a role is already assigned
  if (
    profile &&
    profile.status === "invited" &&
    profile.roleId &&
    user.last_sign_in_at &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY !== "YOUR_SERVICE_ROLE_KEY"
  ) {
    try {
      const admin = createAdminClient();
      const { data: activated } = await admin
        .from("profiles")
        .update({ status: "active", last_active_at: new Date().toISOString() })
        .eq("id", user.id)
        .eq("status", "invited")
        .select("status")
        .maybeSingle();
      if (activated?.status === "active") {
        profile = { ...profile, status: "active" };
      }
    } catch {
      // Non-fatal: keep invited status if service role call fails
    }
  }

  let role: CurrentUserRole | null = null;
  let permissions = buildPermissionGrid([]);

  if (profile?.roleId) {
    const [{ data: roleRow }, { data: permRows }] = await Promise.all([
      supabase
        .from("roles")
        .select("id, name, description, sees_all, is_system")
        .eq("id", profile.roleId)
        .maybeSingle(),
      supabase
        .from("role_permissions")
        .select("module, can_view, can_create, can_edit, can_delete")
        .eq("role_id", profile.roleId),
    ]);

    if (roleRow) {
      role = {
        id: roleRow.id,
        name: roleRow.name,
        description: roleRow.description,
        seesAll: roleRow.sees_all,
        isSystem: roleRow.is_system,
      };
    }

    if (permRows) {
      permissions = buildPermissionGrid(permRows as RolePermissionRow[]);
    }
  }

  const hasVerifiedTotp = Boolean(
    factorsData?.totp?.some((factor) => factor.status === "verified"),
  );

  return {
    userId: user.id,
    email: user.email ?? profile?.email ?? null,
    profile,
    role,
    permissions,
    security,
    mfa: {
      currentLevel: aalData?.currentLevel ?? null,
      nextLevel: aalData?.nextLevel ?? null,
      hasVerifiedTotp,
    },
  };
});
