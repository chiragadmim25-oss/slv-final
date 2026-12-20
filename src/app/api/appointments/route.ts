import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createAppointmentSchema } from "@/lib/validators/appointments-matching";

export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const employeeId = req.nextUrl.searchParams.get("employee_id");

    let query = sb
      .from("appointments")
      .select(
        "*, property:properties!property_id(id,title,locality,property_type), customer:customers!customer_id(id,full_name,phone), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .order("scheduled_at", { ascending: true });

    if (employeeId && employeeId !== "all") {
      query = query.eq("assigned_to", employeeId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const rows = data ?? [];
    const counters = {
      confirmed: rows.filter((r) => r.status === "confirmed").length,
      pending: rows.filter((r) => r.status === "pending").length,
      completed: rows.filter((r) => r.status === "completed").length,
      cancelled: rows.filter((r) => r.status === "cancelled" || r.status === "no_show").length,
    };

    return NextResponse.json({
      data: rows,
      counters,
      total: rows.length,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createAppointmentSchema.parse(await req.json());

    let customerId = body.customer_id ?? null;
    if (!customerId && body.lead_id) {
      const { data: lead } = await sb
        .from("leads")
        .select("customer_id")
        .eq("id", body.lead_id)
        .maybeSingle();
      customerId = lead?.customer_id ?? null;
    }

    const { data, error } = await sb
      .from("appointments")
      .insert({
        property_id: body.property_id,
        lead_id: body.lead_id ?? null,
        customer_id: customerId,
        assigned_to: body.assigned_to,
        scheduled_at: body.scheduled_at,
        duration_minutes: body.duration_minutes,
        ends_at: body.scheduled_at, // overwritten by trg_end before insert trigger
        status: "pending",
        notes: body.notes ?? null,
        created_by: auth.user.id,
      })
      .select(
        "*, property:properties!property_id(id,title,locality,property_type), customer:customers!customer_id(id,full_name,phone), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
