import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createPropertySchema, listPropertiesSchema } from "@/lib/validators/property";

/** GET /api/properties: powers the Properties screen. Row level security decides what each role sees. */
export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const f = listPropertiesSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    const from = (f.page - 1) * f.page_size;

    let query = sb
      .from("properties")
      .select(
        "id,title,listing_type,property_type,bhk,price,locality,status,view_count,created_at,owner:customers!owner_id(id,full_name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, from + f.page_size - 1);

    if (f.q) query = query.textSearch("search", f.q, { config: "simple", type: "websearch" });
    if (f.status) query = query.eq("status", f.status);
    if (f.listing_type) query = query.eq("listing_type", f.listing_type);
    if (f.property_type) query = query.eq("property_type", f.property_type);
    if (f.locality) query = query.eq("locality", f.locality);
    if (f.min_price !== undefined) query = query.gte("price", f.min_price);
    if (f.max_price !== undefined) query = query.lte("price", f.max_price);

    const { data, count, error } = await query;
    if (error) throw error;
    return NextResponse.json({ data, total: count ?? 0, page: f.page, page_size: f.page_size });
  } catch (e) {
    return fail(e);
  }
}

/** POST /api/properties: creates a draft. The database adds the document checklist automatically. */
export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createPropertySchema.parse(await req.json());
    const { data, error } = await sb
      .from("properties")
      .insert({ ...body, created_by: auth.user.id })
      .select("id,title,status")
      .single();
    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
