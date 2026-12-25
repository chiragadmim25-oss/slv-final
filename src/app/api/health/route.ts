import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return NextResponse.json(
        {
          ok: false,
          status: "misconfigured",
          error: "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
        },
        { status: 503 },
      );
    }

    const sb = await createClient();
    const { error } = await sb.from("public_company").select("key").limit(1);
    if (error) {
      return NextResponse.json(
        { ok: false, status: "degraded", error: error.message },
        { status: 503 },
      );
    }
    return NextResponse.json({
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, status: "error", error: e instanceof Error ? e.message : "Unknown error" },
      { status: 503 },
    );
  }
}
