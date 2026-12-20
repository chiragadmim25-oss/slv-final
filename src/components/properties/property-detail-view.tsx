"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  FileCheck2,
  Trash2,
} from "lucide-react";
import type {
  ListingType,
  PossessionStatus,
  PropertyStatus,
  PropertyType,
} from "@/lib/database.types";
import type { UploadedPropertyMedia } from "@/lib/media/upload-property-photo";
import { updatePropertySchema } from "@/lib/validators/property";
import {
  formatInr,
  formatIstDateTime,
  formatPropertyStatus,
  formatPropertyType,
  formatViews,
} from "@/lib/format";
import { usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LivePhotosManager } from "@/components/properties/property-photos-manager";
import { toast } from "@/components/ui/toast";

interface PropertyDetailResponse {
  data: {
    property: {
      id: string;
      title: string;
      listing_type: ListingType;
      property_type: PropertyType;
      bhk: number | null;
      price: number;
      area_sqft: number | null;
      locality: string;
      city: string;
      address: string | null;
      description: string | null;
      amenities: string[];
      possession: PossessionStatus | null;
      status: PropertyStatus;
      view_count: number;
      published_at: string | null;
      sold_at: string | null;
      created_at: string;
      updated_at: string;
      owner: {
        id: string;
        full_name: string;
        phone: string | null;
        email: string | null;
        type: string;
        notes: string | null;
      } | null;
    };
    media: UploadedPropertyMedia[];
    documents: Array<{
      doc_type: string;
      label: string;
      is_required: boolean;
      sort_order: number;
      status: string;
      verified_at: string | null;
      expires_at: string | null;
      note: string | null;
    }>;
    activity: Array<{
      id: number;
      actor_id: string | null;
      action: string;
      label: string | null;
      changes: Record<string, { old?: unknown; new?: unknown }>;
      created_at: string;
    }>;
  };
}

const ALL_STATUSES: PropertyStatus[] = [
  "draft",
  "pending_verification",
  "in_review",
  "active",
  "on_hold",
  "sold",
  "rented",
  "rejected",
];

