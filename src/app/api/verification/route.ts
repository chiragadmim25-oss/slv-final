import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import type { PropertyStatus } from "@/lib/database.types";

const TAB_STATUS_MAP: Record<string, PropertyStatus[]> = {
  pending: ["draft", "pending_verification"],
  in_review: ["in_review"],
  verified: ["active"],
  rejected: ["rejected"],
};

export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView, error: permErr } = await sb.rpc("has_perm", {
      m: "verification",
      a: "view",
    });
    if (permErr) throw permErr;
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view verification" },
        { status: 403 },
      );
    }

    const tab = req.nextUrl.searchParams.get("tab") ?? "pending";
    const statuses = TAB_STATUS_MAP[tab] ?? TAB_STATUS_MAP.pending!;

    const [propsRes, reqRulesRes, countsRes] = await Promise.all([
      sb
        .from("properties")
        .select(
          "id, title, property_type, locality, status, owner_id, assigned_to, created_by, created_at, owner:customers!owner_id(id, full_name)",
        )
        .in("status", statuses)
        .order("created_at", { ascending: false }),
      sb
        .from("required_documents")
        .select("property_type, doc_type, label, is_required, sort_order")
        .order("sort_order", { ascending: true }),
      sb
        .from("properties")
        .select("status")
        .in("status", ["draft", "pending_verification", "in_review", "active", "rejected"]),
    ]);

    if (propsRes.error) throw propsRes.error;
    if (reqRulesRes.error) throw reqRulesRes.error;

    const propIds = (propsRes.data ?? []).map((p) => p.id);
    const docsRes =
      propIds.length > 0
        ? await sb.from("property_documents").select("*").in("property_id", propIds)
        : { data: [], error: null };

    if (docsRes.error) throw docsRes.error;

    const docsByProp = new Map<string, typeof docsRes.data>();
    for (const d of docsRes.data ?? []) {
      const list = docsByProp.get(d.property_id) ?? [];
      list.push(d);
      docsByProp.set(d.property_id, list);
    }

    const rulesByType = new Map<string, typeof reqRulesRes.data>();
    for (const r of reqRulesRes.data ?? []) {
      const list = rulesByType.get(r.property_type) ?? [];
      list.push(r);
      rulesByType.set(r.property_type, list);
    }

    const queue = (propsRes.data ?? []).map((prop) => {
      const rules = rulesByType.get(prop.property_type) ?? [];
      const propDocs = docsByProp.get(prop.id) ?? [];
      const docMap = new Map(propDocs.map((d) => [d.doc_type, d]));

      const documents = rules.map((r) => {
        const existing = docMap.get(r.doc_type);
        return {
          doc_type: r.doc_type,
          label: r.label,
          is_required: r.is_required,
          sort_order: r.sort_order,
          status: existing?.status ?? "missing",
          storage_path: existing?.storage_path ?? null,
          expires_at: existing?.expires_at ?? null,
          verified_at: existing?.verified_at ?? null,
          note: existing?.note ?? null,
        };
      });

      const requiredDocs = documents.filter((d) => d.is_required);
      const docsReceived = requiredDocs.filter(
        (d) => d.status === "received" || d.status === "verified",
      ).length;
      const docsVerified = requiredDocs.filter((d) => d.status === "verified").length;

      return {
        property_id: prop.id,
        title: prop.title,
        property_type: prop.property_type,
        locality: prop.locality,
        status: prop.status,
        owner_name: (prop.owner as { full_name?: string } | null)?.full_name ?? "Unassigned",
        created_at: prop.created_at,
        docs_received: docsReceived,
        docs_verified: docsVerified,
        docs_required: requiredDocs.length,
        documents,
      };
    });

    const allStatuses = countsRes.data ?? [];
    const counts = {
      pending: allStatuses.filter(
        (p) => p.status === "draft" || p.status === "pending_verification",
      ).length,
      in_review: allStatuses.filter((p) => p.status === "in_review").length,
      verified: allStatuses.filter((p) => p.status === "active").length,
      rejected: allStatuses.filter((p) => p.status === "rejected").length,
    };

    return NextResponse.json({ data: queue, counts });
  } catch (e) {
    return fail(e);
  }
}
