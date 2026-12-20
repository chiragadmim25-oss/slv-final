import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { updateLeadSchema } from "@/lib/validators/crm";

const uuidSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const leadId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const [leadRes, activitiesRes, dealRes] = await Promise.all([
      sb
        .from("leads")
        .select(
          "*, customer:customers!customer_id(id,full_name,phone,email,type), assignee:profiles!assigned_to(id,full_name,email)",
        )
        .eq("id", leadId)
        .single(),
      sb
        .from("lead_activities")
        .select("*, author:profiles!created_by(id,full_name,email)")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false }),
      sb.from("deals").select("*").eq("lead_id", leadId).maybeSingle(),
    ]);

    if (leadRes.error) throw leadRes.error;

    return NextResponse.json({
      data: {
        lead: leadRes.data,
        activities: activitiesRes.data ?? [],
        deal: dealRes.data ?? null,
      },
    });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const leadId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updateLeadSchema.parse(await req.json());

    if (body.stage === "closed_won" && body.final_price == null) {
      return NextResponse.json(
        { error: "Final price is required when closing a lead as won" },
        { status: 422 },
      );
    }

    const updatePayload: Database["public"]["Tables"]["leads"]["Update"] = {};
    if (body.stage !== undefined) updatePayload.stage = body.stage;
    if (body.assigned_to !== undefined) updatePayload.assigned_to = body.assigned_to;
    if (body.next_follow_up_at !== undefined)
      updatePayload.next_follow_up_at = body.next_follow_up_at;
    if (body.notes !== undefined) updatePayload.notes = body.notes;

    const { data: updatedLead, error: leadError } = await sb
      .from("leads")
      .update(updatePayload)
      .eq("id", leadId)
      .select(
        "*, customer:customers!customer_id(id,full_name,phone,email,type), assignee:profiles!assigned_to(id,full_name,email)",
      )
      .single();

    if (leadError) throw leadError;

    // DB trigger auto-creates deals row when stage becomes closed_won; update it with final_price
    if (body.stage === "closed_won" && body.final_price != null) {
      const { error: dealError } = await sb
        .from("deals")
        .update({
          final_price: body.final_price,
          commission: body.commission ?? null,
          notes: body.deal_notes ?? null,
        })
        .eq("lead_id", leadId);
      if (dealError) throw dealError;
    }

    return NextResponse.json({ data: updatedLead });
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
    const leadId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { error: dealErr } = await sb.from("deals").delete().eq("lead_id", leadId);
    if (dealErr) throw dealErr;

    const { error } = await sb.from("leads").delete().eq("id", leadId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
