"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, FileCheck2, Settings2, Upload, X } from "lucide-react";
import type { DocType, PropertyStatus, PropertyType } from "@/lib/database.types";
import {
  formatIstDate,
  formatPropertyStatus,
  formatPropertyType,
} from "@/lib/format";
import { PROPERTY_DOC_MAX_BYTES, PROPERTY_DOC_MIME_TYPES } from "@/lib/validators/admin";
import { usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface VerificationDocItem {
  doc_type: DocType;
  label: string;
  is_required: boolean;
  sort_order: number;
  status: string;
  storage_path: string | null;
  expires_at: string | null;
  verified_at: string | null;
  note: string | null;
}

interface QueueRow {
  property_id: string;
  title: string;
  property_type: PropertyType;
  locality: string;
  status: PropertyStatus;
  owner_name: string;
  created_at: string;
  docs_received: number;
  docs_verified: number;
  docs_required: number;
  documents: VerificationDocItem[];
}

interface VerificationResponse {
  data: QueueRow[];
  counts: {
    pending: number;
    in_review: number;
    verified: number;
    rejected: number;
  };
}

interface RuleRow {
  property_type: PropertyType;
  doc_type: DocType;
  label: string;
  is_required: boolean;
  sort_order: number;
}

function docStatusLabel(status: string): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "received":
      return "Received";
    case "rejected":
      return "Rejected";
    default:
      return "Missing";
  }
}

