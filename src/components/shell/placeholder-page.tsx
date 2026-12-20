"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Lock } from "lucide-react";
import { ALL_NAV_ITEMS } from "@/lib/navigation";
import { useDateRange } from "@/components/shell/date-range-context";
import { useCurrentUser, usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface PlaceholderPageProps {
  route: string;
}

export function PlaceholderPage({ route }: PlaceholderPageProps) {
  const { range, rangeLabel, buildHref } = useDateRange();
  const { role } = useCurrentUser();
  const { can, canView } = usePermissions();
  const item = ALL_NAV_ITEMS.find((entry) => entry.href === route);

  if (!item) {
    return (
      <EmptyState
        title="Section not found"
        description="This route is not registered in the navigation."
      />
    );
  }

  if (item.module && !canView(item.module)) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Access denied" description="You do not have permission to view this section." />
        <EmptyState
          icon={<Lock className="h-6 w-6" aria-hidden="true" />}
          badge={<StatusBadge status={role?.name ?? "Restricted"} tone="red" />}
          title={`You cannot access ${item.pageTitle}`}
          description={`Your current role (${role?.name ?? "None"}) does not include view permission for ${item.pageTitle}. Ask an administrator if you need access.`}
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

  const Icon = item.icon;
  const canCreate = !item.module || can(item.module, "create");
  const actionTooltip = !canCreate
    ? `Disabled: your role (${role?.name ?? "Current"}) does not have create permission for ${item.pageTitle}.`
    : `${item.primaryActionLabel} will be enabled in a later phase once this screen is built.`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={item.pageTitle}
        description={item.pageSubtitle}
        badge={<StatusBadge status={rangeLabel} tone="indigo" />}
        actions={
          item.primaryActionLabel ? (
            <Button disabled title={actionTooltip}>
              {item.primaryActionLabel}
              <span className="sr-only"> ({actionTooltip})</span>
            </Button>
          ) : null
        }
      />

      <EmptyState
        icon={<Icon className="h-6 w-6" aria-hidden="true" />}
        badge={<StatusBadge status="Coming in a later phase" tone="indigo" />}
        title={`${item.pageTitle} is coming in a later phase`}
        description={item.description}
        action={
          <>
            <div className="text-slv-text-muted inline-flex items-center gap-2 rounded-full border border-[#d9def4] bg-white/85 px-3.5 py-1.5 text-xs font-medium">
              <CalendarClock className="text-slv-indigo h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Active range: <strong className="text-slv-text">{rangeLabel}</strong> (?range=
                {range})
              </span>
            </div>
            {route !== "/dashboard" ? (
              <Button variant="secondary" asChild>
                <Link href={buildHref("/dashboard")}>
                  Back to Dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
    </div>
  );
}
