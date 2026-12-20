"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  hasModulePermission,
  isAdminRoleName,
  isUserActiveWithRole,
  type CurrentUserProfile,
  type CurrentUserRole,
  type CurrentUserSnapshot,
  type PermissionAction,
  type PermissionGrid,
} from "@/lib/auth/permissions";
import type { AppModule } from "@/lib/database.types";

interface AuthContextValue {
  user: CurrentUserSnapshot | null;
  profile: CurrentUserProfile | null;
  role: CurrentUserRole | null;
  permissions: PermissionGrid;
  isActive: boolean;
  isAdmin: boolean;
  can: (module: AppModule, action: PermissionAction) => boolean;
  canView: (module: AppModule) => boolean;
  signOut: (reason?: string) => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  profile: null,
  role: null,
  permissions: {},
  isActive: false,
  isAdmin: false,
  can: () => false,
  canView: () => false,
  signOut: async () => {},
});

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: CurrentUserSnapshot | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [signedOut, setSignedOut] = React.useState(false);
  const user = signedOut ? null : initialUser;

  const isActive = React.useMemo(
    () => isUserActiveWithRole(user?.profile ?? null, user?.role ?? null),
    [user],
  );

  const isAdmin = React.useMemo(
    () => isAdminRoleName(user?.role?.name),
    [user],
  );

  const can = React.useCallback(
    (module: AppModule, action: PermissionAction) =>
      hasModulePermission(user?.permissions ?? {}, module, action, isActive),
    [user, isActive],
  );

  const canView = React.useCallback(
    (module: AppModule) => can(module, "view"),
    [can],
  );

  const signOut = React.useCallback(
    async (reason?: string) => {
      const supabase = createClient();
      await supabase.auth.signOut();
      setSignedOut(true);
      const target = reason ? `/login?reason=${encodeURIComponent(reason)}` : "/login";
      router.replace(target);
      router.refresh();
    },
    [router],
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      profile: user?.profile ?? null,
      role: user?.role ?? null,
      permissions: user?.permissions ?? {},
      isActive,
      isAdmin,
      can,
      canView,
      signOut,
    }),
    [user, isActive, isAdmin, can, canView, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useCurrentUser() {
  const ctx = React.useContext(AuthContext);
  return {
    user: ctx.user,
    profile: ctx.profile,
    role: ctx.role,
    isActive: ctx.isActive,
    isAdmin: ctx.isAdmin,
    signOut: ctx.signOut,
  };
}

export function usePermissions() {
  const ctx = React.useContext(AuthContext);
  return {
    permissions: ctx.permissions,
    can: ctx.can,
    canView: ctx.canView,
  };
}
