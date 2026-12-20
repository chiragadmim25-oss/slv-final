import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data, error } = await sb
      .from("profiles")
      .select("id, full_name, email, job_title, status")
      .eq("status", "active")
      .order("full_name", { ascending: true });

    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (e) {
    return fail(e);
  }
}
