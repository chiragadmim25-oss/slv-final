import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { reportServerError } from "@/lib/monitoring";
import { formatInr } from "@/lib/format";
import { publicListPropertySchema } from "@/lib/validators/public";

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  return data.success === true;
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > 16_384) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const rl = checkRateLimit(`public-list:${ip}`, 5, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many submissions. Please wait a few minutes." },
        { status: 429 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = publicListPropertySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid property details" },
        { status: 400 },
      );
    }

    if (parsed.data.website.trim().length > 0) {
      return NextResponse.json({ ok: true, id: null }, { status: 201 });
    }

    const captchaOk = await verifyTurnstile(parsed.data.captchaToken, ip);
    if (!captchaOk) {
      return NextResponse.json(
        { error: "Please complete the verification check and try again." },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const { ownerName, phone, email, listingType, propertyType, locality, bhk, expectedPrice, notes } =
      parsed.data;

    const { data: existingCustomer } = await admin
      .from("customers")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    let customerId = existingCustomer?.id ?? null;
    if (!customerId) {
      const { data: createdCust, error: custErr } = await admin
        .from("customers")
        .insert({
          full_name: ownerName,
          phone,
          email: email || null,
          type: "owner",
        })
        .select("id")
        .single();
      if (custErr) throw custErr;
      customerId = createdCust.id;
    }

    const { data: lead, error: leadErr } = await admin
      .from("leads")
      .insert({
        customer_id: customerId,
        source: "website",
        stage: "new",
        listing_type: listingType,
        property_type: propertyType,
        bhk: bhk ?? null,
        budget_min: expectedPrice,
        budget_max: expectedPrice,
        preferred_localities: [locality],
      })
      .select("id")
      .single();

    if (leadErr) throw leadErr;

    const summary = `Owner listing request: ${bhk ? `${bhk} BHK ` : ""}${propertyType} for ${listingType} in ${locality} at ${formatInr(expectedPrice, listingType)}${notes ? `. Notes: ${notes}` : ""}`;
    await admin.from("lead_activities").insert({
      lead_id: lead.id,
      kind: "note",
      body: summary,
    });

    return NextResponse.json({ ok: true, id: lead.id }, { status: 201 });
  } catch (e) {
    reportServerError(e, { route: "/api/public/list-property" });
    return NextResponse.json({ error: "Could not submit your property" }, { status: 500 });
  }
}
