"use client";

import * as React from "react";
import type { AppModule } from "@/lib/database.types";
import type { PermissionAction } from "@/lib/auth/permissions";
import { usePermissions } from "@/components/auth/auth-context";

export interface PermissionGateProps {
  module: AppModule;
  action?: PermissionAction;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function PermissionGate({
  module,
  action = "view",
  fallback = null,
  children,
}: PermissionGateProps) {
  const { can } = usePermissions();
  if (!can(module, action)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
