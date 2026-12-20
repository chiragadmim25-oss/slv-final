import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { updateLeadRequirementSchema } from "@/lib/validators/appointments-matching";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const leadId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updateLeadRequirementSchema.parse(await req.json());

    const { data, error } = await sb
      .from("leads")
      .update(body)
      .eq("id", leadId)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
