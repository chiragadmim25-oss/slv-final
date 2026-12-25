"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Download, FileSpreadsheet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useDateRange } from "@/components/shell/date-range-context";
import { GlassCard } from "@/components/ui/glass-card";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";

type ReportTab = "overview" | "leads" | "properties" | "team" | "revenue";

interface ReportsPayload {
  days: number;
  kpis: {
    leads: { total: number; changePct: number };
    appointments: { total: number; changePct: number };
    closedDeals: { total: number; changePct: number };
    conversionRate: number;
    totalRevenue: number;
  };
  bySource: Array<{ source: string; count: number; pct: number }>;
  funnel: Array<{ key: string; label: string; count: number }>;
  propertiesSummary: {
    total: number;
    active: number;
    pending: number;
    soldOrRented: number;
    avgDaysOnMarket: number;
    recent: Array<{
      id: string;
      title: string;
      property_type: string;
      locality: string;
      status: string;
      price: number;
    }>;
  };
  team: Array<{
    user_id: string;
    full_name: string;
    role_name: string;
    active_leads: number;
    visits_this_month: number;
    won_deals: number;
    conversion_pct: number;
  }>;
  deals: Array<{
    id: string;
    property_title: string;
    locality: string;
    customer_name: string;
    final_price: number;
    commission: number;
    closed_at: string;
  }>;
}