export function VerificationView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEdit = can("verification", "edit");

  const [tab, setTab] = React.useState<"pending" | "in_review" | "verified" | "rejected">(
    "pending",
  );
  const [selectedPropId, setSelectedPropId] = React.useState<string | null>(null);
  const [uploadingDocType, setUploadingDocType] = React.useState<string | null>(null);

  // Reject doc note dialog
  const [rejectDocTarget, setRejectDocTarget] = React.useState<{
    propertyId: string;
    docType: DocType;
    label: string;
  } | null>(null);
  const [rejectNote, setRejectNote] = React.useState("");

  // Verification rules modal
  const [rulesOpen, setRulesOpen] = React.useState(false);
  const [rulesType, setRulesType] = React.useState<PropertyType>("apartment");
  const [rulesEdits, setRulesEdits] = React.useState<Partial<Record<PropertyType, RuleRow[]>>>({});

  const queueQuery = useQuery<VerificationResponse>({
    queryKey: ["verification-queue", tab],
    queryFn: async () => {
      const res = await fetch(`/api/verification?tab=${tab}`);
      const payload = (await res.json()) as VerificationResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load verification queue");
      return payload;
    },
  });

  const rulesQuery = useQuery<{ data: RuleRow[] }>({
    queryKey: ["verification-rules"],
    enabled: rulesOpen,
    queryFn: async () => {
      const res = await fetch("/api/verification/rules");
      if (!res.ok) throw new Error("Failed to load verification rules");
      return (await res.json()) as { data: RuleRow[] };
    },
  });

  const editableRules = React.useMemo(
    () =>
      rulesEdits[rulesType] ??
      (rulesQuery.data?.data ?? []).filter((r) => r.property_type === rulesType),
    [rulesEdits, rulesQuery.data?.data, rulesType],
  );

  const updateEditableRules = React.useCallback(
    (updater: (prev: RuleRow[]) => RuleRow[]) => {
      setRulesEdits((prev) => {
        const base =
          prev[rulesType] ??
          (rulesQuery.data?.data ?? []).filter((r) => r.property_type === rulesType);
        return { ...prev, [rulesType]: updater(base) };
      });
    },
    [rulesQuery.data?.data, rulesType],
  );

  const docMutation = useMutation({
    mutationFn: async ({
      propertyId,
      docType,
      body,
    }: {
      propertyId: string;
      docType: DocType;
      body: Record<string, unknown>;
    }) => {
      const res = await fetch(`/api/verification/${propertyId}/docs/${docType}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not update document");
      return payload;
    },
    onSuccess: () => {
      toast.success("Document status updated");
      setRejectDocTarget(null);
      setRejectNote("");
      void queryClient.invalidateQueries({ queryKey: ["verification-queue"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Document update failed");
    },
  });

  const propertyActionMutation = useMutation({
    mutationFn: async ({
      propertyId,
      action,
    }: {
      propertyId: string;
      action: "approve" | "reject" | "request_documents";
    }) => {
      const res = await fetch(`/api/verification/${propertyId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Action failed");
      return payload;
    },
    onSuccess: (_res, vars) => {
      const msg =
        vars.action === "approve"
          ? "Property approved and published"
          : vars.action === "reject"
            ? "Property rejected"
            : "Document request sent to assignee";
      toast.success(msg);
      void queryClient.invalidateQueries({ queryKey: ["verification-queue"] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Action failed");
    },
  });

  const saveRulesMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/verification/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_type: rulesType,
          rules: editableRules.map((r) => ({
            doc_type: r.doc_type,
            label: r.label,
            is_required: r.is_required,
          })),
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not save rules");
      return payload;
    },
    onSuccess: () => {
      toast.success(`Saved verification rules for ${formatPropertyType(rulesType)}`);
      setRulesOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["verification-rules"] });
      void queryClient.invalidateQueries({ queryKey: ["verification-queue"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save rules");
    },
  });

  const handleUploadDoc = async (propertyId: string, docType: DocType, file: File) => {
    if (!PROPERTY_DOC_MIME_TYPES.includes(file.type as (typeof PROPERTY_DOC_MIME_TYPES)[number])) {
      toast.error("Only PDF, JPEG, PNG, or WebP files are allowed.");
      return;
    }
    if (file.size > PROPERTY_DOC_MAX_BYTES) {
      toast.error("Document exceeds the 15 MB limit.");
      return;
    }

    setUploadingDocType(docType);
    try {
      const urlRes = await fetch(`/api/verification/${propertyId}/docs/${docType}/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const urlPayload = (await urlRes.json()) as {
        data?: { signedUrl: string; path: string };
        error?: string;
      };
      if (!urlRes.ok || !urlPayload.data) {
        throw new Error(urlPayload.error ?? "Could not create upload URL");
      }

      const uploadRes = await fetch(urlPayload.data.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type, "x-upsert": "false" },
        body: file,
      });
      if (!uploadRes.ok) throw new Error("Upload to storage failed");

      docMutation.mutate({
        propertyId,
        docType,
        body: { status: "received", storage_path: urlPayload.data.path },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingDocType(null);
    }
  };

  const handleViewDoc = async (propertyId: string, docType: DocType) => {
    const res = await fetch(`/api/verification/${propertyId}/docs/${docType}/view`);
    const payload = (await res.json()) as { data?: { url: string }; error?: string };
    if (!res.ok || !payload.data?.url) {
      toast.error(payload.error ?? "No uploaded file to view");
      return;
    }
    window.open(payload.data.url, "_blank", "noopener,noreferrer");
  };

  const rows = React.useMemo(() => queueQuery.data?.data ?? [], [queueQuery.data]);
  const counts = queueQuery.data?.counts ?? {
    pending: 0,
    in_review: 0,
    verified: 0,
    rejected: 0,
  };

  const activeRow =
    rows.find((r) => r.property_id === selectedPropId) ?? rows[0] ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Verification"
        description={`${counts.pending + counts.in_review} properties awaiting legal checks`}
        actions={
          <Button
            disabled={!canEdit}
            title={
              !canEdit
                ? "Disabled: your role does not have permission to edit verification rules."
                : undefined
            }
            onClick={() => setRulesOpen(true)}
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Verification rules
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="pending">Pending ({counts.pending})</TabsTrigger>
          <TabsTrigger value="in_review">In review ({counts.in_review})</TabsTrigger>
          <TabsTrigger value="verified">Verified ({counts.verified})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({counts.rejected})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        {/* Left: Queue Table */}
        <GlassCard className="min-w-0 p-4 sm:p-5">
          {queueQuery.isError ? (
            <ErrorState
              title="Could not load verification queue"
              description="Please try again."
              onRetry={() => void queueQuery.refetch()}
            />
          ) : queueQuery.isLoading ? (
            <div className="space-y-3 py-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-6 w-6" aria-hidden="true" />}
              title="No properties in this tab"
              description="Properties matching this verification stage will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="text-slv-text-muted border-b border-[#d9def4] text-xs">
                    <th className="px-3 py-3 font-semibold">Property</th>
                    <th className="px-3 py-3 font-semibold">Owner</th>
                    <th className="px-3 py-3 font-semibold">Submitted</th>
                    <th className="px-3 py-3 font-semibold">Documents</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const isSelected = activeRow?.property_id === row.property_id;
                    return (
                      <tr
                        key={row.property_id}
                        onClick={() => setSelectedPropId(row.property_id)}
                        className={cn(
                          "cursor-pointer border-b border-[#e5e8f7] transition-colors last:border-b-0",
                          isSelected ? "bg-status-indigo-bg/45" : "hover:bg-white/55",
                        )}
                      >
                        <td className="px-3 py-3.5 font-semibold">{row.title}</td>
                        <td className="text-slv-text-muted px-3 py-3.5">{row.owner_name}</td>
                        <td className="text-slv-text-muted px-3 py-3.5 text-xs">
                          {formatIstDate(row.created_at)}
                        </td>
                        <td className="text-slv-text-muted px-3 py-3.5 tabular-nums">
                          {row.docs_received} of {row.docs_required}
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusBadge status={formatPropertyStatus(row.status)} />
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPropId(row.property_id);
                            }}
                            className="text-slv-indigo-ink cursor-pointer text-xs font-semibold hover:underline"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        {/* Right: Review Checklist Panel */}
        <GlassCard className="min-w-0 p-5">
          {!activeRow ? (
            <p className="text-slv-text-muted text-sm">
              Select a property to review its legal documents.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="text-slv-text text-lg font-bold tracking-tight">
                  Review: {activeRow.title}
                </h2>
                <p className="text-slv-text-muted text-xs">
                  {activeRow.locality} · {activeRow.docs_verified} of {activeRow.docs_required}{" "}
                  required verified
                </p>
              </div>

              <div className="divide-y divide-[#e5e8f7]">
                {activeRow.documents.map((doc) => (
                  <div key={doc.doc_type} className="space-y-2 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slv-text text-sm font-medium">
                        {doc.label}{" "}
                        {!doc.is_required ? (
                          <span className="text-slv-text-muted text-xs">(Optional)</span>
                        ) : null}
                      </span>
                      <StatusBadge status={docStatusLabel(doc.status)} />
                    </div>

                    {doc.note ? (
                      <p className="text-status-red-text text-xs">Note: {doc.note}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {doc.storage_path ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleViewDoc(activeRow.property_id, doc.doc_type)}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View
                        </Button>
                      ) : null}

                      <label
                        className={cn(
                          "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-slv-glass-border-inner bg-white/90 px-3 text-xs font-semibold text-slv-text shadow-xs hover:bg-white",
                          (!canEdit || uploadingDocType === doc.doc_type) &&
                            "pointer-events-none opacity-50",
                        )}
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        {uploadingDocType === doc.doc_type ? "Uploading..." : "Upload"}
                        <input
                          type="file"
                          accept=".pdf,image/jpeg,image/png,image/webp"
                          disabled={!canEdit}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadDoc(activeRow.property_id, doc.doc_type, f);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={!canEdit || doc.status === "verified"}
                        title={
                          !canEdit
                            ? "Disabled: your role cannot verify documents."
                            : doc.status === "verified"
                              ? "Already verified"
                              : undefined
                        }
                        onClick={() =>
                          docMutation.mutate({
                            propertyId: activeRow.property_id,
                            docType: doc.doc_type,
                            body: { status: "verified" },
                          })
                        }
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Verify
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!canEdit}
                        title={!canEdit ? "Disabled: your role cannot reject documents." : undefined}
                        className="text-status-red-text hover:bg-status-red-bg"
                        onClick={() => {
                          setRejectNote(doc.note ?? "");
                          setRejectDocTarget({
                            propertyId: activeRow.property_id,
                            docType: doc.doc_type,
                            label: doc.label,
                          });
                        }}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#e5e8f7] pt-3">
                <Button
                  type="button"
                  disabled={!canEdit || propertyActionMutation.isPending}
                  title={!canEdit ? "Disabled: your role cannot approve properties." : undefined}
                  onClick={() =>
                    propertyActionMutation.mutate({
                      propertyId: activeRow.property_id,
                      action: "approve",
                    })
                  }
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canEdit || propertyActionMutation.isPending}
                  title={!canEdit ? "Disabled: your role cannot request documents." : undefined}
                  onClick={() =>
                    propertyActionMutation.mutate({
                      propertyId: activeRow.property_id,
                      action: "request_documents",
                    })
                  }
                >
                  Request documents
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={!canEdit || propertyActionMutation.isPending}
                  title={!canEdit ? "Disabled: your role cannot reject properties." : undefined}
                  onClick={() =>
                    propertyActionMutation.mutate({
                      propertyId: activeRow.property_id,
                      action: "reject",
                    })
                  }
                >
                  Reject
                </Button>
              </div>
            </div>
          )}
        </GlassCard>
      </div>

      {/* Reject Document Note Dialog */}
      <Dialog
        open={Boolean(rejectDocTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectDocTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {rejectDocTarget?.label}</DialogTitle>
            <DialogDescription>
              Explain what is wrong with this document so the team can upload a corrected copy.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectDocTarget) return;
              docMutation.mutate({
                propertyId: rejectDocTarget.propertyId,
                docType: rejectDocTarget.docType,
                body: { status: "rejected", note: rejectNote.trim() },
              });
            }}
            className="space-y-4"
          >
            <Input
              aria-label="Rejection note"
              placeholder="e.g. EC is older than 6 months / blurry scan"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setRejectDocTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={docMutation.isPending}>
                Reject document
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Verification Rules Modal */}
      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Verification rules</DialogTitle>
            <DialogDescription>
              Configure which documents are required before each property type can go Active.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">
                Property type
              </label>
              <Select
                value={rulesType}
                onValueChange={(v) => {
                  setRulesType(v as PropertyType);
                }}
              >
                <SelectTrigger aria-label="Rule property type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="apartment">Apartment</SelectItem>
                  <SelectItem value="villa">Villa</SelectItem>
                  <SelectItem value="house">House</SelectItem>
                  <SelectItem value="plot">Plot</SelectItem>
                  <SelectItem value="commercial">Commercial</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2.5">
              {editableRules.map((rule) => (
                <div
                  key={rule.doc_type}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[#e5e8f7] bg-white/80 p-2.5"
                >
                  <Input
                    aria-label={`Label for ${rule.doc_type}`}
                    value={rule.label}
                    onChange={(e) =>
                      updateEditableRules((prev) =>
                        prev.map((r) =>
                          r.doc_type === rule.doc_type ? { ...r, label: e.target.value } : r,
                        ),
                      )
                    }
                    className="h-8 text-xs"
                  />
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-slv-text-muted text-xs">Required</span>
                    <Switch
                      checked={rule.is_required}
                      aria-label={`Require ${rule.label}`}
                      onCheckedChange={(checked) =>
                        updateEditableRules((prev) =>
                          prev.map((r) =>
                            r.doc_type === rule.doc_type ? { ...r, is_required: checked } : r,
                          ),
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRulesOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveRulesMutation.isPending}
              onClick={() => saveRulesMutation.mutate()}
            >
              {saveRulesMutation.isPending ? "Saving..." : "Save rules"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
