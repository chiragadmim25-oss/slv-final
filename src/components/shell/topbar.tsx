"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, KeyRound, LogIn, LogOut, Menu, Settings } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import type { AppModule } from "@/lib/database.types";
import { DATE_RANGE_OPTIONS, parseDateRange } from "@/lib/date-range";
import { useDateRange } from "@/components/shell/date-range-context";
import { useCurrentUser, usePermissions } from "@/components/auth/auth-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GlobalSearch } from "@/components/shell/global-search";
import { NotificationsMenu } from "@/components/shell/notifications-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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

  const [reqOpen, setReqOpen] = React.useState(false);
  const [reqModule, setReqModule] = React.useState<AppModule>("matching");
  const [reqReason, setReqReason] = React.useState("");

  const attendanceMutation = useMutation({
    mutationFn: async (action: "check_in" | "check_out") => {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Attendance update failed");
      return json;
    },
    onSuccess: (_res, action) => {
      toast.success(action === "check_in" ? "Checked in for today" : "Checked out for today");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Attendance failed");
    },
  });

  const accessRequestMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: reqModule, reason: reqReason }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not submit request");
      return json;
    },
    onSuccess: () => {
      toast.success("Access request submitted");
      setReqOpen(false);
      setReqReason("");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Request failed");
    },
  });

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

      {/* Global search (Ctrl/Cmd+K) */}
      <GlobalSearch />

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

        {/* Live notifications bell */}
        <NotificationsMenu />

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
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                attendanceMutation.mutate("check_in");
              }}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Check in</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                attendanceMutation.mutate("check_out");
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Check out</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                setReqOpen(true);
              }}
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Request module access</span>
            </DropdownMenuItem>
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

      <Dialog open={reqOpen} onOpenChange={setReqOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request module access</DialogTitle>
            <DialogDescription>
              Submit an access request for an administrator to review.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              accessRequestMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">Module</label>
              <Select value={reqModule} onValueChange={(v) => setReqModule(v as AppModule)}>
                <SelectTrigger aria-label="Requested module">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="matching">Matching AI</SelectItem>
                  <SelectItem value="verification">Verification</SelectItem>
                  <SelectItem value="reports">Reports</SelectItem>
                  <SelectItem value="employees">Employees</SelectItem>
                  <SelectItem value="activity_log">Activity log</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="req-reason" className="text-slv-text mb-1 block text-xs font-semibold">
                Reason
              </label>
              <Input
                id="req-reason"
                placeholder="Explain why you need access to this module..."
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setReqOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={accessRequestMutation.isPending}>
                {accessRequestMutation.isPending ? "Submitting..." : "Submit request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </header>
  );
}
