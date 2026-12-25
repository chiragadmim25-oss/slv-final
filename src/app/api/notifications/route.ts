import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { markNotificationReadSchema } from "@/lib/validators/dashboard";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const [listRes, unreadRes] = await Promise.all([
      sb
        .from("notifications")
        .select("id, kind, title, body, entity_table, entity_id, is_read, read_at, created_at")
        .eq("user_id", auth.user.id)
        .order("created_at", { ascending: false })
        .limit(25),
      sb
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", auth.user.id)
        .eq("is_read", false),
    ]);

    if (listRes.error) throw listRes.error;
    if (unreadRes.error) throw unreadRes.error;

    return NextResponse.json({
      data: listRes.data ?? [],
      unreadCount: unreadRes.count ?? 0,
    });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const raw = await request.json().catch(() => null);
    const parsed = markNotificationReadSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 },
      );
    }

    const nowIso = new Date().toISOString();
    if (parsed.data.markAll) {
      const { error } = await sb
        .from("notifications")
        .update({ is_read: true, read_at: nowIso })
        .eq("user_id", auth.user.id)
        .eq("is_read", false);
      if (error) throw error;
    } else if (parsed.data.id) {
      const { error } = await sb
        .from("notifications")
        .update({ is_read: true, read_at: nowIso })
        .eq("id", parsed.data.id)
        .eq("user_id", auth.user.id);
      if (error) throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
