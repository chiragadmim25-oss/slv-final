import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const requestedLeadId = req.nextUrl.searchParams.get("lead_id");

    const { data: leads, error: leadsError } = await sb
      .from("leads")
      .select(
        "id, stage, listing_type, property_type, bhk, budget_min, budget_max, preferred_localities, possession, assigned_to, customer:customers!customer_id(id,full_name,type,phone)",
      )
      .not("stage", "in", "(closed_won,closed_lost)")
      .order("updated_at", { ascending: false });

    if (leadsError) throw leadsError;

    const allLeads = leads ?? [];
    const selectedLead =
      (requestedLeadId ? allLeads.find((l) => l.id === requestedLeadId) : null) ??
      allLeads[0] ??
      null;

    if (!selectedLead) {
      return NextResponse.json({
        data: {
          leads: [],
          selected_lead: null,
          matches: [],
        },
      });
    }

    const { data: matches, error: matchesError } = await sb
      .from("matches")
      .select(
        "id, lead_id, property_id, score, reasons, status, computed_at, property:properties!property_id(id,title,listing_type,property_type,bhk,price,locality,possession,status)",
      )
      .eq("lead_id", selectedLead.id)
      .order("score", { ascending: false });

    if (matchesError) throw matchesError;

    return NextResponse.json({
      data: {
        leads: allLeads,
        selected_lead: selectedLead,
        matches: matches ?? [],
      },
    });
  } catch (e) {
    return fail(e);
  }
}
