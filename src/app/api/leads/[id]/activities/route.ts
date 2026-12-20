import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createLeadActivitySchema } from "@/lib/validators/crm";

const uuidSchema = z.string().uuid();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const leadId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createLeadActivitySchema.parse(await req.json());

    const { data, error } = await sb
      .from("lead_activities")
      .insert({
        lead_id: leadId,
        kind: body.kind,
        body: body.body,
        created_by: auth.user.id,
      })
      .select("*, author:profiles!created_by(id,full_name,email)")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
