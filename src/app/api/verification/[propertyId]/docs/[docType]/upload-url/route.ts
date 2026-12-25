import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { createDocUploadUrlSchema, docTypeSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(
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

    const { data: canEdit } = await sb.rpc("has_perm", {
      m: "verification",
      a: "edit",
    });
    const { data: canCreate } = await sb.rpc("has_perm", {
      m: "verification",
      a: "create",
    });
    if (!canEdit && !canCreate) {
      return NextResponse.json(
        { error: "You do not have permission to upload verification documents" },
        { status: 403 },
      );
    }

    const body = createDocUploadUrlSchema.parse(await req.json());
    const ext = MIME_TO_EXT[body.contentType] ?? "pdf";
    const storagePath = `${propertyId}/${docType}-${crypto.randomUUID()}.${ext}`;

    const admin = createAdminClient();
    const { data: signed, error } = await admin.storage
      .from("property-documents")
      .createSignedUploadUrl(storagePath);

    if (error || !signed) throw error ?? new Error("Failed to create upload URL");

    return NextResponse.json({
      data: {
        signedUrl: signed.signedUrl,
        token: signed.token,
        path: storagePath,
      },
    });
  } catch (e) {
    return fail(e);
  }
}
