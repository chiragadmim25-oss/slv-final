import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { reviewAccessRequestSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const reqId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = reviewAccessRequestSchema.parse(await req.json());

    const { data, error } = await sb
      .from("access_requests")
      .update({
        status: body.status,
        reviewed_by: auth.user.id,
        reviewed_at: new Date().toISOString(),
        review_note: body.review_note ?? null,
      })
      .eq("id", reqId)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
