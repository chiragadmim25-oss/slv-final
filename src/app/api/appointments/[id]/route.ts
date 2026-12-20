import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { updateAppointmentSchema } from "@/lib/validators/appointments-matching";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const apptId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updateAppointmentSchema.parse(await req.json());

    const { data, error } = await sb
      .from("appointments")
      .update({
        status: body.status,
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      })
      .eq("id", apptId)
      .select(
        "*, property:properties!property_id(id,title,locality,property_type), customer:customers!customer_id(id,full_name,phone), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const apptId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { error } = await sb.from("appointments").delete().eq("id", apptId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
