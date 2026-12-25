import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/rate-limit";
import { reportServerError } from "@/lib/monitoring";
import { publicEnquirySchema } from "@/lib/validators/public";

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // Enforced automatically once TURNSTILE_SECRET_KEY is configured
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
    const rl = checkRateLimit(`public-enquiry:${ip}`, 10, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many enquiries. Please wait a few minutes and try again." },
        { status: 429 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = publicEnquirySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid enquiry details" },
        { status: 400 },
      );
    }

    // Honeypot check: silently succeed without creating records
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
    const { name, phone, email, propertyId, message } = parsed.data;

    // Find or create customer by normalized +91 phone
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
          full_name: name,
          phone,
          email: email || null,
          type: "buyer",
        })
        .select("id")
        .single();
      if (custErr) throw custErr;
      customerId = createdCust.id;
    }

    // Optionally attach property details if propertyId was provided
    let propertyContext = "";
    let listingType: "sale" | "rent" = "sale";
    let propertyType: "apartment" | "villa" | "house" | "plot" | "commercial" = "apartment";
    let locality = "Bangalore";
    let bhk: number | null = null;
    let priceVal: number | null = null;

    if (propertyId) {
      const { data: pubProp } = await admin
        .from("public_properties")
        .select("title, listing_type, property_type, locality, bhk, price")
        .eq("id", propertyId)
        .maybeSingle();
      if (pubProp) {
        propertyContext = `Enquired about ${pubProp.title} (${pubProp.locality})`;
        if (pubProp.listing_type === "sale" || pubProp.listing_type === "rent") {
          listingType = pubProp.listing_type;
        }
        if (
          pubProp.property_type === "apartment" ||
          pubProp.property_type === "villa" ||
          pubProp.property_type === "house" ||
          pubProp.property_type === "plot" ||
          pubProp.property_type === "commercial"
        ) {
          propertyType = pubProp.property_type;
        }
        locality = pubProp.locality ?? "Bangalore";
        bhk = pubProp.bhk;
        priceVal = pubProp.price ? Number(pubProp.price) : null;
      }
    }

    const { data: lead, error: leadErr } = await admin
      .from("leads")
      .insert({
        customer_id: customerId,
        source: "website",
        stage: "new",
        listing_type: listingType,
        property_type: propertyType,
        bhk,
        budget_min: priceVal ? Math.round(priceVal * 0.85) : null,
        budget_max: priceVal ? Math.round(priceVal * 1.15) : null,
        preferred_localities: [locality],
      })
      .select("id, assigned_to")
      .single();

    if (leadErr) throw leadErr;

    const noteParts = [propertyContext, message].filter(Boolean).join(" — ");
    if (noteParts) {
      await admin.from("lead_activities").insert({
        lead_id: lead.id,
        kind: "note",
        body: noteParts,
      });
    }

    return NextResponse.json({ ok: true, id: lead.id, assignedTo: lead.assigned_to }, { status: 201 });
  } catch (e) {
    reportServerError(e, { route: "/api/public/enquiry" });
    return NextResponse.json({ error: "Could not submit your enquiry" }, { status: 500 });
  }
}
