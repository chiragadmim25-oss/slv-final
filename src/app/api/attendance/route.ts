import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { attendanceActionSchema } from "@/lib/validators/admin";

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = attendanceActionSchema.parse(await req.json());
    const fn = body.action === "check_in" ? "check_in" : "check_out";

    const { data, error } = await sb.rpc(fn, {
      p_notes: body.notes ?? null,
    });
    if (error) throw error;

    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