function DeltaLabel({ pct, days }: { pct: number; days: number }) {
  const neg = pct < 0;
  return (
    <span
      className={cn(
        "mt-1 inline-flex items-center gap-0.5 text-xs font-semibold",
        neg ? "text-status-red-text" : "text-status-green-text",
      )}
    >
      {neg ? (
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {Math.abs(pct)}% vs previous {days} days
    </span>
  );
}

export function ReportsView() {
  const { range, rangeLabel } = useDateRange();
  const [tab, setTab] = React.useState<ReportTab>("overview");

  const { data, isLoading, isError, error, refetch } = useQuery<ReportsPayload>({
    queryKey: ["reports", range],
    queryFn: async () => {
      const res = await fetch(`/api/reports?days=${range}&tab=${tab}`);
      const json = (await res.json()) as ReportsPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to load reports");
      return json;
    },
  });

  const maxFunnel = Math.max(1, data?.funnel[0]?.count ?? 1);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Reports"
        description={`Performance for the ${rangeLabel.toLowerCase()}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" asChild>
              <a href={`/api/reports?days=${range}&tab=${tab}&export=csv`} download>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </a>
            </Button>
            <Button asChild>
              <a href={`/api/reports?days=${range}&tab=${tab}&export=xlsx`} download>
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Export Excel
              </a>
            </Button>
          </div>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as ReportTab)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="leads">Leads</TabsTrigger>
          <TabsTrigger value="properties">Properties</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
        </TabsList>

        {isError ? (
          <ErrorState
            title="Could not load reports"
            description={error instanceof Error ? error.message : "Please try again."}
            onRetry={() => void refetch()}
          />
        ) : isLoading || !data ? (
          <div className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Skeleton className="h-28 rounded-[18px]" />
              <Skeleton className="h-28 rounded-[18px]" />
              <Skeleton className="h-28 rounded-[18px]" />
              <Skeleton className="h-28 rounded-[18px]" />
            </div>
            <Skeleton className="h-72 rounded-[22px]" />
          </div>
        ) : (
          <>
            <TabsContent value="overview" className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs font-medium">Total leads</p>
                  <p className="text-slv-text mt-1 text-3xl font-bold">{data.kpis.leads.total}</p>
                  <DeltaLabel pct={data.kpis.leads.changePct} days={range} />
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs font-medium">Appointments</p>
                  <p className="text-slv-text mt-1 text-3xl font-bold">
                    {data.kpis.appointments.total}
                  </p>
                  <DeltaLabel pct={data.kpis.appointments.changePct} days={range} />
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs font-medium">Closed deals</p>
                  <p className="text-slv-text mt-1 text-3xl font-bold">
                    {data.kpis.closedDeals.total}
                  </p>
                  <DeltaLabel pct={data.kpis.closedDeals.changePct} days={range} />
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs font-medium">Conversion</p>
                  <p className="text-slv-text mt-1 text-3xl font-bold">
                    {data.kpis.conversionRate}%
                  </p>
                  <p className="text-slv-text-muted mt-1 text-xs">Leads to closed deals</p>
                </GlassCard>
              </div>

              <div className="grid min-w-0 gap-5 lg:grid-cols-2">
                <GlassCard className="min-w-0 p-5">
                  <h2 className="text-slv-text mb-4 text-lg font-bold tracking-tight">
                    Leads by source
                  </h2>
                  {data.bySource.length === 0 ? (
                    <p className="text-slv-text-muted py-6 text-sm">
                      No leads created in this period.
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      {data.bySource.map((s) => (
                        <div key={s.source} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slv-text capitalize">
                              {s.source.replace(/_/g, " ")}
                            </span>
                            <span className="text-slv-text">
                              {s.pct}% ({s.count})
                            </span>
                          </div>
                          <ProgressBar value={s.pct} />
                        </div>
                      ))}
                    </div>
                  )}
                </GlassCard>

                <GlassCard className="min-w-0 p-5">
                  <h2 className="text-slv-text mb-4 text-lg font-bold tracking-tight">
                    Sales funnel
                  </h2>
                  <div className="space-y-3.5">
                    {data.funnel.map((stage) => {
                      const pct = Math.round((stage.count / maxFunnel) * 100);
                      return (
                        <div key={stage.key} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-slv-text">{stage.label}</span>
                            <span className="text-slv-text">{stage.count}</span>
                          </div>
                          <ProgressBar value={pct} />
                        </div>
                      );
                    })}
                  </div>
                </GlassCard>
              </div>
            </TabsContent>

            <TabsContent value="leads">
              <GlassCard className="min-w-0 p-5">
                <h2 className="text-slv-text mb-4 text-lg font-bold tracking-tight">
                  Lead sources &amp; stage progression
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#e5e8f7] text-xs">
                        <th className="py-2.5 pr-4 font-semibold">Source</th>
                        <th className="py-2.5 pr-4 font-semibold">Leads</th>
                        <th className="py-2.5 font-semibold">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.bySource.map((s) => (
                        <tr key={s.source} className="border-b border-[#eef0fb] last:border-b-0">
                          <td className="text-slv-text py-3 pr-4 text-xs font-semibold capitalize">
                            {s.source.replace(/_/g, " ")}
                          </td>
                          <td className="text-slv-text py-3 pr-4 text-xs">{s.count}</td>
                          <td className="text-slv-text-muted py-3 text-xs">{s.pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            </TabsContent>

            <TabsContent value="properties" className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs">Total listings</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.propertiesSummary.total}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs">Active</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.propertiesSummary.active}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs">Sold or rented</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.propertiesSummary.soldOrRented}
                  </p>
                </GlassCard>
                <GlassCard variant="inner" className="p-4">
                  <p className="text-slv-text-muted text-xs">Avg days on market</p>
                  <p className="text-slv-text mt-1 text-2xl font-bold">
                    {data.propertiesSummary.avgDaysOnMarket} days
                  </p>
                </GlassCard>
              </div>

              <GlassCard className="min-w-0 p-5">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#e5e8f7] text-xs">
                        <th className="py-2.5 pr-4 font-semibold">Property</th>
                        <th className="py-2.5 pr-4 font-semibold">Type</th>
                        <th className="py-2.5 pr-4 font-semibold">Locality</th>
                        <th className="py-2.5 pr-4 font-semibold">Price</th>
                        <th className="py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.propertiesSummary.recent.map((p) => (
                        <tr key={p.id} className="border-b border-[#eef0fb] last:border-b-0">
                          <td className="text-slv-text py-3 pr-4 text-xs font-semibold">
                            {p.title}
                          </td>
                          <td className="text-slv-text-muted py-3 pr-4 text-xs capitalize">
                            {p.property_type}
                          </td>
                          <td className="text-slv-text-muted py-3 pr-4 text-xs">{p.locality}</td>
                          <td className="text-slv-text py-3 pr-4 text-xs font-semibold">
                            {formatInr(Number(p.price))}
                          </td>
                          <td className="py-3">
                            <StatusBadge status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            </TabsContent>

            <TabsContent value="team">
              <GlassCard className="min-w-0 p-5">
                <h2 className="text-slv-text mb-4 text-lg font-bold tracking-tight">
                  Team performance
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#e5e8f7] text-xs">
                        <th className="py-2.5 pr-4 font-semibold">Employee</th>
                        <th className="py-2.5 pr-4 font-semibold">Role</th>
                        <th className="py-2.5 pr-4 font-semibold">Active leads</th>
                        <th className="py-2.5 pr-4 font-semibold">Visits (month)</th>
                        <th className="py-2.5 pr-4 font-semibold">Won deals</th>
                        <th className="py-2.5 font-semibold">Conversion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.team.map((t) => (
                        <tr key={t.user_id} className="border-b border-[#eef0fb] last:border-b-0">
                          <td className="text-slv-text py-3 pr-4 text-xs font-semibold">
                            {t.full_name}
                          </td>
                          <td className="text-slv-text-muted py-3 pr-4 text-xs">{t.role_name}</td>
                          <td className="text-slv-text py-3 pr-4 text-xs">{t.active_leads}</td>
                          <td className="text-slv-text py-3 pr-4 text-xs">
                            {t.visits_this_month}
                          </td>
                          <td className="text-slv-text py-3 pr-4 text-xs">{t.won_deals}</td>
                          <td className="text-slv-text py-3 text-xs font-semibold">
                            {t.conversion_pct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>
            </TabsContent>

            <TabsContent value="revenue" className="space-y-5">
              <GlassCard variant="inner" className="p-4">
                <p className="text-slv-text-muted text-xs font-medium">
                  Total deal value ({rangeLabel.toLowerCase()})
                </p>
                <p className="text-slv-text mt-1 text-3xl font-bold">
                  {formatInr(data.kpis.totalRevenue)}
                </p>
              </GlassCard>

              <GlassCard className="min-w-0 p-5">
                <h2 className="text-slv-text mb-4 text-lg font-bold tracking-tight">
                  Closed deals
                </h2>
                {data.deals.length === 0 ? (
                  <p className="text-slv-text-muted py-6 text-sm">
                    No closed deals in this period.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="text-slv-text-muted border-b border-[#e5e8f7] text-xs">
                          <th className="py-2.5 pr-4 font-semibold">Closed date</th>
                          <th className="py-2.5 pr-4 font-semibold">Property</th>
                          <th className="py-2.5 pr-4 font-semibold">Customer</th>
                          <th className="py-2.5 pr-4 font-semibold">Final price</th>
                          <th className="py-2.5 font-semibold">Commission</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.deals.map((d) => (
                          <tr key={d.id} className="border-b border-[#eef0fb] last:border-b-0">
                            <td className="text-slv-text-muted py-3 pr-4 text-xs">
                              {new Intl.DateTimeFormat("en-IN", {
                                timeZone: "Asia/Kolkata",
                                dateStyle: "medium",
                              }).format(new Date(d.closed_at))}
                            </td>
                            <td className="text-slv-text py-3 pr-4 text-xs font-semibold">
                              {d.property_title} · {d.locality}
                            </td>
                            <td className="text-slv-text-muted py-3 pr-4 text-xs">
                              {d.customer_name}
                            </td>
                            <td className="text-slv-text py-3 pr-4 text-xs font-semibold">
                              {formatInr(d.final_price)}
                            </td>
                            <td className="text-slv-text-muted py-3 text-xs">
                              {d.commission > 0 ? formatInr(d.commission) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </GlassCard>
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
