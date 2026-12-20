import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { scheduleVisitSchema } from "@/lib/validators/appointments-matching";

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = scheduleVisitSchema.parse(await req.json());

    const { data, error } = await sb.rpc("schedule_visit", {
      p_match: body.match_id,
      p_scheduled_at: body.scheduled_at,
      p_assigned_to: body.assigned_to ?? null,
      p_duration_minutes: body.duration_minutes,
      p_notes: body.notes ?? null,
    });

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
