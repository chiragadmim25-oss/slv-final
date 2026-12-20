import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { createUploadUrlSchema } from "@/lib/validators/property";

const uuidSchema = z.string().uuid();

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * POST /api/properties/[id]/media/upload-url
 * Issues a short-lived signed upload URL scoped strictly under `${propertyId}/`.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const propertyId = uuidSchema.parse(id);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canEdit, error: permError } = await sb.rpc("has_perm", {
      m: "properties",
      a: "edit",
    });
    if (permError) throw permError;
    if (!canEdit) {
      return NextResponse.json(
        { error: "You do not have permission to upload photos for this property" },
        { status: 403 },
      );
    }

    const { data: property, error: propError } = await sb
      .from("properties")
      .select("id")
      .eq("id", propertyId)
      .maybeSingle();
    if (propError) throw propError;
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    const body = createUploadUrlSchema.parse(await req.json());
    const ext = MIME_TO_EXT[body.contentType] ?? "jpg";
    const storagePath = `${propertyId}/${crypto.randomUUID()}.${ext}`;

    const admin = createAdminClient();
    const { data: signed, error: signError } = await admin.storage
      .from("property-media")
      .createSignedUploadUrl(storagePath);

    if (signError || !signed) {
      throw signError ?? new Error("Failed to create signed upload URL");
    }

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
