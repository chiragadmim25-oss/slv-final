"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Plus,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCurrentUser, usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { GlassCard } from "@/components/ui/glass-card";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ListingType } from "@/lib/database.types";

interface KpiMetric {
  total: number;
  active?: number;
  current: number;
  previous: number;
  current_value?: number;
  changePct: number;
}

interface SeriesPoint {
  day: string;
  leads: number;
  appointments: number;
  deals: number;
}

interface UpcomingAppt {
  id: string;
  scheduled_at: string;
  status: string;
  property: { id: string; title: string; locality: string } | null;
  customer: { id: string; full_name: string } | null;
}

interface RecentProp {
  id: string;
  title: string;
  locality: string;
  status: string;
  price_inr: number;
  listing_type: ListingType;
  cover_url: string | null;
}

interface AdminBlock {
  counters: {
    active_users: number;
    properties_to_verify: number;
    access_requests: number;
    documents_expiring: number;
  };
  team: Array<{
    id: string;
    full_name: string | null;
    email: string | null;
    role_name: string;
    access_summary: string;
    status: string;
    last_sign_in_at: string | null;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entity_table: string;
    entity_label: string | null;
    actor_name: string;
    created_at: string;
  }>;
}

interface DashboardPayload {
  days: number;
  kpis: {
    properties: KpiMetric;
    leads: KpiMetric;
    appointments: KpiMetric;
    closed_deals: KpiMetric;
  };
  series: SeriesPoint[];
  upcomingAppointments: UpcomingAppt[];
  recentProperties: RecentProp[];
  admin: AdminBlock | null;
}

function getKolkataDayKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatAppointmentWhen(iso: string): string {
  const dt = new Date(iso);
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const key = getKolkataDayKey(dt);
  const timeStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(dt)
    .toUpperCase();

  if (key === getKolkataDayKey(now)) return `Today, ${timeStr}`;
  if (key === getKolkataDayKey(tomorrow)) return `Tomorrow, ${timeStr}`;
  const dayStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(dt);
  return `${dayStr}, ${timeStr}`;
}

function formatShortKolkataDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(dt);
}

