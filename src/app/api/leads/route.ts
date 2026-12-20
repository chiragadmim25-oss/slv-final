import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createLeadSchema } from "@/lib/validators/crm";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data, error } = await sb
      .from("leads")
      .select(
        "*, customer:customers!customer_id(id,full_name,phone,email,type), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .order("updated_at", { ascending: false });

    if (error) throw error;

    const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const newThisWeek = (data ?? []).filter(
      (l) => new Date(l.created_at).getTime() >= oneWeekAgo,
    ).length;

    return NextResponse.json({
      data: data ?? [],
      total: (data ?? []).length,
      new_this_week: newThisWeek,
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

    const body = createLeadSchema.parse(await req.json());
    let customerId = body.customer_id;

    if (!customerId && body.new_customer) {
      const { data: existing, error: dupErr } = await sb
        .from("customers")
        .select("id, full_name")
        .eq("phone", body.new_customer.phone)
        .limit(1)
        .maybeSingle();

      if (dupErr) throw dupErr;
      if (existing) {
        return NextResponse.json(
          {
            error: `A customer with phone ${body.new_customer.phone} already exists (${existing.full_name}). Select them from the existing customer list.`,
          },
          { status: 409 },
        );
      }

      const { data: createdCustomer, error: custErr } = await sb
        .from("customers")
        .insert({
          type: body.new_customer.type,
          full_name: body.new_customer.full_name,
          phone: body.new_customer.phone,
          email: body.new_customer.email || null,
          notes: body.new_customer.notes || null,
          assigned_to: body.assigned_to ?? null,
          created_by: auth.user.id,
        })
        .select("id")
        .single();

      if (custErr) throw custErr;
      customerId = createdCustomer.id;
    }

    if (!customerId) {
      return NextResponse.json({ error: "Customer is required" }, { status: 422 });
    }

    const { data, error } = await sb
      .from("leads")
      .insert({
        customer_id: customerId,
        source: body.source,
        stage: "new",
        listing_type: body.listing_type,
        property_type: body.property_type ?? null,
        bhk: body.bhk ?? null,
        budget_min: body.budget_min ?? null,
        budget_max: body.budget_max ?? null,
        preferred_localities: body.preferred_localities,
        possession: body.possession ?? null,
        assigned_to: body.assigned_to ?? null,
        next_follow_up_at: body.next_follow_up_at ?? null,
        notes: body.notes ?? null,
      })
      .select(
        "*, customer:customers!customer_id(id,full_name,phone,email,type), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
