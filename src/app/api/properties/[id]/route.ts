import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { updatePropertySchema } from "@/lib/validators/property";

const uuidSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const propertyId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: property, error: propError } = await sb
      .from("properties")
      .select(
        "*, owner:customers!owner_id(id,full_name,phone,email,type,notes)",
      )
      .eq("id", propertyId)
      .single();

    if (propError) throw propError;

    const [mediaRes, docsRes, reqDocsRes, activityRes] = await Promise.all([
      sb
        .from("property_media")
        .select("*")
        .eq("property_id", propertyId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      sb
        .from("property_documents")
        .select("*")
        .eq("property_id", propertyId)
        .order("doc_type", { ascending: true }),
      sb
        .from("required_documents")
        .select("doc_type, label, is_required, sort_order")
        .eq("property_type", property.property_type)
        .order("sort_order", { ascending: true }),
      sb
        .from("activity_log")
        .select("id, actor_id, module, action, label, changes, created_at")
        .eq("entity_table", "properties")
        .eq("entity_id", propertyId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const media = (mediaRes.data ?? []).map((item) => {
      const { data: publicUrlData } = sb.storage
        .from("property-media")
        .getPublicUrl(item.storage_path);
      return {
        ...item,
        public_url: publicUrlData.publicUrl,
      };
    });

    const docStatusMap = new Map((docsRes.data ?? []).map((d) => [d.doc_type, d]));
    const documents = (reqDocsRes.data ?? []).map((reqDoc) => {
      const existing = docStatusMap.get(reqDoc.doc_type);
      return {
        doc_type: reqDoc.doc_type,
        label: reqDoc.label,
        is_required: reqDoc.is_required,
        sort_order: reqDoc.sort_order,
        status: existing?.status ?? "missing",
        verified_at: existing?.verified_at ?? null,
        expires_at: existing?.expires_at ?? null,
        note: existing?.note ?? null,
      };
    });

    return NextResponse.json({
      data: {
        property,
        media,
        documents,
        activity: activityRes.data ?? [],
      },
    });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const propertyId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updatePropertySchema.parse(await req.json());

    const { data, error } = await sb
      .from("properties")
      .update(body)
      .eq("id", propertyId)
      .select("id, title, status, sold_at, published_at, updated_at")
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const propertyId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { error } = await sb.from("properties").delete().eq("id", propertyId);
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
