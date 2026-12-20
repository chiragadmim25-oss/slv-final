import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { formatInr, formatLeadStage, formatPropertyType } from "@/lib/format";

const uuidSchema = z.string().uuid();

export interface CustomerTimelineItem {
  id: string;
  kind: "lead_note" | "appointment" | "match";
  title: string;
  subtitle: string;
  timestamp: string;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const customerId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: overview, error: overviewError } = await sb
      .from("customer_overview")
      .select("*")
      .eq("customer_id", customerId)
      .single();

    if (overviewError) throw overviewError;

    const { data: leads } = await sb
      .from("leads")
      .select("id, stage, source, created_at")
      .eq("customer_id", customerId);

    const leadIds = (leads ?? []).map((l) => l.id);

    const [activitiesRes, appointmentsRes, matchesRes] = await Promise.all([
      leadIds.length > 0
        ? sb
            .from("lead_activities")
            .select("id, lead_id, kind, body, created_at")
            .in("lead_id", leadIds)
            .order("created_at", { ascending: false })
            .limit(30)
        : Promise.resolve({ data: [] }),
      sb
        .from("appointments")
        .select("id, scheduled_at, status, property:properties(title, locality)")
        .eq("customer_id", customerId)
        .order("scheduled_at", { ascending: false })
        .limit(20),
      leadIds.length > 0
        ? sb
            .from("matches")
            .select(
              "id, score, status, computed_at, property:properties(title, locality, price, listing_type)",
            )
            .in("lead_id", leadIds)
            .order("computed_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [] }),
    ]);

    const timeline: CustomerTimelineItem[] = [];

    for (const act of activitiesRes.data ?? []) {
      const title =
        act.kind === "stage_change"
          ? `Stage updated: ${act.body ?? ""}`
          : act.kind === "visit"
            ? "Site visit"
            : act.kind === "call"
              ? "Phone call logged"
              : act.kind === "whatsapp"
                ? "WhatsApp message"
                : "Lead note";
      timeline.push({
        id: `act-${act.id}`,
        kind: "lead_note",
        title,
        subtitle: act.body ?? "",
        timestamp: act.created_at,
      });
    }

    for (const appt of appointmentsRes.data ?? []) {
      const prop = appt.property as { title?: string; locality?: string } | null;
      timeline.push({
        id: `appt-${appt.id}`,
        kind: "appointment",
        title: `Appointment ${appt.status}: ${prop?.title ?? "Property"}`,
        subtitle: prop?.locality ?? "",
        timestamp: appt.scheduled_at,
      });
    }

    for (const m of matchesRes.data ?? []) {
      const prop = m.property as {
        title?: string;
        locality?: string;
        price?: number;
        listing_type?: "sale" | "rent";
      } | null;
      timeline.push({
        id: `match-${m.id}`,
        kind: "match",
        title: `Matched (${m.score}%): ${prop?.title ?? "Property"}`,
        subtitle: [
          prop?.locality,
          prop?.price ? formatInr(prop.price, prop.listing_type) : null,
          formatLeadStage(m.status),
        ]
          .filter(Boolean)
          .join(" · "),
        timestamp: m.computed_at,
      });
    }

    timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const lookingFor = [
      overview.latest_lead_bhk ? `${overview.latest_lead_bhk} BHK` : null,
      overview.latest_lead_property_type
        ? formatPropertyType(overview.latest_lead_property_type)
        : null,
      overview.latest_lead_localities?.length
        ? overview.latest_lead_localities.join(", ")
        : null,
    ]
      .filter(Boolean)
      .join(" · ");

    return NextResponse.json({
      data: {
        customer: overview,
        looking_for: lookingFor || "No active requirement",
        timeline,
      },
    });
  } catch (e) {
    return fail(e);
  }
}
