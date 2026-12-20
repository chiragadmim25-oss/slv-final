import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

const refreshSchema = z.object({
  lead_id: z.string().uuid("Select a valid lead"),
});

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { lead_id } = refreshSchema.parse(await req.json());

    const { data: count, error: rpcError } = await sb.rpc("refresh_matches", {
      p_lead: lead_id,
    });
    if (rpcError) throw rpcError;

    const { data: matches, error: listError } = await sb
      .from("matches")
      .select(
        "id, lead_id, property_id, score, reasons, status, computed_at, property:properties!property_id(id,title,listing_type,property_type,bhk,price,locality,possession,status)",
      )
      .eq("lead_id", lead_id)
      .order("score", { ascending: false });

    if (listError) throw listError;

    return NextResponse.json({
      data: {
        refreshed: count ?? 0,
        matches: matches ?? [],
      },
    });
  } catch (e) {
    return fail(e);
  }
}
