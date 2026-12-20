import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail } from "@/lib/http";

const uuidSchema = z.string().uuid();

const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|curl|wget|python|httpclient|headless|lighthouse|pingdom|uptime|monitor|facebookexternalhit|whatsapp|slackbot/i;

const COOKIE_NAME = "slv_vp";
const COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours per property per visitor

function parseViewedCookie(raw: string | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const now = Date.now();
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && now - v < COOLDOWN_MS) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

/**
 * POST /api/public/properties/[id]/view
 * Bot-filtered & repeat-visit-throttled website view counter.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const propertyId = uuidSchema.parse(id);

    const ua = req.headers.get("user-agent") ?? "";
    if (!ua || BOT_UA_PATTERN.test(ua)) {
      return NextResponse.json({ counted: false, reason: "bot_filtered" });
    }

    const viewed = parseViewedCookie(req.cookies.get(COOKIE_NAME)?.value);
    if (viewed[propertyId]) {
      return NextResponse.json({ counted: false, reason: "already_counted" });
    }

    const sb = await createClient();
    const { error } = await sb.rpc("track_property_view", { p_id: propertyId });
    if (error) throw error;

    viewed[propertyId] = Date.now();
    const response = NextResponse.json({ counted: true });
    response.cookies.set(COOKIE_NAME, JSON.stringify(viewed), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: Math.floor(COOLDOWN_MS / 1000),
      path: "/",
    });

    return response;
  } catch (e) {
    return fail(e);
  }
}
