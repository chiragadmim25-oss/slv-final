import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { ALLOWED_SETTING_KEYS, updateSettingsSchema } from "@/lib/validators/phase9";
import type { Json } from "@/lib/database.types";

const DEFAULTS: Record<(typeof ALLOWED_SETTING_KEYS)[number], Json> = {
  "public.company_name": "SLV Properties",
  "public.city": "Bangalore",
  "public.contact_email": "",
  "public.phone": "",
  "public.logo_path": "",
  "notify.new_lead": true,
  "notify.appointment_reminder": true,
  "notify.daily_summary": false,
  "security.require_2fa_admins": true,
  "security.session_timeout_minutes": 30,
  "leads.auto_assign_round_robin": false,
};

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", { m: "settings", a: "view" });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view settings" },
        { status: 403 },
      );
    }

    const { data, error } = await sb
      .from("app_settings")
      .select("key, value")
      .in("key", [...ALLOWED_SETTING_KEYS]);

    if (error) throw error;

    const settings: Record<string, Json> = { ...DEFAULTS };
    for (const row of data ?? []) {
      settings[row.key] = row.value;
    }

    const logoPath =
      typeof settings["public.logo_path"] === "string" && settings["public.logo_path"]
        ? settings["public.logo_path"]
        : null;
    const logoUrl = logoPath
      ? sb.storage.from("property-media").getPublicUrl(logoPath).data.publicUrl
      : null;

    // Integration connection status from server env vars only (secrets never leave the server)
    const integrations = {
      whatsappConnected: Boolean(
        process.env.WHATSAPP_API_TOKEN || process.env.TWILIO_AUTH_TOKEN,
      ),
      emailConnected: Boolean(
        process.env.RESEND_API_KEY || process.env.SMTP_HOST || process.env.SENDGRID_API_KEY,
      ),
    };

    return NextResponse.json({
      settings,
      logoUrl,
      integrations,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canEdit } = await sb.rpc("has_perm", { m: "settings", a: "edit" });
    if (!canEdit) {
      return NextResponse.json(
        { error: "You do not have permission to edit settings" },
        { status: 403 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = updateSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings payload" },
        { status: 400 },
      );
    }

    const entries = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return NextResponse.json({ error: "No settings provided" }, { status: 400 });
    }

    // Use user-scoped client so auth.uid() is captured as actor_id in activity_log trigger
    const rows = entries.map(([key, value]) => ({
      key,
      value: (value === null ? "" : value) as Json,
      updated_by: auth.user.id,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await sb.from("app_settings").upsert(rows, { onConflict: "key" });
    if (error) throw error;

    return NextResponse.json({ ok: true, updatedKeys: entries.map(([k]) => k) });
  } catch (e) {
    return fail(e);
  }
}
