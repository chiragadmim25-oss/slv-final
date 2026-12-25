import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createRoleSchema } from "@/lib/validators/admin";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", {
      m: "users_roles",
      a: "view",
    });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view roles" },
        { status: 403 },
      );
    }

    const [rolesRes, permsRes, profilesRes] = await Promise.all([
      sb.from("roles").select("*").order("created_at", { ascending: true }),
      sb.from("role_permissions").select("*"),
      sb.from("profiles").select("role_id").not("role_id", "is", null),
    ]);

    if (rolesRes.error) throw rolesRes.error;
    if (permsRes.error) throw permsRes.error;

    const counts = new Map<string, number>();
    for (const p of profilesRes.data ?? []) {
      if (p.role_id) counts.set(p.role_id, (counts.get(p.role_id) ?? 0) + 1);
    }

    const roles = (rolesRes.data ?? []).map((r) => ({
      ...r,
      user_count: counts.get(r.id) ?? 0,
      permissions: (permsRes.data ?? []).filter((perm) => perm.role_id === r.id),
    }));

    return NextResponse.json({ data: roles });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createRoleSchema.parse(await req.json());

    const { data, error } = await sb
      .from("roles")
      .insert({
        name: body.name,
        description: body.description || null,
        sees_all: body.sees_all,
        is_system: false,
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
