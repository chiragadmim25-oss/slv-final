import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createAccessRequestSchema } from "@/lib/validators/admin";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data, error } = await sb
      .from("access_requests")
      .select("*, requester:profiles!user_id(id, full_name, email)")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createAccessRequestSchema.parse(await req.json());

    const { data, error } = await sb
      .from("access_requests")
      .insert({
        user_id: auth.user.id,
        module: body.module,
        reason: body.reason,
        status: "pending",
      })
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
