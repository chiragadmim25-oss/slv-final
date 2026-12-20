import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail } from "@/lib/http";
import { enquirySchema } from "@/lib/validators/enquiry";

/**
 * POST /api/public/enquiries: website enquiry form. No login, so it uses the service role
 * after strict validation. Creates (or reuses) a customer and opens a new lead.
 * Add rate limiting in front of this route before launch (see README).
 */
export async function POST(req: NextRequest) {
  try {
    const input = enquirySchema.parse(await req.json());

    // Bots fill the hidden field. Pretend it worked and store nothing.
    if (input.company_website) return NextResponse.json({ ok: true }, { status: 201 });

    const sb = createAdminClient();
    const type = input.intent === "buy" ? "buyer" : input.intent === "rent" ? "tenant" : "owner";

    const { data: existing, error: findErr } = await sb
      .from("customers").select("id").eq("phone", input.phone).limit(1).maybeSingle();
    if (findErr) throw findErr;

    let customerId = existing?.id as string | undefined;
    if (!customerId) {
      const { data: created, error } = await sb
        .from("customers")
        .insert({ type, full_name: input.name, phone: input.phone, email: input.email || null })
        .select("id").single();
      if (error) throw error;
      customerId = created.id;
    }

    const { error: leadErr } = await sb.from("leads").insert({
      customer_id: customerId,
      property_id: input.property_id ?? null,
      source: "website",
      stage: "new",
      listing_type: input.intent === "rent" ? "rent" : "sale",
      notes: [input.intent === "sell" ? "Wants to list a property." : null, input.message]
        .filter(Boolean).join(" "),
    });
    if (leadErr) throw leadErr;

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
