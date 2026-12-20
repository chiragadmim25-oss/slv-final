import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createCustomerSchema, listCustomersSchema } from "@/lib/validators/crm";

export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const params = listCustomersSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    const from = (params.page - 1) * params.page_size;

    let query = sb
      .from("customer_overview")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + params.page_size - 1);

    if (params.type !== "all") {
      query = query.eq("type", params.type);
    }

    if (params.q) {
      const safeQ = params.q.replace(/[%_,]/g, " ").trim();
      if (safeQ) {
        query = query.or(
          `full_name.ilike.%${safeQ}%,phone.ilike.%${safeQ}%,email.ilike.%${safeQ}%`,
        );
      }
    }

    const { data, count, error } = await query;
    if (error) throw error;

    // Fetch agent names for assigned_to / latest_lead_assigned_to
    const agentIds = Array.from(
      new Set(
        (data ?? [])
          .flatMap((row) => [row.assigned_to, row.latest_lead_assigned_to])
          .filter((id): id is string => Boolean(id)),
      ),
    );

    let agentMap: Record<string, string> = {};
    if (agentIds.length > 0) {
      const { data: profiles } = await sb
        .from("profiles")
        .select("id, full_name, email")
        .in("id", agentIds);
      agentMap = Object.fromEntries(
        (profiles ?? []).map((p) => [p.id, p.full_name || p.email || "Staff"]),
      );
    }

    const enriched = (data ?? []).map((row) => {
      const agentId = row.latest_lead_assigned_to ?? row.assigned_to;
      return {
        ...row,
        agent_name: agentId ? (agentMap[agentId] ?? "Assigned") : "Unassigned",
      };
    });

    return NextResponse.json({
      data: enriched,
      total: count ?? 0,
      page: params.page,
      page_size: params.page_size,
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

    const body = createCustomerSchema.parse(await req.json());

    // Duplicate phone check before saving
    const { data: existing, error: dupError } = await sb
      .from("customers")
      .select("id, full_name")
      .eq("phone", body.phone)
      .limit(1)
      .maybeSingle();

    if (dupError) throw dupError;
    if (existing) {
      return NextResponse.json(
        {
          error: `A customer with phone ${body.phone} already exists (${existing.full_name}).`,
        },
        { status: 409 },
      );
    }

    const { data, error } = await sb
      .from("customers")
      .insert({
        type: body.type,
        full_name: body.full_name,
        phone: body.phone,
        email: body.email || null,
        notes: body.notes || null,
        assigned_to: body.assigned_to ?? null,
        created_by: auth.user.id,
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
