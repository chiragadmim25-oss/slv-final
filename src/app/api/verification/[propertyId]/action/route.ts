import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, requireUser } from "@/lib/http";
import { verificationPropertyActionSchema } from "@/lib/validators/admin";

const uuidSchema = z.string().uuid();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ propertyId: string }> },
) {
  try {
    const { propertyId: rawId } = await context.params;
    const propertyId = uuidSchema.parse(rawId);

    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canEdit, error: permErr } = await sb.rpc("has_perm", {
      m: "verification",
      a: "edit",
    });
    if (permErr) throw permErr;
    if (!canEdit) {
      return NextResponse.json(
        { error: "You do not have permission to review verification" },
        { status: 403 },
      );
    }

    const body = verificationPropertyActionSchema.parse(await req.json());

    const { data: prop, error: fetchErr } = await sb
      .from("properties")
      .select("id, title, locality, assigned_to, created_by")
      .eq("id", propertyId)
      .single();
    if (fetchErr) throw fetchErr;

    const nextStatus =
      body.action === "approve"
        ? "active"
        : body.action === "reject"
          ? "rejected"
          : "pending_verification";

    // Use user-scoped client (or admin only if caller lacks properties:edit; verification:edit is checked above)
    const admin = createAdminClient();
    const { data: updated, error: updateErr } = await admin
      .from("properties")
      .update({ status: nextStatus })
      .eq("id", propertyId)
      .select("id, title, status, published_at")
      .single();

    if (updateErr) throw updateErr;

    if (body.action === "request_documents") {
      const recipientId = prop.assigned_to ?? prop.created_by;
      if (recipientId) {
        await admin.from("notifications").insert({
          user_id: recipientId,
          kind: "verification",
          title: "Documents requested for property",
          body: `${prop.title} (${prop.locality}) needs missing or updated legal documents.${body.note ? ` Note: ${body.note}` : ""}`,
          entity_table: "properties",
          entity_id: prop.id,
        });
      }
    }

    return NextResponse.json({ data: updated });
  } catch (e) {
    return fail(e);
  }
}
