import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; mediaId: string }> },
) {
  try {
    const { id, mediaId } = await context.params;
    const propertyId = uuidSchema.parse(id);
    const targetMediaId = uuidSchema.parse(mediaId);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: row, error: fetchErr } = await sb
      .from("property_media")
      .select("id, storage_path, is_cover")
      .eq("id", targetMediaId)
      .eq("property_id", propertyId)
      .single();

    if (fetchErr) throw fetchErr;

    const { error: deleteErr } = await sb
      .from("property_media")
      .delete()
      .eq("id", targetMediaId)
      .eq("property_id", propertyId);

    if (deleteErr) throw deleteErr;

    // Best-effort storage cleanup
    await sb.storage.from("property-media").remove([row.storage_path]);

    // Promote next image to cover if the deleted one was the cover
    if (row.is_cover) {
      const { data: nextMedia } = await sb
        .from("property_media")
        .select("id")
        .eq("property_id", propertyId)
        .order("sort_order", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (nextMedia) {
        await sb
          .from("property_media")
          .update({ is_cover: true })
          .eq("id", nextMedia.id);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
