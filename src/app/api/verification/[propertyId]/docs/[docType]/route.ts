import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { docTypeSchema, updatePropertyDocumentSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ propertyId: string; docType: string }> },
) {
  try {
    const { propertyId: rawPropId, docType: rawDocType } = await context.params;
    const propertyId = uuidSchema.parse(rawPropId);
    const docType = docTypeSchema.parse(rawDocType);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = updatePropertyDocumentSchema.parse(await req.json());

    if (body.storage_path) {
      const prefix = `${propertyId}/`;
      const suffix = body.storage_path.slice(prefix.length);
      if (
        !body.storage_path.startsWith(prefix) ||
        body.storage_path.includes("..") ||
        body.storage_path.includes("\\") ||
        !/^[a-zA-Z0-9._-]+$/.test(suffix)
      ) {
        return NextResponse.json(
          { error: "Invalid document storage path" },
          { status: 422 },
        );
      }
    }

    const { data, error } = await sb
      .from("property_documents")
      .upsert(
        {
          property_id: propertyId,
          doc_type: docType,
          status: body.status,
          ...(body.storage_path !== undefined ? { storage_path: body.storage_path } : {}),
          ...(body.expires_at !== undefined ? { expires_at: body.expires_at } : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
        },
        { onConflict: "property_id,doc_type" },
      )
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ data });
  } catch (e) {
    return fail(e);
  }
}
