"use client";

import * as React from "react";
import { Download, History, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { GlassCard } from "@/components/ui/glass-card";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ActivityRow {
  id: number;
  actor_id: string | null;
  actor_name: string;
  module: string;
  action: string;
  action_summary: string;
  entity_table: string;
  label: string | null;
  details: string;
  created_at: string;
}

interface ActivityPayload {
  rows: ActivityRow[];
  total: number;
  page: number;
  pageSize: number;
  users: Array<{ id: string; name: string }>;
}

const MODULE_LABELS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All modules" },
  { value: "properties", label: "Properties" },
  { value: "leads", label: "Leads" },
  { value: "appointments", label: "Appointments" },
  { value: "customers", label: "Customers" },
  { value: "matching", label: "Matching" },
  { value: "verification", label: "Verification" },
  { value: "users_roles", label: "Users & roles" },
  { value: "employees", label: "Employees" },
  { value: "settings", label: "Settings" },
];

function formatKolkataTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function ActivityLogView() {
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [actorId, setActorId] = React.useState("all");
  const [moduleFilter, setModuleFilter] = React.useState("all");
  const [days, setDays] = React.useState<"7" | "30" | "90" | "all">("30");
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(t);
  }, [search]);

  const queryParams = React.useMemo(() => {
    const sp = new URLSearchParams();
    if (debounced) sp.set("q", debounced);
    if (actorId !== "all") sp.set("actorId", actorId);
    if (moduleFilter !== "all") sp.set("module", moduleFilter);
    sp.set("days", days);
    sp.set("page", String(page));
    sp.set("pageSize", "20");
    return sp.toString();
  }, [actorId, days, debounced, moduleFilter, page]);

  const { data, isLoading, isError, error, refetch } = useQuery<ActivityPayload>({
    queryKey: ["activity-log", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/activity-log?${queryParams}`);
      const json = (await res.json()) as ActivityPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to load activity log");
      return json;
    },
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Activity log"
        description="Every change, who made it and when"
        actions={
          <Button asChild>
            <a href={`/api/activity-log?${queryParams}&export=csv`} download>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export log
            </a>
          </Button>
        }
      />

      <GlassCard className="min-w-0 space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activity"
              aria-label="Search activity"
              className="pl-9"
            />
          </div>

          <div className="w-40">
            <Select
              value={actorId}
              onValueChange={(v) => {
                setActorId(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by user">
                <SelectValue placeholder="User" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All users</SelectItem>
                {(data?.users ?? []).map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select
              value={moduleFilter}
              onValueChange={(v) => {
                setModuleFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by module">
                <SelectValue placeholder="Module" />
              </SelectTrigger>
              <SelectContent>
                {MODULE_LABELS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-36">
            <Select
              value={days}
              onValueChange={(v) => {
                setDays(v as "7" | "30" | "90" | "all");
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by date range">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {isError ? (
          <ErrorState
            title="Could not load activity log"
            description={error instanceof Error ? error.message : "Please try again."}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-10 w-full rounded-[12px]" />
            <Skeleton className="h-10 w-full rounded-[12px]" />
            <Skeleton className="h-10 w-full rounded-[12px]" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden="true" />}
            title="No matching activity"
            description="Changes across properties, leads, verification, users, and settings will appear here."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="text-slv-text-muted border-b border-[#e5e8f7] text-xs">
                    <th className="py-2.5 pr-4 font-semibold">Time</th>
                    <th className="py-2.5 pr-4 font-semibold">User</th>
                    <th className="py-2.5 pr-4 font-semibold">Action</th>
                    <th className="py-2.5 pr-4 font-semibold">Module</th>
                    <th className="py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-[#eef0fb] last:border-b-0">
                      <td className="text-slv-text-muted py-3 pr-4 text-xs whitespace-nowrap">
                        {formatKolkataTime(row.created_at)}
                      </td>
                      <td className="text-slv-text py-3 pr-4 text-xs font-semibold whitespace-nowrap">
                        {row.actor_name}
                      </td>
                      <td className="text-slv-text py-3 pr-4 text-xs whitespace-nowrap">
                        {row.action_summary}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={row.module} />
                      </td>
                      <td className="text-slv-text-muted py-3 text-xs">{row.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e8f7] pt-3 text-xs">
              <span className="text-slv-text-muted">
                Showing {rows.length} of {total} · Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </GlassCard>
    </div>
  );
}
