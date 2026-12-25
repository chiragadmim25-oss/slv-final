import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { setRolePermissionsSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const roleId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: roleRow, error: roleErr } = await sb
      .from("roles")
      .select("id, name")
      .eq("id", roleId)
      .single();
    if (roleErr) throw roleErr;

    if (roleRow.name === "Super admin") {
      return NextResponse.json(
        { error: "Super admin permissions are read-only" },
        { status: 403 },
      );
    }

    const body = setRolePermissionsSchema.parse(await req.json());

    const { error } = await sb.rpc("set_role_permissions", {
      p_role_id: roleId,
      p_grid: body.grid,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
