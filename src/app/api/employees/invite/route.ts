import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { inviteEmployeeSchema } from "@/lib/validators/admin";

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canCreate } = await sb.rpc("has_perm", {
      m: "employees",
      a: "create",
    });
    if (!canCreate) {
      return NextResponse.json(
        { error: "You do not have permission to invite users" },
        { status: 403 },
      );
    }

    const body = inviteEmployeeSchema.parse(await req.json());
    const admin = createAdminClient();

    // Check target role & caller role
    const [{ data: targetRole, error: roleErr }, { data: callerProfile }] = await Promise.all([
      admin.from("roles").select("id, name").eq("id", body.role_id).single(),
      admin
        .from("profiles")
        .select("role:roles!role_id(name)")
        .eq("id", auth.user.id)
        .single(),
    ]);
    if (roleErr || !targetRole) {
      return NextResponse.json({ error: "Selected role not found" }, { status: 404 });
    }

    const callerRoleName = (callerProfile?.role as { name?: string } | null)?.name;
    if (targetRole.name === "Super admin" && callerRoleName !== "Super admin") {
      return NextResponse.json(
        { error: "Only a Super admin can invite another Super admin" },
        { status: 403 },
      );
    }

    const origin = req.nextUrl.origin;
    const { data: inviteData, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
      body.email,
      {
        redirectTo: `${origin}/auth/callback?next=/accept-invite`,
        data: { full_name: body.full_name },
      },
    );

    if (inviteErr || !inviteData.user) {
      return NextResponse.json(
        { error: inviteErr?.message ?? "Could not send invite" },
        { status: 400 },
      );
    }

    // Attach role_id, job_title, phone to the newly created profile (status stays 'invited' until first sign-in)
    const { data: updatedProfile, error: profErr } = await admin
      .from("profiles")
      .update({
        full_name: body.full_name,
        email: body.email,
        phone: body.phone || null,
        job_title: body.job_title || targetRole.name,
        role_id: targetRole.id,
        status: "invited",
      })
      .eq("id", inviteData.user.id)
      .select("id, full_name, email, role_id, status")
      .single();

    if (profErr) throw profErr;

    return NextResponse.json({ data: updatedProfile }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