function formatDocStatusLabel(status: string): string {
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

function PropertyDetailsForm({
  prop,
  canEdit,
  isSaving,
  onSave,
}: {
  prop: PropertyDetailResponse["data"]["property"];
  canEdit: boolean;
  isSaving: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = React.useState(prop.title);
  const [price, setPrice] = React.useState(String(prop.price));
  const [areaSqft, setAreaSqft] = React.useState(prop.area_sqft ? String(prop.area_sqft) : "");
  const [bhk, setBhk] = React.useState(prop.bhk ? String(prop.bhk) : "");
  const [locality, setLocality] = React.useState(prop.locality);
  const [city, setCity] = React.useState(prop.city);
  const [address, setAddress] = React.useState(prop.address ?? "");
  const [possession, setPossession] = React.useState<PossessionStatus>(
    prop.possession ?? "ready",
  );
  const [description, setDescription] = React.useState(prop.description ?? "");

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const parsed = updatePropertySchema.safeParse({
      title: title.trim(),
      price: Number(price),
      area_sqft: areaSqft.trim() ? Number(areaSqft) : null,
      bhk: prop.property_type === "plot" || !bhk.trim() ? null : Number(bhk),
      locality: locality.trim(),
      city: city.trim(),
      address: address.trim() || undefined,
      possession,
      description: description.trim() || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form fields.");
      return;
    }
    onSave(parsed.data);
  };

  return (
    <form onSubmit={handleSaveDetails} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="edit-title" className="text-slv-text mb-1.5 block text-xs font-semibold">
          Title
        </label>
        <Input
          id="edit-title"
          disabled={!canEdit}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="edit-price" className="text-slv-text mb-1.5 block text-xs font-semibold">
          {prop.listing_type === "rent" ? "Monthly rent (INR)" : "Price (INR)"}
        </label>
        <Input
          id="edit-price"
          type="number"
          disabled={!canEdit}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="edit-area" className="text-slv-text mb-1.5 block text-xs font-semibold">
          Area (sq.ft)
        </label>
        <Input
          id="edit-area"
          type="number"
          disabled={!canEdit}
          value={areaSqft}
          onChange={(e) => setAreaSqft(e.target.value)}
        />
      </div>

      {prop.property_type !== "plot" && prop.property_type !== "commercial" ? (
        <div>
          <label htmlFor="edit-bhk" className="text-slv-text mb-1.5 block text-xs font-semibold">
            BHK
          </label>
          <Input
            id="edit-bhk"
            type="number"
            disabled={!canEdit}
            value={bhk}
            onChange={(e) => setBhk(e.target.value)}
          />
        </div>
      ) : null}

      <div>
        <label className="text-slv-text mb-1.5 block text-xs font-semibold">Possession</label>
        <Select
          disabled={!canEdit}
          value={possession}
          onValueChange={(v) => setPossession(v as PossessionStatus)}
        >
          <SelectTrigger aria-label="Possession">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ready">Ready to move</SelectItem>
            <SelectItem value="under_construction">Under construction</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <label htmlFor="edit-locality" className="text-slv-text mb-1.5 block text-xs font-semibold">
          Locality
        </label>
        <Input
          id="edit-locality"
          disabled={!canEdit}
          value={locality}
          onChange={(e) => setLocality(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="edit-city" className="text-slv-text mb-1.5 block text-xs font-semibold">
          City
        </label>
        <Input
          id="edit-city"
          disabled={!canEdit}
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="edit-address" className="text-slv-text mb-1.5 block text-xs font-semibold">
          Internal street address
        </label>
        <Input
          id="edit-address"
          disabled={!canEdit}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>

      <div className="sm:col-span-2">
        <label
          htmlFor="edit-description"
          className="text-slv-text mb-1.5 block text-xs font-semibold"
        >
          Description
        </label>
        <textarea
          id="edit-description"
          rows={3}
          disabled={!canEdit}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="border-slv-glass-border-inner text-slv-text w-full rounded-[12px] border bg-white/92 p-3 text-sm disabled:opacity-60"
        />
      </div>

      <div className="flex items-center justify-between sm:col-span-2">
        <span className="text-slv-text-muted text-xs">
          Type: {formatPropertyType(prop.property_type)} · Created{" "}
          {formatIstDateTime(prop.created_at)}
        </span>
        <Button
          type="submit"
          disabled={!canEdit || isSaving}
          title={
            !canEdit
              ? "Disabled: your role does not have permission to edit properties."
              : undefined
          }
        >
          {isSaving ? "Saving..." : "Save details"}
        </Button>
      </div>
    </form>
  );
}

export function PropertyDetailView({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { buildHref } = useDateRange();

  const canEdit = can("properties", "edit");
  const canDelete = can("properties", "delete");

  const [statusBlockError, setStatusBlockError] = React.useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const { data, isLoading, isError, refetch } = useQuery<PropertyDetailResponse>({
    queryKey: ["property", propertyId],
    queryFn: async () => {
      const res = await fetch(`/api/properties/${propertyId}`);
      const payload = (await res.json()) as PropertyDetailResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Failed to load property");
      }
      return payload;
    },
  });

  const prop = data?.data.property;

  const updateMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const res = await fetch(`/api/properties/${propertyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not update property");
      }
      return payload;
    },
    onSuccess: (_res, vars) => {
      setStatusBlockError(null);
      if (typeof vars.status === "string") {
        toast.success(`Status updated to ${formatPropertyStatus(vars.status as PropertyStatus)}`);
      } else {
        toast.success("Property details saved");
      }
      void queryClient.invalidateQueries({ queryKey: ["property", propertyId] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
    },
    onError: (err, vars) => {
      const msg = err instanceof Error ? err.message : "Update failed";
      if (typeof vars.status === "string") {
        setStatusBlockError(msg);
      }
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/properties/${propertyId}`, { method: "DELETE" });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not delete property");
      }
    },
    onSuccess: () => {
      toast.success("Property deleted");
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      router.replace(buildHref("/properties"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-72" />
        <GlassCard className="p-6">
          <Skeleton className="h-64 w-full" />
        </GlassCard>
      </div>
    );
  }

  if (isError || !prop) {
    return (
      <ErrorState
        title="Could not load property"
        description="This listing may have been removed or you may not have access."
        onRetry={() => void refetch()}
      />
    );
  }

  const media = data.data.media;
  const documents = data.data.documents;
  const activity = data.data.activity;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={prop.title}
        description={`${prop.locality}, ${prop.city} · ${formatInr(prop.price, prop.listing_type)} · ${formatViews(prop.view_count)} views`}
        badge={<StatusBadge status={formatPropertyStatus(prop.status)} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" asChild>
              <Link href={buildHref("/properties")}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  disabled={!canEdit || updateMutation.isPending}
                  title={
                    !canEdit
                      ? "Disabled: your role does not have permission to edit property status."
                      : "Change listing status"
                  }
                >
                  Status: {formatPropertyStatus(prop.status)}
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Change status</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {ALL_STATUSES.map((st) => (
                  <DropdownMenuItem
                    key={st}
                    disabled={st === prop.status}
                    onSelect={() => updateMutation.mutate({ status: st })}
                  >
                    {st === "active" ? "Active (Publish)" : formatPropertyStatus(st)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {canDelete ? (
              <Button
                variant="destructive"
                size="icon"
                aria-label="Delete property"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        }
      />

      {statusBlockError ? (
        <div
          role="alert"
          className="border-status-red-border bg-status-red-bg text-status-red-text flex items-start gap-3 rounded-[16px] border px-4 py-3 text-sm font-medium"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-bold">Cannot publish property yet</p>
            <p className="mt-0.5">{statusBlockError}</p>
          </div>
        </div>
      ) : null}

      <GlassCard className="p-4 sm:p-6">
        <Tabs defaultValue="details">
          <TabsList className="flex-wrap">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="photos">Photos ({media.length})</TabsTrigger>
            <TabsTrigger value="documents">Documents ({documents.length})</TabsTrigger>
            <TabsTrigger value="owner">Owner</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <PropertyDetailsForm
              key={prop.updated_at}
              prop={prop}
              canEdit={canEdit}
              isSaving={updateMutation.isPending}
              onSave={(body) => updateMutation.mutate(body)}
            />
          </TabsContent>

          <TabsContent value="photos">
            <LivePhotosManager
              propertyId={propertyId}
              media={media}
              canEdit={canEdit}
              onChange={() => void refetch()}
            />
          </TabsContent>

          <TabsContent value="documents">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-slv-text-muted text-xs">
                  Required documents must all be verified before this listing can go Active.
                </p>
                <Link
                  href={buildHref("/verification")}
                  className="text-slv-indigo-ink inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                >
                  <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Verification queue
                </Link>
              </div>

              <div className="space-y-2">
                {documents.map((doc) => (
                  <GlassCard
                    key={doc.doc_type}
                    variant="inner"
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-slv-text text-sm font-semibold">
                        {doc.label}{" "}
                        {!doc.is_required ? (
                          <span className="text-slv-text-muted text-xs font-normal">
                            (Optional)
                          </span>
                        ) : null}
                      </p>
                      {doc.note ? (
                        <p className="text-slv-text-muted mt-0.5 text-xs">{doc.note}</p>
                      ) : null}
                    </div>
                    <StatusBadge status={formatDocStatusLabel(doc.status)} />
                  </GlassCard>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="owner">
            {prop.owner ? (
              <GlassCard variant="inner" className="grid gap-4 p-5 sm:grid-cols-2">
                <div>
                  <span className="text-slv-text-muted text-xs">Owner name</span>
                  <p className="text-slv-text font-semibold">{prop.owner.full_name}</p>
                </div>
                <div>
                  <span className="text-slv-text-muted text-xs">Phone</span>
                  <p className="text-slv-text font-semibold">{prop.owner.phone ?? "—"}</p>
                </div>
                <div>
                  <span className="text-slv-text-muted text-xs">Email</span>
                  <p className="text-slv-text font-semibold">{prop.owner.email ?? "—"}</p>
                </div>
                <div>
                  <span className="text-slv-text-muted text-xs">Notes</span>
                  <p className="text-slv-text text-sm">{prop.owner.notes ?? "—"}</p>
                </div>
              </GlassCard>
            ) : (
              <p className="text-slv-text-muted py-6 text-center text-sm">
                No owner is linked to this listing yet.
              </p>
            )}
          </TabsContent>

          <TabsContent value="activity">
            {activity.length === 0 ? (
              <p className="text-slv-text-muted py-6 text-center text-sm">
                No activity entries recorded yet (or your role does not have Activity log view
                permission).
              </p>
            ) : (
              <div className="space-y-2.5">
                {activity.map((entry) => (
                  <GlassCard
                    key={entry.id}
                    variant="inner"
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <span className="font-semibold capitalize">{entry.action}</span>
                      {entry.label ? (
                        <span className="text-slv-text-muted"> · {entry.label}</span>
                      ) : null}
                      <p className="text-slv-text-muted mt-0.5 text-xs">
                        Fields: {Object.keys(entry.changes ?? {}).join(", ") || "—"}
                      </p>
                    </div>
                    <span className="text-slv-text-muted text-xs">
                      {formatIstDateTime(entry.created_at)}
                    </span>
                  </GlassCard>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </GlassCard>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete property listing?"
        description={`This will permanently delete "${prop.title}". This action cannot be undone.`}
        confirmLabel="Delete listing"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}