function formatLastActive(iso: string | null): string {
  if (!iso) return "Not joined";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

function KpiSparkCard({
  label,
  value,
  changePct,
  color,
  points,
  testId,
}: {
  label: string;
  value: number;
  changePct: number;
  color: string;
  points: Array<{ idx: number; v: number }>;
  testId: string;
}) {
  const isNegative = changePct < 0;
  return (
    <GlassCard variant="inner" className="flex flex-col justify-between gap-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-slv-text-muted text-xs font-medium">{label}</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              data-testid={testId}
              className="text-slv-text text-[28px] leading-none font-bold tracking-tight"
            >
              {value}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-xs font-semibold",
                isNegative ? "text-status-red-text" : "text-status-green-text",
              )}
            >
              {isNegative ? (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {Math.abs(changePct)}%
            </span>
          </div>
        </div>
      </div>
      <div className="h-10 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points}>
            <Line
              type="monotone"
              dataKey="v"
              stroke={color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </GlassCard>
  );
}

export function DashboardView() {
  const { profile, role } = useCurrentUser();
  const { can, canView } = usePermissions();
  const { range, rangeLabel, buildHref } = useDateRange();

  const firstName = profile?.fullName?.trim().split(/\s+/)[0] || "there";
  const canCreateProperty = can("properties", "create");
  const canCreateLead = can("leads", "create");
  const canViewMatching = canView("matching");
  const canInviteUser = can("employees", "create");
  const canViewUsersRoles = canView("users_roles");

  const { data, isLoading, isError, error, refetch } = useQuery<DashboardPayload>({
    queryKey: ["dashboard", range],
    queryFn: async () => {
      const res = await fetch(`/api/dashboard?days=${range}`);
      const json = (await res.json()) as DashboardPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to load dashboard");
      return json;
    },
  });

  const seriesTotals = React.useMemo(() => {
    const s = data?.series ?? [];
    return s.reduce(
      (acc, pt) => ({
        leads: acc.leads + pt.leads,
        appointments: acc.appointments + pt.appointments,
        deals: acc.deals + pt.deals,
      }),
      { leads: 0, appointments: 0, deals: 0 },
    );
  }, [data?.series]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Here's what is happening with SLV Properties today."
        actions={
          canCreateProperty ? (
            <Button asChild>
              <Link href={buildHref("/properties/new")}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Post property
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              disabled
              title={`Disabled: ${role?.name ?? "Your role"} cannot create properties.`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Post property
            </Button>
          )
        }
      />

      {isError ? (
        <ErrorState
          title="Could not load dashboard"
          description={error instanceof Error ? error.message : "Please try again."}
          onRetry={() => void refetch()}
        />
      ) : isLoading || !data ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Skeleton className="h-28 rounded-[18px]" />
            <Skeleton className="h-28 rounded-[18px]" />
            <Skeleton className="h-28 rounded-[18px]" />
            <Skeleton className="h-28 rounded-[18px]" />
          </div>
          <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
            <Skeleton className="h-72 rounded-[22px]" />
            <Skeleton className="h-72 rounded-[22px]" />
          </div>
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiSparkCard
              label="Total properties"
              value={data.kpis.properties.total}
              changePct={data.kpis.properties.changePct}
              color="#4A4AE0"
              points={data.series.map((pt, idx) => ({
                idx,
                v: pt.leads + pt.deals,
              }))}
              testId="kpi-properties-total"
            />
            <KpiSparkCard
              label="Total leads"
              value={data.kpis.leads.total}
              changePct={data.kpis.leads.changePct}
              color="#15803D"
              points={data.series.map((pt, idx) => ({ idx, v: pt.leads }))}
              testId="kpi-leads-total"
            />
            <KpiSparkCard
              label="Appointments"
              value={data.kpis.appointments.total}
              changePct={data.kpis.appointments.changePct}
              color="#4A4AE0"
              points={data.series.map((pt, idx) => ({ idx, v: pt.appointments }))}
              testId="kpi-appointments-total"
            />
            <KpiSparkCard
              label="Closed deals"
              value={data.kpis.closed_deals.total}
              changePct={data.kpis.closed_deals.changePct}
              color="#15803D"
              points={data.series.map((pt, idx) => ({ idx, v: pt.deals }))}
              testId="kpi-deals-total"
            />
          </div>

          {/* Row 2: Business overview + Upcoming appointments */}
          <div className="grid min-w-0 gap-5 lg:grid-cols-[2fr_1fr]">
            <GlassCard className="min-w-0 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-slv-text text-lg font-bold tracking-tight">
                    Business overview
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-4 text-xs font-medium">
                    <span className="text-slv-text flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#4A4AE0]" aria-hidden="true" />
                      Leads
                    </span>
                    <span className="text-slv-text flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#D97706]" aria-hidden="true" />
                      Appointments
                    </span>
                    <span className="text-slv-text flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#15803D]" aria-hidden="true" />
                      Deals
                    </span>
                  </div>
                </div>
                <span className="text-slv-indigo text-xs font-semibold">{rangeLabel}</span>
              </div>

              <p className="sr-only">
                Over the {rangeLabel.toLowerCase()}, there were {seriesTotals.leads} leads,{" "}
                {seriesTotals.appointments} appointments, and {seriesTotals.deals} closed deals.
              </p>

              <div className="h-56 w-full" aria-label="Business overview line chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.series}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#e5e8f7" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tickFormatter={formatShortKolkataDay}
                      tick={{ fontSize: 11, fill: "#4A5578" }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#4A5578" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      labelFormatter={(label: unknown) => formatShortKolkataDay(String(label ?? ""))}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#d9def4",
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="leads"
                      name="Leads"
                      stroke="#4A4AE0"
                      strokeWidth={2.25}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="appointments"
                      name="Appointments"
                      stroke="#D97706"
                      strokeWidth={2.25}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="deals"
                      name="Deals"
                      stroke="#15803D"
                      strokeWidth={2.25}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            <GlassCard className="min-w-0 p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-slv-text text-lg font-bold tracking-tight">
                  Upcoming appointments
                </h2>
                <Link
                  href={buildHref("/appointments")}
                  className="text-slv-indigo text-xs font-semibold hover:underline"
                >
                  View all
                </Link>
              </div>

              {data.upcomingAppointments.length === 0 ? (
                <p className="text-slv-text-muted py-10 text-center text-sm">
                  No upcoming visits scheduled.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.upcomingAppointments.map((appt) => (
                    <div
                      key={appt.id}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-[#e5e8f7] bg-white/80 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-slv-text truncate text-sm font-semibold">
                          {appt.property?.title ?? "Site visit"}
                        </p>
                        <p className="text-slv-text-muted truncate text-xs">
                          {appt.property?.locality ?? appt.customer?.full_name ?? "Bangalore"} ·{" "}
                          {formatAppointmentWhen(appt.scheduled_at)}
                        </p>
                      </div>
                      <StatusBadge
                        status={appt.status}
                        tone={appt.status === "confirmed" ? "green" : "amber"}
                      />
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          </div>

          {/* Row 3: Recent properties + Quick actions */}
          <div className="grid min-w-0 gap-5 lg:grid-cols-[2fr_1fr]">
            <GlassCard className="min-w-0 p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-slv-text text-lg font-bold tracking-tight">
                  Recent properties
                </h2>
                <Link
                  href={buildHref("/properties")}
                  className="text-slv-indigo text-xs font-semibold hover:underline"
                >
                  View all
                </Link>
              </div>

              {data.recentProperties.length === 0 ? (
                <p className="text-slv-text-muted py-8 text-center text-sm">
                  No properties added yet.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  {data.recentProperties.map((prop) => (
                    <Link
                      key={prop.id}
                      href={buildHref(`/properties/${prop.id}`)}
                      className="group flex flex-col overflow-hidden rounded-[16px] border border-[#e5e8f7] bg-white/85 transition-shadow hover:shadow-md"
                    >
                      <div className="flex h-28 w-full items-center justify-center overflow-hidden bg-[#dfe4fb]/70">
                        {prop.cover_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={prop.cover_url}
                            alt={prop.title}
                            className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                          />
                        ) : (
                          <Building2 className="text-slv-text-muted h-7 w-7" aria-hidden="true" />
                        )}
                      </div>
                      <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-slv-text truncate text-sm font-bold">{prop.title}</p>
                            <p className="text-slv-text-muted truncate text-xs">{prop.locality}</p>
                          </div>
                          <StatusBadge status={prop.status} />
                        </div>
                        <p className="text-slv-text text-sm font-bold">
                          {formatInr(prop.price_inr, prop.listing_type)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </GlassCard>

            <GlassCard className="min-w-0 p-5">
              <h2 className="text-slv-text mb-3 text-lg font-bold tracking-tight">Quick actions</h2>
              <div className="grid grid-cols-2 gap-3">
                {canCreateProperty ? (
                  <Link
                    href={buildHref("/properties/new")}
                    className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/85 p-4 text-center text-xs font-semibold text-[#1B2540] transition-colors hover:bg-white"
                  >
                    <Building2 className="text-slv-indigo h-5 w-5" aria-hidden="true" />
                    Post property
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Your role cannot create properties."
                    className="flex cursor-not-allowed flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/50 p-4 text-center text-xs font-semibold text-[#4A5578] opacity-60"
                  >
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                    Post property
                  </button>
                )}

                {canCreateLead ? (
                  <Link
                    href={buildHref("/leads")}
                    className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/85 p-4 text-center text-xs font-semibold text-[#1B2540] transition-colors hover:bg-white"
                  >
                    <UserPlus className="text-slv-indigo h-5 w-5" aria-hidden="true" />
                    Add lead
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Your role cannot create leads."
                    className="flex cursor-not-allowed flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/50 p-4 text-center text-xs font-semibold text-[#4A5578] opacity-60"
                  >
                    <UserPlus className="h-5 w-5" aria-hidden="true" />
                    Add lead
                  </button>
                )}

                {canViewMatching ? (
                  <Link
                    href={buildHref("/matching")}
                    className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/85 p-4 text-center text-xs font-semibold text-[#1B2540] transition-colors hover:bg-white"
                  >
                    <Sparkles className="text-slv-indigo h-5 w-5" aria-hidden="true" />
                    Check matches
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Your role cannot view Matching AI."
                    className="flex cursor-not-allowed flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/50 p-4 text-center text-xs font-semibold text-[#4A5578] opacity-60"
                  >
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                    Check matches
                  </button>
                )}

                {canInviteUser ? (
                  <Link
                    href={buildHref("/employees")}
                    className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/85 p-4 text-center text-xs font-semibold text-[#1B2540] transition-colors hover:bg-white"
                  >
                    <UserPlus className="text-slv-indigo h-5 w-5" aria-hidden="true" />
                    Invite user
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title="Your role cannot invite users."
                    className="flex cursor-not-allowed flex-col items-center justify-center gap-2 rounded-[14px] border border-[#e5e8f7] bg-white/50 p-4 text-center text-xs font-semibold text-[#4A5578] opacity-60"
                  >
                    <UserPlus className="h-5 w-5" aria-hidden="true" />
                    Invite user
                  </button>
                )}
              </div>
            </GlassCard>
          </div>

          {/* Row 4: Admin management (only for users who can view Users & roles) */}
          {canViewUsersRoles && data.admin ? (
            <GlassCard className="min-w-0 space-y-4 p-5" data-testid="admin-management-block">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-slv-text text-lg font-bold tracking-tight">
                    Admin management
                  </h2>
                  <p className="text-slv-text-muted text-xs">
                    Control who can see and change what
                  </p>
                </div>
                {canInviteUser ? (
                  <Button asChild size="sm">
                    <Link href={buildHref("/employees")}>Invite user</Link>
                  </Button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <GlassCard variant="inner" className="p-3.5">
                  <p className="text-slv-text-muted text-xs">Active users</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.admin.counters.active_users}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-3.5">
                  <p className="text-slv-text-muted text-xs">Properties to verify</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.admin.counters.properties_to_verify}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-3.5">
                  <p className="text-slv-text-muted text-xs">Access requests</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.admin.counters.access_requests}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-3.5">
                  <p className="text-slv-text-muted text-xs">Documents expiring</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.admin.counters.documents_expiring}
                  </p>
                </GlassCard>
              </div>

              <div className="grid min-w-0 gap-5 lg:grid-cols-[2fr_1fr]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#e5e8f7]">
                        <th className="py-2 pr-3 font-semibold">User</th>
                        <th className="py-2 pr-3 font-semibold">Role</th>
                        <th className="py-2 pr-3 font-semibold">Access</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 pr-3 font-semibold">Last active</th>
                        <th className="py-2 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.admin.team.map((u) => (
                        <tr key={u.id} className="border-b border-[#eef0fb] last:border-b-0">
                          <td className="text-slv-text py-2.5 pr-3 font-semibold">
                            {u.full_name || u.email || "User"}
                          </td>
                          <td className="text-slv-text-muted py-2.5 pr-3">{u.role_name}</td>
                          <td className="text-slv-text-muted py-2.5 pr-3">{u.access_summary}</td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge status={u.status} />
                          </td>
                          <td className="text-slv-text-muted py-2.5 pr-3">
                            {formatLastActive(u.last_sign_in_at)}
                          </td>
                          <td className="py-2.5 text-right">
                            <Link
                              href={buildHref("/employees")}
                              className="text-slv-indigo font-semibold hover:underline"
                            >
                              Edit
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-slv-text text-sm font-bold">Recent admin activity</h3>
                    <Link
                      href={buildHref("/activity-log")}
                      className="text-slv-indigo text-xs font-semibold hover:underline"
                    >
                      Activity log
                    </Link>
                  </div>
                  {data.admin.recentActivity.length === 0 ? (
                    <p className="text-slv-text-muted text-xs">No recent activity.</p>
                  ) : (
                    <div className="space-y-2">
                      {data.admin.recentActivity.map((act) => (
                        <div
                          key={act.id}
                          className="rounded-[12px] border border-[#e5e8f7] bg-white/80 p-2.5"
                        >
                          <p className="text-slv-text truncate text-xs font-semibold">
                            {act.action} {act.entity_table}: {act.entity_label ?? "Record"}
                          </p>
                          <p className="text-slv-text-muted mt-0.5 text-[11px]">
                            By {act.actor_name} · {formatLastActive(act.created_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </GlassCard>
          ) : null}
        </>
      )}
    </div>
  );
}
