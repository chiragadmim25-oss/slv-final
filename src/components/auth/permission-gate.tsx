"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import type { AppModule } from "@/lib/database.types";
import type { PermissionAction } from "@/lib/auth/permissions";
import { useCurrentUser, usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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

export function ModuleAccessGuard({
  module,
  pageTitle,
  children,
}: {
  module: AppModule;
  pageTitle: string;
  children: React.ReactNode;
}) {
  const { role } = useCurrentUser();
  const { canView } = usePermissions();
  const { buildHref } = useDateRange();

  if (!canView(module)) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          title="Access denied"
          description="You do not have permission to view this section."
        />
        <EmptyState
          icon={<Lock className="h-6 w-6" aria-hidden="true" />}
          badge={<StatusBadge status={role?.name ?? "Restricted"} tone="red" />}
          title={`You cannot access ${pageTitle}`}
          description={`Your current role (${role?.name ?? "None"}) does not include view permission for ${pageTitle}. Ask an administrator if you need access.`}
          action={
            <Button variant="secondary" asChild>
              <Link href={buildHref("/dashboard")}>
                Back to Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}
