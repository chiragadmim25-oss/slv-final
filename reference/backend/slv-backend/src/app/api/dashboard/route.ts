import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

const querySchema = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });

/** GET /api/dashboard?days=30: the four KPI cards, each as current vs previous period. */
export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { days } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    const { data, error } = await sb.rpc("dashboard_summary", { p_days: days });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
