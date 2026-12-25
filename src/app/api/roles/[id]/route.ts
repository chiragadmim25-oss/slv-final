import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const roleId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { error } = await sb.from("roles").delete().eq("id", roleId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
