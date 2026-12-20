import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail } from "@/lib/http";

export async function POST(req: NextRequest) {
  try {
    const expectedSecret = process.env.CRON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
    const authHeader = req.headers.get("authorization");
    if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("send_due_appointment_reminders");
    if (error) throw error;

    return NextResponse.json({ reminders_sent: data ?? 0 });
  } catch (e) {
    return fail(e);
  }
}
