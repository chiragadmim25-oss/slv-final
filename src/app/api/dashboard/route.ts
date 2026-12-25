import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { computePercentChange, dashboardQuerySchema } from "@/lib/validators/dashboard";

interface SummaryBucket {
  total: number;
  current: number;
  previous: number;
  active?: number;
  current_value?: number;
}

interface SummaryRpcResult {
  days: number;
  properties: SummaryBucket;
  leads: SummaryBucket;
  appointments: SummaryBucket;
  closed_deals: SummaryBucket;
  admin: {
    active_users: number;
    properties_to_verify: number;
    access_requests: number;
    documents_expiring: number;
  };
}

export async function GET(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const parsed = dashboardQuerySchema.safeParse({
      days: request.nextUrl.searchParams.get("days") ?? "30",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid date range" },
        { status: 400 },
      );
    }

    const days = parsed.data.days;
    const nowIso = new Date().toISOString();

    const [summaryRes, seriesRes, apptsRes, propsRes, canUsersRolesRes] = await Promise.all([
      sb.rpc("dashboard_summary", { p_days: days }),
      sb.rpc("dashboard_series", { p_days: days }),
      sb
        .from("appointments")
        .select(
          "id, scheduled_at, status, property:properties(id, title, locality), customer:customers(id, full_name)",
        )
        .in("status", ["pending", "confirmed"])
        .gte("scheduled_at", nowIso)
        .order("scheduled_at", { ascending: true })
        .limit(3),
      sb
        .from("properties")
        .select(
          "id, title, locality, status, price, listing_type, created_at, property_media(storage_path, is_cover, sort_order)",
        )
        .order("created_at", { ascending: false })
        .limit(3),
      sb.rpc("has_perm", { m: "users_roles", a: "view" }),
    ]);

    if (summaryRes.error) throw summaryRes.error;
    if (seriesRes.error) throw seriesRes.error;
    if (apptsRes.error) throw apptsRes.error;
    if (propsRes.error) throw propsRes.error;

    const summary = summaryRes.data as unknown as SummaryRpcResult;
    const series = (seriesRes.data ?? []).map((row) => ({
      day: row.day,
      leads: Number(row.leads ?? 0),
      appointments: Number(row.appointments ?? 0),
      deals: Number(row.deals ?? 0),
    }));

    const recentProperties = (propsRes.data ?? []).map((p) => {
      const mediaList = Array.isArray(p.property_media) ? p.property_media : [];
      const sorted = [...mediaList].sort((a, b) => {
        if (a.is_cover !== b.is_cover) return a.is_cover ? -1 : 1;
        return a.sort_order - b.sort_order;
      });
      const coverPath = sorted[0]?.storage_path ?? null;
      const coverUrl = coverPath
        ? sb.storage.from("property-media").getPublicUrl(coverPath).data.publicUrl
        : null;
      return {
        id: p.id,
        title: p.title,
        locality: p.locality,
        status: p.status,
        price_inr: Number(p.price),
        listing_type: p.listing_type,
        cover_url: coverUrl,
      };
    });

    const upcomingAppointments = (apptsRes.data ?? []).map((a) => ({
      id: a.id,
      scheduled_at: a.scheduled_at,
      status: a.status,
      property: a.property,
      customer: a.customer,
    }));

    let adminSection: {
      counters: SummaryRpcResult["admin"];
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
    } | null = null;

    if (canUsersRolesRes.data === true) {
      const [teamRes, activityRes] = await Promise.all([
        sb
          .from("profiles")
          .select("id, full_name, email, status, last_active_at, role:roles(name, sees_all)")
          .order("last_active_at", { ascending: false, nullsFirst: false })
          .limit(4),
        sb
          .from("activity_log")
          .select("id, action, entity_table, label, actor_id, created_at")
          .order("created_at", { ascending: false })
          .limit(3),
      ]);

      if (teamRes.error) throw teamRes.error;
      if (activityRes.error) throw activityRes.error;

      const actorIds = Array.from(
        new Set(
          (activityRes.data ?? [])
            .map((r) => r.actor_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const actorMap = new Map<string, string>();
      if (actorIds.length > 0) {
        const { data: actors } = await sb
          .from("profiles")
          .select("id, full_name, email")
          .in("id", actorIds);
        for (const actor of actors ?? []) {
          actorMap.set(actor.id, actor.full_name?.trim() || actor.email || "Team member");
        }
      }

      adminSection = {
        counters: summary.admin,
        team: (teamRes.data ?? []).map((u) => {
          const roleObj = Array.isArray(u.role) ? u.role[0] : u.role;
          return {
            id: u.id,
            full_name: u.full_name,
            email: u.email,
            role_name: roleObj?.name ?? "No role",
            access_summary: roleObj?.sees_all ? "Full access" : "Assigned only",
            status: u.status,
            last_sign_in_at: u.last_active_at,
          };
        }),
        recentActivity: (activityRes.data ?? []).map((act) => ({
          id: String(act.id),
          action: act.action,
          entity_table: act.entity_table,
          entity_label: act.label,
          actor_name: act.actor_id ? (actorMap.get(act.actor_id) ?? "System") : "System",
          created_at: act.created_at,
        })),
      };
    }

    return NextResponse.json({
      days,
      kpis: {
        properties: {
          total: summary.properties.total,
          active: summary.properties.active ?? 0,
          current: summary.properties.current,
          previous: summary.properties.previous,
          changePct: computePercentChange(
            summary.properties.current,
            summary.properties.previous,
          ),
        },
        leads: {
          total: summary.leads.total,
          current: summary.leads.current,
          previous: summary.leads.previous,
          changePct: computePercentChange(summary.leads.current, summary.leads.previous),
        },
        appointments: {
          total: summary.appointments.total,
          current: summary.appointments.current,
          previous: summary.appointments.previous,
          changePct: computePercentChange(
            summary.appointments.current,
            summary.appointments.previous,
          ),
        },
        closed_deals: {
          total: summary.closed_deals.total,
          current: summary.closed_deals.current,
          previous: summary.closed_deals.previous,
          current_value: Number(summary.closed_deals.current_value ?? 0),
          changePct: computePercentChange(
            summary.closed_deals.current,
            summary.closed_deals.previous,
          ),
        },
      },
      series,
      upcomingAppointments,
      recentProperties,
      admin: adminSection,
    });
  } catch (e) {
    return fail(e);
  }
}
