import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { logoUploadUrlSchema } from "@/lib/validators/phase9";

const EXT_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function POST(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canEdit } = await sb.rpc("has_perm", { m: "settings", a: "edit" });
    if (!canEdit) {
      return NextResponse.json(
        { error: "You do not have permission to upload branding assets" },
        { status: 403 },
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = logoUploadUrlSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid logo file" },
        { status: 400 },
      );
    }

    const ext = EXT_MAP[parsed.data.contentType] ?? "png";
    const storagePath = `branding/logo-${Date.now()}.${ext}`;

    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from("property-media")
      .createSignedUploadUrl(storagePath);

    if (error) throw error;

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token: data.token,
      storagePath,
      publicUrl: sb.storage.from("property-media").getPublicUrl(storagePath).data.publicUrl,
    });
  } catch (e) {
    return fail(e);
  }
}
