"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_GROUPS } from "@/lib/navigation";
import { useDateRange } from "@/components/shell/date-range-context";
import { usePermissions } from "@/components/auth/auth-context";
import { cn } from "@/lib/utils";

export interface SidebarProps {
  onNavigate?: () => void;
  className?: string;
}

export function BrandMark() {
  return (
    <div className="flex items-center gap-3 px-2 py-1">
      <div
        aria-hidden="true"
        className="bg-slv-navy flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[12px] font-bold tracking-wider text-white shadow-[0_6px_14px_rgba(15,23,46,0.22)]"
      >
        SLV
      </div>
      <div className="leading-tight">
        <div className="text-slv-text text-[14px] font-bold tracking-wide">SLV</div>
        <div className="text-slv-text-muted text-[10.5px] font-semibold tracking-[0.14em] uppercase">
          Properties
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate, className }: SidebarProps) {
  const pathname = usePathname();
  const { buildHref } = useDateRange();
  const { canView } = usePermissions();

  const visibleGroups = React.useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.module || canView(item.module)),
      })).filter((group) => group.items.length > 0),
    [canView],
  );

  return (
    <div className={cn("flex h-full flex-col gap-6", className)}>
      <Link
        href={buildHref("/dashboard")}
        onClick={onNavigate}
        className="focus-visible:outline-slv-indigo rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label="SLV Properties — Go to Dashboard"
      >
        <BrandMark />
      </Link>

      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto pr-0.5">
        {visibleGroups.map((group) => (
          <div key={group.id} role="group" aria-labelledby={`nav-group-${group.id}`}>
            <h2
              id={`nav-group-${group.id}`}
              className="text-slv-text-muted mb-2 px-3 text-[11px] font-semibold tracking-[0.1em] uppercase"
            >
              {group.label}
            </h2>
            <ul className="flex flex-col gap-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <li key={item.href}>
                    <Link
                      href={buildHref(item.href)}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "focus-visible:outline-slv-indigo flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[14px] font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2",
                        isActive
                          ? "slv-indigo-pill font-semibold text-white"
                          : "text-slv-text hover:bg-white/65",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          isActive ? "text-white" : "text-slv-text-muted",
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
