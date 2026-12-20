import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { registerMediaSchema, updateMediaOrderSchema } from "@/lib/validators/property";

const uuidSchema = z.string().uuid();

export function isValidPropertyMediaPath(propertyId: string, storagePath: string): boolean {
  if (!storagePath.startsWith(`${propertyId}/`)) return false;
  if (storagePath.includes("..") || storagePath.includes("\\")) return false;
  const suffix = storagePath.slice(propertyId.length + 1);
  return /^[a-zA-Z0-9._-]+$/.test(suffix);
}

/** POST /api/properties/[id]/media: registers an uploaded storage object on the property. */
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

    const body = registerMediaSchema.parse(await req.json());
    if (!isValidPropertyMediaPath(propertyId, body.storage_path)) {
      return NextResponse.json(
        { error: "Invalid media path: file path must belong to this property" },
        { status: 422 },
      );
    }

    const { data: existingMedia, error: listErr } = await sb
      .from("property_media")
      .select("id, sort_order, is_cover")
      .eq("property_id", propertyId)
      .order("sort_order", { ascending: false });

    if (listErr) throw listErr;

    const maxSort = existingMedia?.[0]?.sort_order ?? -1;
    const hasCover = Boolean(existingMedia?.some((m) => m.is_cover));
    const shouldBeCover = body.is_cover || !hasCover;

    if (shouldBeCover && hasCover) {
      const { error: clearErr } = await sb
        .from("property_media")
        .update({ is_cover: false })
        .eq("property_id", propertyId)
        .eq("is_cover", true);
      if (clearErr) throw clearErr;
    }

    const { data, error } = await sb
      .from("property_media")
      .insert({
        property_id: propertyId,
        storage_path: body.storage_path,
        kind: body.kind,
        sort_order: maxSort + 1,
        is_cover: shouldBeCover,
      })
      .select("*")
      .single();

    if (error) throw error;

    const { data: publicUrlData } = sb.storage
      .from("property-media")
      .getPublicUrl(data.storage_path);

    return NextResponse.json(
      { data: { ...data, public_url: publicUrlData.publicUrl } },
      { status: 201 },
    );
  } catch (e) {
    return fail(e);
  }
}

/** PATCH /api/properties/[id]/media: reorders photos or sets the cover image. */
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

    const body = updateMediaOrderSchema.parse(await req.json());

    if (body.action === "set_cover") {
      const { error: clearErr } = await sb
        .from("property_media")
        .update({ is_cover: false })
        .eq("property_id", propertyId)
        .eq("is_cover", true);
      if (clearErr) throw clearErr;

      const { data, error } = await sb
        .from("property_media")
        .update({ is_cover: true })
        .eq("id", body.media_id)
        .eq("property_id", propertyId)
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ data });
    }

    // Reorder
    await Promise.all(
      body.ordered_ids.map((mediaId, index) =>
        sb
          .from("property_media")
          .update({ sort_order: index })
          .eq("id", mediaId)
          .eq("property_id", propertyId),
      ),
    );

    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
