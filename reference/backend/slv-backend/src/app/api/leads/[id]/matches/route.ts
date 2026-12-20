import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

const idSchema = z.string().uuid();

/** POST /api/leads/:id/matches: recomputes matches for a lead and returns them best first. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const leadId = idSchema.parse((await params).id);
    const { error: rpcErr } = await sb.rpc("refresh_matches", { p_lead: leadId });
    if (rpcErr) throw rpcErr;

    const { data, error } = await sb
      .from("matches")
      .select("id,score,reasons,status,property:properties!property_id(id,title,price,locality,bhk)")
      .eq("lead_id", leadId)
      .order("score", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
