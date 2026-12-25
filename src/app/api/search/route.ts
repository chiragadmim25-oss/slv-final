import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { globalSearchQuerySchema } from "@/lib/validators/dashboard";

export async function GET(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const parsed = globalSearchQuerySchema.safeParse({
      q: request.nextUrl.searchParams.get("q") ?? "",
      limit: request.nextUrl.searchParams.get("limit") ?? "20",
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid search query" },
        { status: 400 },
      );
    }

    const { data, error } = await sb.rpc("global_search", {
      p_query: parsed.data.q,
      p_limit: parsed.data.limit,
    });
    if (error) throw error;

    return NextResponse.json({ data: data ?? [] });
  } catch (e) {
    return fail(e);
  }
}
