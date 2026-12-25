import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { updateVerificationRulesSchema } from "@/lib/validators/admin";

export async function GET() {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data, error } = await sb
      .from("required_documents")
      .select("property_type, doc_type, label, is_required, sort_order")
      .order("property_type", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (e) {
    return fail(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updateVerificationRulesSchema.parse(await req.json());

    for (let i = 0; i < body.rules.length; i += 1) {
      const rule = body.rules[i]!;
      const { error } = await sb
        .from("required_documents")
        .upsert(
          {
            property_type: body.property_type,
            doc_type: rule.doc_type,
            label: rule.label,
            is_required: rule.is_required,
            sort_order: i + 1,
          },
          { onConflict: "property_type,doc_type" },
        );
      if (error) throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
