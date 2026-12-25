import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { activityLogQuerySchema } from "@/lib/validators/phase9";
import { buildSafeCsv } from "@/lib/export";
import { formatInr } from "@/lib/format";

function formatSettingOrValue(field: string, val: unknown): string {
  if (val === null || val === undefined) return "—";
  if ((field === "price" || field === "final_price" || field === "budget_max") && typeof val === "number") {
    return formatInr(val);
  }
  if (typeof val === "boolean") return val ? "On" : "Off";
  if (typeof val === "string") return val.replace(/_/g, " ");
  return JSON.stringify(val);
}

function buildReadableDetails(
  entityTable: string,
  label: string | null,
  changes: Record<string, { old?: unknown; new?: unknown }> | null,
): string {
  const baseLabel = label || entityTable;
  if (!changes || typeof changes !== "object") return baseLabel;

  const entries = Object.entries(changes).filter(([k]) => k !== "updated_at" && k !== "created_at");
  if (entries.length === 0) return baseLabel;

  const firstEntry = entries[0];
  if (!firstEntry) return baseLabel;
  const [field, diff] = firstEntry;
  if (diff && typeof diff === "object" && ("old" in diff || "new" in diff)) {
    const oldVal = formatSettingOrValue(field, diff.old);
    const newVal = formatSettingOrValue(field, diff.new);
    if (diff.old !== undefined && diff.old !== null && diff.new !== undefined && diff.new !== null) {
      return `${baseLabel}: ${field.replace(/_/g, " ")} ${oldVal} → ${newVal}`;
    }
    if (diff.new !== undefined && diff.new !== null) {
      return `${baseLabel}: ${field.replace(/_/g, " ")} ${newVal}`;
    }
  }
  return baseLabel;
}

function buildActionSummary(action: string, entityTable: string, changes: Record<string, unknown> | null): string {
  if (action === "update" && changes && "price" in changes) return "Edited price";
  if (action === "update" && changes && "stage" in changes) return "Changed stage";
  if (action === "update" && changes && "status" in changes) return `Updated ${entityTable.replace(/_/g, " ")} status`;
  if (action === "update" && entityTable === "app_settings") return "Updated settings";
  if (action === "insert") return `Created ${entityTable.replace(/_/g, " ")}`;
  if (action === "delete") return `Removed ${entityTable.replace(/_/g, " ")}`;
  return `${action} ${entityTable.replace(/_/g, " ")}`;
}

export async function GET(request: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const { data: canView } = await sb.rpc("has_perm", { m: "activity_log", a: "view" });
    if (!canView) {
      return NextResponse.json(
        { error: "You do not have permission to view the activity log" },
        { status: 403 },
      );
    }

    const sp = request.nextUrl.searchParams;
    const exportKind = sp.get("export");
    const parsed = activityLogQuerySchema.safeParse({
      q: sp.get("q") ?? "",
      actorId: sp.get("actorId") || undefined,
      module: sp.get("module") || undefined,
      days: sp.get("days") || "30",
      page: sp.get("page") ?? "1",
      pageSize: sp.get("pageSize") ?? "20",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid filters" },
        { status: 400 },
      );
    }

    const { q, actorId, module: mod, days, page, pageSize } = parsed.data;

    let query = sb
      .from("activity_log")
      .select("id, actor_id, module, action, entity_table, entity_id, label, changes, created_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false });

    if (actorId) query = query.eq("actor_id", actorId);
    if (mod) query = query.eq("module", mod);
    if (days !== "all") {
      const since = new Date(Date.now() - Number(days) * 86_400_000).toISOString();
      query = query.gte("created_at", since);
    }
    if (q) {
      const term = q.replace(/[%_]/g, "");
      query = query.or(`label.ilike.%${term}%,action.ilike.%${term}%,entity_table.ilike.%${term}%`);
    }

    if (exportKind === "csv") {
      query = query.limit(1000);
    } else {
      const from = (page - 1) * pageSize;
      query = query.range(from, from + pageSize - 1);
    }

    const [logRes, usersRes] = await Promise.all([
      query,
      sb.from("profiles").select("id, full_name, email").order("full_name", { ascending: true }),
    ]);

    if (logRes.error) throw logRes.error;
    if (usersRes.error) throw usersRes.error;

    const userMap = new Map<string, string>();
    for (const u of usersRes.data ?? []) {
      userMap.set(u.id, u.full_name?.trim() || u.email || "Team member");
    }

    const rows = (logRes.data ?? []).map((row) => {
      const changesObj =
        row.changes && typeof row.changes === "object" && !Array.isArray(row.changes)
          ? (row.changes as Record<string, { old?: unknown; new?: unknown }>)
          : null;
      return {
        id: row.id,
        actor_id: row.actor_id,
        actor_name: row.actor_id ? (userMap.get(row.actor_id) ?? "System") : "System",
        module: row.module,
        action: row.action,
        action_summary: buildActionSummary(row.action, row.entity_table, changesObj),
        entity_table: row.entity_table,
        entity_id: row.entity_id,
        label: row.label,
        details: buildReadableDetails(row.entity_table, row.label, changesObj),
        created_at: row.created_at,
      };
    });

    if (exportKind === "csv") {
      const csv = buildSafeCsv(
        ["Time (IST)", "User", "Action", "Module", "Details"],
        rows.map((r) => [
          new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(r.created_at)),
          r.actor_name,
          r.action_summary,
          r.module,
          r.details,
        ]),
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="slv-activity-log-${days}d.csv"`,
        },
      });
    }

    return NextResponse.json({
      rows,
      total: logRes.count ?? rows.length,
      page,
      pageSize,
      users: (usersRes.data ?? []).map((u) => ({
        id: u.id,
        name: u.full_name?.trim() || u.email || "Team member",
      })),
    });
  } catch (e) {
    return fail(e);
  }
}
