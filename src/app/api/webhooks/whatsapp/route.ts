import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppProvider } from "@/lib/providers/whatsapp";
import { normalizeIndianPhone } from "@/lib/validators/public";
import { reportServerError } from "@/lib/monitoring";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

interface IncomingWhatsAppPayload {
  from?: string;
  name?: string;
  text?: string;
  entry?: Array<{
    changes?: Array<{
      value?: {
        contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
        messages?: Array<{ from?: string; text?: { body?: string } }>;
      };
    }>;
  }>;
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    if (rawBody.length > 65_536) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    const signature = request.headers.get("x-hub-signature-256");
    const provider = getWhatsAppProvider();
    if (!provider.verifySignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as IncomingWhatsAppPayload;
    const metaMsg = payload.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    const metaContact = payload.entry?.[0]?.changes?.[0]?.value?.contacts?.[0];

    const rawPhone = metaMsg?.from || payload.from || "";
    const text = metaMsg?.text?.body || payload.text || "";
    const senderName = metaContact?.profile?.name || payload.name || "WhatsApp Enquiry";

    const phone = normalizeIndianPhone(rawPhone);
    if (!/^\+91\d{10}$/.test(phone) || !text.trim()) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const admin = createAdminClient();
    const { data: existingCustomer } = await admin
      .from("customers")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    let customerId = existingCustomer?.id ?? null;
    if (!customerId) {
      const { data: created, error: custErr } = await admin
        .from("customers")
        .insert({
          full_name: senderName,
          phone,
          type: "buyer",
        })
        .select("id")
        .single();
      if (custErr) throw custErr;
      customerId = created.id;
    }

    const { data: existingLead } = await admin
      .from("leads")
      .select("id")
      .eq("customer_id", customerId)
      .not("stage", "in", "(closed_won,closed_lost)")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let leadId = existingLead?.id ?? null;
    if (!leadId) {
      const { data: newLead, error: leadErr } = await admin
        .from("leads")
        .insert({
          customer_id: customerId,
          source: "whatsapp",
          stage: "new",
        })
        .select("id")
        .single();
      if (leadErr) throw leadErr;
      leadId = newLead.id;
    }

    await admin.from("lead_activities").insert({
      lead_id: leadId,
      kind: "whatsapp",
      body: `Incoming WhatsApp: ${text.trim()}`,
    });

    return NextResponse.json({ ok: true, leadId });
  } catch (e) {
    reportServerError(e, { route: "/api/webhooks/whatsapp" });
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
