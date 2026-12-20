"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, ChevronDown, LogOut, Menu, Search, Settings } from "lucide-react";
import { DATE_RANGE_OPTIONS, parseDateRange } from "@/lib/date-range";
import { useDateRange } from "@/components/shell/date-range-context";
import { useCurrentUser, usePermissions } from "@/components/auth/auth-context";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/ui/badge";

export interface TopbarProps {
  onOpenMobileMenu: () => void;
}

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name ?? "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }
  return (email ?? "SL").slice(0, 2).toUpperCase();
}

export function Topbar({ onOpenMobileMenu }: TopbarProps) {
  const { range, setRange, buildHref } = useDateRange();
  const { user, profile, role, signOut } = useCurrentUser();
  const { canView } = usePermissions();

  const displayName = profile?.fullName?.trim() || user?.email || "Team member";
  const displayRole = role?.name || "No role";
  const initials = getInitials(profile?.fullName, user?.email);

  return (
    <header className="slv-glass-card flex flex-wrap items-center gap-3 px-3.5 py-2.5 sm:flex-nowrap sm:px-4">
      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Open navigation menu"
        className="border-slv-glass-border-inner text-slv-text focus-visible:outline-slv-indigo flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border bg-white/95 shadow-[0_2px_8px_rgba(56,65,130,0.05)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 min-[1000px]:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      {/* Global search (visibly disabled until data screens are connected) */}
      <div
        className="relative order-3 w-full sm:order-none sm:flex-1"
        title="Global search will be enabled once data screens are connected in a later phase."
      >
        <Search
          className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          type="search"
          disabled
          aria-label="Search properties, leads, users (coming in a later phase)"
          placeholder="Search properties, leads, users..."
          className="border-slv-glass-border-inner text-slv-text placeholder:text-slv-text-muted/85 h-10 w-full cursor-not-allowed rounded-[12px] border bg-white/95 pr-20 pl-10 text-sm shadow-[0_2px_8px_rgba(56,65,130,0.04)]"
        />
        <span
          aria-hidden="true"
          className="text-slv-text-muted pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full border border-[#d9def4] bg-[#eef0fb] px-2 py-0.5 text-[10px] font-semibold"
        >
          Soon
        </span>
      </div>

      {/* Right-hand controls */}
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
        <div className="w-[144px] sm:w-[152px]">
          <Select
            value={String(range)}
            onValueChange={(value) => setRange(parseDateRange(value))}
          >
            <SelectTrigger aria-label="Select date range" className="h-10 rounded-[12px] bg-white/95">
              <SelectValue placeholder="Last 30 days" />
            </SelectTrigger>
            <SelectContent align="end">
              {DATE_RANGE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Notifications popover */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Notifications"
              className="border-slv-glass-border-inner text-slv-text focus-visible:outline-slv-indigo flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border bg-white/95 shadow-[0_2px_8px_rgba(56,65,130,0.05)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-slv-text text-sm font-bold">Notifications</h3>
              <StatusBadge status="Live" tone="indigo" />
            </div>
            <p className="text-slv-text-muted mt-3 text-sm leading-relaxed">
              No unread notifications right now. Alerts for new leads and assigned visits will
              appear here.
            </p>
          </PopoverContent>
        </Popover>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="focus-visible:outline-slv-indigo flex cursor-pointer items-center gap-2.5 rounded-[14px] px-1.5 py-1 text-left transition-colors hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span
                aria-hidden="true"
                className="bg-slv-indigo flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-[0_4px_12px_rgba(74,74,224,0.28)]"
              >
                {initials}
              </span>
              <span className="hidden min-w-0 leading-tight md:block">
                <span className="text-slv-text block max-w-[130px] truncate text-[13px] font-semibold">
                  {displayName}
                </span>
                <span className="text-slv-text-muted block max-w-[130px] truncate text-[11.5px]">
                  {displayRole}
                </span>
              </span>
              <ChevronDown
                className="text-slv-text-muted hidden h-3.5 w-3.5 shrink-0 md:block"
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>
              <div className="text-slv-text truncate text-sm font-semibold">{displayName}</div>
              <div className="text-slv-text-muted mt-0.5 truncate text-xs font-normal">
                {displayRole}
                {user?.email ? ` · ${user.email}` : ""}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {canView("settings") ? (
              <DropdownMenuItem asChild>
                <Link href={buildHref("/settings")}>
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                void signOut();
              }}
              className="text-status-red-text focus:bg-status-red-bg focus:text-status-red-text"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
