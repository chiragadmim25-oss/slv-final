import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { reportsQuerySchema } from "@/lib/validators/phase9";
import { computePercentChange } from "@/lib/validators/dashboard";
import { buildSafeCsv, buildSafeExcelXml } from "@/lib/export";

interface OverviewRpc {
  by_source: Record<string, number>;
  funnel: {
    leads: number;
    contacted: number;
    site_visit: number;
    appointments: number;
    negotiation: number;
    closed_won: number;
  };
  conversion_rate: number;
  total_revenue: number;
}

export async function GET(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", { m: "reports", a: "view" });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view reports" },
        { status: 403 },
      );
    }

    const sp = request.nextUrl.searchParams;
    const exportKind = sp.get("export");
    const parsed = reportsQuerySchema.safeParse({
      days: sp.get("days") ?? "30",
      tab: sp.get("tab") ?? "overview",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid report parameters" },
        { status: 400 },
      );
    }

    const { days, tab } = parsed.data;
    const nowMs = Date.now();
    const curIso = new Date(nowMs - days * 86_400_000).toISOString();
    const prevIso = new Date(nowMs - 2 * days * 86_400_000).toISOString();

    const [
      overviewRes,
      prevLeadsRes,
      prevApptsRes,
      prevDealsRes,
      propsRes,
      teamRes,
      dealsRes,
    ] = await Promise.all([
      sb.rpc("report_overview", { p_days: days }),
      sb
        .from("leads")
        .select("id", { count: "exact", head: true })
        .gte("created_at", prevIso)
        .lt("created_at", curIso),
      sb
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .gte("scheduled_at", prevIso)
        .lt("scheduled_at", curIso),
      sb
        .from("deals")
        .select("id", { count: "exact", head: true })
        .gte("closed_at", prevIso)
        .lt("closed_at", curIso),
      sb
        .from("properties")
        .select("id, title, property_type, locality, status, price, created_at, sold_at")
        .order("created_at", { ascending: false }),
      sb.from("employee_performance").select("*"),
      sb
        .from("deals")
        .select("id, property_id, customer_id, final_price, commission, closed_at")
        .gte("closed_at", curIso)
        .order("closed_at", { ascending: false }),
    ]);

    if (overviewRes.error) throw overviewRes.error;
    if (prevLeadsRes.error) throw prevLeadsRes.error;
    if (prevApptsRes.error) throw prevApptsRes.error;
    if (prevDealsRes.error) throw prevDealsRes.error;
    if (propsRes.error) throw propsRes.error;
    if (teamRes.error) throw teamRes.error;
    if (dealsRes.error) throw dealsRes.error;

    const overview = overviewRes.data as unknown as OverviewRpc;

    // Monotonic narrowing funnel (each stage <= previous stage)
    const rawFunnel = [
      { key: "leads", label: "Leads", count: Number(overview.funnel.leads ?? 0) },
      { key: "contacted", label: "Contacted", count: Number(overview.funnel.contacted ?? 0) },
      { key: "site_visit", label: "Site visit", count: Number(overview.funnel.site_visit ?? 0) },
      { key: "negotiation", label: "Negotiation", count: Number(overview.funnel.negotiation ?? 0) },
      { key: "closed_won", label: "Closed deals", count: Number(overview.funnel.closed_won ?? 0) },
    ];
    const funnel: Array<{ key: string; label: string; count: number }> = [];
    for (const step of rawFunnel) {
      const prevMax = funnel.length > 0 ? funnel[funnel.length - 1]!.count : step.count;
      funnel.push({
        key: step.key,
        label: step.label,
        count: Math.min(step.count, prevMax),
      });
    }

    const totalLeads = Number(overview.funnel.leads ?? 0);
    const totalAppts = Number(overview.funnel.appointments ?? 0);
    const totalDeals = Number(overview.funnel.closed_won ?? 0);

    const kpis = {
      leads: {
        total: totalLeads,
        changePct: computePercentChange(totalLeads, prevLeadsRes.count ?? 0),
      },
      appointments: {
        total: totalAppts,
        changePct: computePercentChange(totalAppts, prevApptsRes.count ?? 0),
      },
      closedDeals: {
        total: totalDeals,
        changePct: computePercentChange(totalDeals, prevDealsRes.count ?? 0),
      },
      conversionRate: Number(overview.conversion_rate ?? 0),
      totalRevenue: Number(overview.total_revenue ?? 0),
    };

    const bySource = Object.entries(overview.by_source ?? {})
      .map(([source, count]) => ({
        source,
        count: Number(count ?? 0),
        pct: totalLeads > 0 ? Math.round((Number(count ?? 0) / totalLeads) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const allProps = propsRes.data ?? [];
    const soldProps = allProps.filter((p) => p.sold_at);
    const avgDaysOnMarket =
      soldProps.length > 0
        ? Math.round(
            soldProps.reduce((sum, p) => {
              const diff = new Date(p.sold_at!).getTime() - new Date(p.created_at).getTime();
              return sum + Math.max(0, diff / 86_400_000);
            }, 0) / soldProps.length,
          )
        : 0;

    const propertiesSummary = {
      total: allProps.length,
      active: allProps.filter((p) => p.status === "active").length,
      pending: allProps.filter((p) =>
        ["draft", "pending_verification", "in_review"].includes(p.status),
      ).length,
      soldOrRented: allProps.filter((p) => p.status === "sold" || p.status === "rented").length,
      avgDaysOnMarket,
      recent: allProps.slice(0, 20),
    };

    const team = (teamRes.data ?? []).map((t) => ({
      user_id: t.user_id,
      full_name: t.full_name || t.email || "Team member",
      role_name: t.role_name || "No role",
      active_leads: Number(t.active_leads ?? 0),
      visits_this_month: Number(t.visits ?? 0),
      won_deals: Number(t.closed_deals ?? 0),
      conversion_pct: Number(t.conversion_rate ?? 0),
    }));

    const propMap = new Map(allProps.map((p) => [p.id, p]));
    const dealCustomerIds = Array.from(
      new Set(
        (dealsRes.data ?? [])
          .map((d) => d.customer_id)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const customerMap = new Map<string, string>();
    if (dealCustomerIds.length > 0) {
      const { data: custRows } = await sb
        .from("customers")
        .select("id, full_name")
        .in("id", dealCustomerIds);
      for (const c of custRows ?? []) {
        customerMap.set(c.id, c.full_name);
      }
    }

    const deals = (dealsRes.data ?? []).map((d) => {
      const prop = d.property_id ? propMap.get(d.property_id) : undefined;
      return {
        id: d.id,
        property_title: prop?.title ?? "Property",
        locality: prop?.locality ?? "Bangalore",
        customer_name: d.customer_id ? (customerMap.get(d.customer_id) ?? "Buyer") : "Buyer",
        final_price: Number(d.final_price ?? 0),
        commission: Number(d.commission ?? 0),
        closed_at: d.closed_at,
      };
    });

    if (exportKind === "csv" || exportKind === "xlsx") {
      let headers: string[] = [];
      let exportRows: unknown[][] = [];

      if (tab === "team") {
        headers = ["Employee", "Role", "Active leads", "Visits (month)", "Won deals", "Conversion %"];
        exportRows = team.map((t) => [
          t.full_name,
          t.role_name,
          t.active_leads,
          t.visits_this_month,
          t.won_deals,
          t.conversion_pct,
        ]);
      } else if (tab === "revenue") {
        headers = ["Closed Date (IST)", "Property", "Locality", "Customer", "Final Price (INR)", "Commission (INR)"];
        exportRows = deals.map((d) => [
          new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" }).format(
            new Date(d.closed_at),
          ),
          d.property_title,
          d.locality,
          d.customer_name,
          d.final_price,
          d.commission,
        ]);
      } else if (tab === "properties") {
        headers = ["Property", "Type", "Locality", "Status", "Price (INR)"];
        exportRows = propertiesSummary.recent.map((p) => [
          p.title,
          p.property_type,
          p.locality,
          p.status,
          Number(p.price),
        ]);
      } else {
        headers = ["Metric", "Count / Value"];
        exportRows = [
          ["Total leads", kpis.leads.total],
          ["Appointments", kpis.appointments.total],
          ["Closed deals", kpis.closedDeals.total],
          ["Conversion rate (%)", kpis.conversionRate],
          ["Total revenue (INR)", kpis.totalRevenue],
          ...funnel.map((f) => [`Funnel: ${f.label}`, f.count]),
          ...bySource.map((s) => [`Source: ${s.source}`, s.count]),
        ];
      }

      if (exportKind === "csv") {
        const csv = buildSafeCsv(headers, exportRows);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="slv-report-${tab}-${days}d.csv"`,
          },
        });
      }

      const xml = buildSafeExcelXml(`SLV ${tab} (${days}d)`, headers, exportRows);
      return new NextResponse(xml, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": `attachment; filename="slv-report-${tab}-${days}d.xls"`,
        },
      });
    }

    return NextResponse.json({
      days,
      kpis,
      bySource,
      funnel,
      propertiesSummary,
      team,
      deals,
    });
  } catch (e) {
    return fail(e);
  }
}
