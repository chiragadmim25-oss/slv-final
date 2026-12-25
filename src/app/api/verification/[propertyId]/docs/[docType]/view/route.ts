import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { docTypeSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ propertyId: string; docType: string }> },
) {
  try {
    const { propertyId: rawPropId, docType: rawDocType } = await context.params;
    const propertyId = uuidSchema.parse(rawPropId);
    const docType = docTypeSchema.parse(rawDocType);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", {
      m: "verification",
      a: "view",
    });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view verification documents" },
        { status: 403 },
      );
    }

    const { data: doc, error: docErr } = await sb
      .from("property_documents")
      .select("storage_path")
      .eq("property_id", propertyId)
      .eq("doc_type", docType)
      .single();
    if (docErr) throw docErr;

    if (!doc.storage_path) {
      return NextResponse.json({ error: "No file uploaded for this document" }, { status: 404 });
    }

    if (
      !doc.storage_path.startsWith(`${propertyId}/`) ||
      doc.storage_path.includes("..") ||
      doc.storage_path.includes("\\")
    ) {
      return NextResponse.json({ error: "Invalid document storage path" }, { status: 422 });
    }

    const admin = createAdminClient();
    const { data: signed, error: signErr } = await admin.storage
      .from("property-documents")
      .createSignedUrl(doc.storage_path, 60);

    if (signErr || !signed) throw signErr ?? new Error("Could not sign document URL");

    return NextResponse.json({ data: { url: signed.signedUrl } });
  } catch (e) {
    return fail(e);
  }
}
