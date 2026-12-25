import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", {
      m: "employees",
      a: "view",
    });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view employees" },
        { status: 403 },
      );
    }

    const [summaryRes, perfRes, profilesRes, rolesRes] = await Promise.all([
      sb.rpc("attendance_summary"),
      sb.from("employee_performance").select("*"),
      sb.from("profiles").select("id, phone, role_id").order("full_name", { ascending: true }),
      sb.from("roles").select("id, name"),
    ]);

    if (summaryRes.error) throw summaryRes.error;
    if (perfRes.error) throw perfRes.error;

    const profileMap = new Map(
      (profilesRes.data ?? []).map((p) => [p.id, { phone: p.phone, role_id: p.role_id }]),
    );

    const employees = (perfRes.data ?? []).map((row) => {
      const extra = profileMap.get(row.user_id);
      return {
        ...row,
        phone: extra?.phone ?? null,
        role_id: extra?.role_id ?? null,
      };
    });

    return NextResponse.json({
      data: {
        summary: summaryRes.data,
        employees,
        roles: rolesRes.data ?? [],
      },
    });
  } catch (e) {
    return fail(e);
  }
}
