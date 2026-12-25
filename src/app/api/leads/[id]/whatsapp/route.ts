import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { getWhatsAppProvider } from "@/lib/providers/whatsapp";
import { sendWhatsAppSchema } from "@/lib/validators/public";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { id } = await context.params;
    const { data: canEdit } = await sb.rpc("has_perm", { m: "leads", a: "edit" });
    if (!canEdit) {
      return NextResponse.json(
        { error: "You do not have permission to message leads" },
        { status: 403 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = sendWhatsAppSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 },
      );
    }

    const { data: lead, error: leadErr } = await sb
      .from("leads")
      .select("id, customer:customers(phone, full_name)")
      .eq("id", id)
      .single();

    if (leadErr || !lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const customer = Array.isArray(lead.customer) ? lead.customer[0] : lead.customer;
    const phone = customer?.phone ?? "";
    if (!phone) {
      return NextResponse.json({ error: "Customer phone is missing" }, { status: 400 });
    }

    const provider = getWhatsAppProvider();
    const result = await provider.sendMessage({
      to: phone,
      text: parsed.data.message,
    });

    await sb.from("lead_activities").insert({
      lead_id: id,
      created_by: auth.user.id,
      kind: "whatsapp",
      body: result.delivered
        ? `Sent WhatsApp: ${parsed.data.message}`
        : `WhatsApp draft opened: ${parsed.data.message}`,
    });

    return NextResponse.json(result);
  } catch (e) {
    return fail(e);
  }
}
