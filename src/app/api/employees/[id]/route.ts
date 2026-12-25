import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { updateEmployeeSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const targetUserId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canEditEmp } = await sb.rpc("has_perm", {
      m: "employees",
      a: "edit",
    });
    if (!canEditEmp) {
      return NextResponse.json(
        { error: "You do not have permission to edit employees" },
        { status: 403 },
      );
    }

    const body = updateEmployeeSchema.parse(await req.json());

    // Prevent non-Super-admins from editing a Super admin or assigning the Super admin role
    const admin = createAdminClient();
    const [{ data: callerProfile }, { data: targetProfile }, targetRoleRes] = await Promise.all([
      admin.from("profiles").select("role:roles!role_id(name)").eq("id", auth.user.id).single(),
      admin.from("profiles").select("role:roles!role_id(name)").eq("id", targetUserId).single(),
      body.role_id
        ? admin.from("roles").select("name").eq("id", body.role_id).single()
        : Promise.resolve({ data: null }),
    ]);

    const callerRoleName = (callerProfile?.role as { name?: string } | null)?.name;
    const currentTargetRoleName = (targetProfile?.role as { name?: string } | null)?.name;
    const nextRoleName = targetRoleRes.data?.name;

    if (currentTargetRoleName === "Super admin" && callerRoleName !== "Super admin") {
      return NextResponse.json(
        { error: "Only a Super admin can modify a Super admin account" },
        { status: 403 },
      );
    }

    if (nextRoleName === "Super admin" && callerRoleName !== "Super admin") {
      return NextResponse.json(
        { error: "Only a Super admin can assign the Super admin role" },
        { status: 403 },
      );
    }

    // Update through user-scoped client so DB RLS + guard_profile_update + protect_last_super_admin enforce all rules
    const { data: updated, error } = await sb
      .from("profiles")
      .update({
        ...(body.full_name !== undefined ? { full_name: body.full_name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
        ...(body.job_title !== undefined ? { job_title: body.job_title } : {}),
        ...(body.role_id !== undefined ? { role_id: body.role_id } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      })
      .eq("id", targetUserId)
      .select("*")
      .single();

    if (error) throw error;

    // Sync Supabase Auth ban when suspended/unsuspended so sign-in is blocked at Auth layer too
    if (body.status === "suspended" || body.status === "active") {
      const admin = createAdminClient();
      await admin.auth.admin.updateUserById(targetUserId, {
        ban_duration: body.status === "suspended" ? "876000h" : "none",
      });
    }

    return NextResponse.json({ data: updated });
  } catch (e) {
    return fail(e);
  }
}
