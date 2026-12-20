"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Lock,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import type {
  ListingType,
  PossessionStatus,
  PropertyType,
} from "@/lib/database.types";
import {
  createOwnerInlineSchema,
  createPropertySchema,
} from "@/lib/validators/property";
import {
  uploadPropertyPhoto,
  validatePropertyPhotoFile,
} from "@/lib/media/upload-property-photo";
import { formatInr, formatPropertyType, normalizeIndianPhone } from "@/lib/format";
import { usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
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
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface OwnerOption {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
}

interface StagedPhoto {
  localId: string;
  file: File;
  previewUrl: string;
  isCover: boolean;
}

const STEPS = [
  { id: 0, label: "Details" },
  { id: 1, label: "Location" },
  { id: 2, label: "Owner" },
  { id: 3, label: "Photos" },
  { id: 4, label: "Review" },
] as const;

export function PostPropertyWizard() {
  const router = useRouter();
  const { can } = usePermissions();
  const { buildHref } = useDateRange();
  const canCreate = can("properties", "create");

  const [step, setStep] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [stepError, setStepError] = React.useState<string | null>(null);

  // Form fields
  const [title, setTitle] = React.useState("");
  const [listingType, setListingType] = React.useState<ListingType>("sale");
  const [propertyType, setPropertyType] = React.useState<PropertyType>("apartment");
  const [bhk, setBhk] = React.useState<string>("2");
  const [price, setPrice] = React.useState<string>("");
  const [areaSqft, setAreaSqft] = React.useState<string>("");
  const [possession, setPossession] = React.useState<PossessionStatus>("ready");
  const [description, setDescription] = React.useState("");
  const [amenitiesText, setAmenitiesText] = React.useState("");

  const [locality, setLocality] = React.useState("");
  const [city, setCity] = React.useState("Bangalore");
  const [address, setAddress] = React.useState("");

  const [ownerId, setOwnerId] = React.useState<string>("none");
  const [showNewOwner, setShowNewOwner] = React.useState(false);
  const [newOwnerName, setNewOwnerName] = React.useState("");
  const [newOwnerPhone, setNewOwnerPhone] = React.useState("+91");
  const [newOwnerEmail, setNewOwnerEmail] = React.useState("");
  const [creatingOwner, setCreatingOwner] = React.useState(false);

  const [stagedPhotos, setStagedPhotos] = React.useState<StagedPhoto[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { data: owners = [], refetch: refetchOwners } = useQuery<OwnerOption[]>({
    queryKey: ["owners"],
    enabled: canCreate,
    queryFn: async () => {
      const res = await fetch("/api/customers?type=owner");
      const payload = (await res.json()) as { data?: OwnerOption[] };
      return payload.data ?? [];
    },
  });

  if (!canCreate) {
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Access denied" />
        <EmptyState
          icon={<Lock className="h-6 w-6" aria-hidden="true" />}
          badge={<StatusBadge status="Restricted" tone="red" />}
          title="You cannot post new properties"
          description="Your role does not have permission to create property listings."
          action={
            <Button variant="secondary" asChild>
              <Link href={buildHref("/properties")}>Back to Properties</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const buildPayload = () => {
    const parsedPrice = Number(price);
    const parsedArea = areaSqft.trim() ? Number(areaSqft) : null;
    const parsedBhk =
      propertyType === "plot" || propertyType === "commercial" || !bhk.trim()
        ? null
        : Number(bhk);
    const amenities = amenitiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      title: title.trim(),
      listing_type: listingType,
      property_type: propertyType,
      bhk: parsedBhk,
      price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      area_sqft: parsedArea && Number.isFinite(parsedArea) ? parsedArea : null,
      locality: locality.trim(),
      city: city.trim() || "Bangalore",
      address: address.trim() || undefined,
      description: description.trim() || undefined,
      amenities,
      possession,
      owner_id: ownerId !== "none" ? ownerId : null,
    };
  };

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 0) {
      const partial = createPropertySchema.safeParse({
        ...buildPayload(),
        locality: "Bangalore",
      });
      if (!partial.success) {
        setStepError(partial.error.issues[0]?.message ?? "Please complete property details.");
        return false;
      }
    }
    if (step === 1) {
      const full = createPropertySchema.safeParse(buildPayload());
      if (!full.success) {
        setStepError(full.error.issues[0]?.message ?? "Please enter a valid locality.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
  };

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next: StagedPhoto[] = [];
    for (const file of Array.from(fileList)) {
      const err = validatePropertyPhotoFile(file);
      if (err) {
        toast.error(err);
        return;
      }
      next.push({
        localId: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        isCover: stagedPhotos.length === 0 && next.length === 0,
      });
    }
    setStagedPhotos((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCreateInlineOwner = async () => {
    setStepError(null);
    const normalizedPhone = normalizeIndianPhone(newOwnerPhone);
    const parsed = createOwnerInlineSchema.safeParse({
      full_name: newOwnerName,
      phone: normalizedPhone,
      email: newOwnerEmail,
    });
    if (!parsed.success) {
      setStepError(parsed.error.issues[0]?.message ?? "Invalid owner details.");
      return;
    }

    setCreatingOwner(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const payload = (await res.json()) as { data?: OwnerOption; error?: string };
      if (!res.ok || !payload.data) {
        setStepError(payload.error ?? "Could not save owner.");
        return;
      }
      await refetchOwners();
      setOwnerId(payload.data.id);
      setShowNewOwner(false);
      setNewOwnerName("");
      setNewOwnerPhone("+91");
      setNewOwnerEmail("");
      toast.success(`Owner "${payload.data.full_name}" added`);
    } finally {
      setCreatingOwner(false);
    }
  };

  const handleSubmitDraft = async () => {
    setStepError(null);
    const parsed = createPropertySchema.safeParse(buildPayload());
    if (!parsed.success) {
      setStepError(parsed.error.issues[0]?.message ?? "Please review the form fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const payload = (await res.json()) as {
        data?: { id: string; title: string };
        error?: string;
      };
      if (!res.ok || !payload.data) {
        setStepError(payload.error ?? "Could not create property draft.");
        return;
      }

      const propertyId = payload.data.id;
      for (const photo of stagedPhotos) {
        await uploadPropertyPhoto(propertyId, photo.file, photo.isCover);
      }

      toast.success("Draft property created with document checklist");
      router.push(buildHref(`/properties/${propertyId}`));
      router.refresh();
    } catch (err) {
      setStepError(err instanceof Error ? err.message : "Failed to save draft property.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOwner = owners.find((o) => o.id === ownerId) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Post property"
        description="Save creates a draft listing and generates its legal verification checklist."
        actions={
          <Button variant="secondary" asChild>
            <Link href={buildHref("/properties")}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Properties
            </Link>
          </Button>
        }
      />

      {/* Stepper */}
      <GlassCard className="p-4">
        <ol className="flex flex-wrap items-center gap-2 sm:gap-4" aria-label="Wizard steps">
          {STEPS.map((s) => {
            const done = s.id < step;
            const current = s.id === step;
            return (
              <li key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (s.id < step) setStep(s.id);
                  }}
                  disabled={s.id > step}
                  className={cn(
                    "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    current && "bg-slv-indigo text-white shadow-sm",
                    done && "bg-status-green-bg text-status-green-text cursor-pointer",
                    !current && !done && "bg-white/75 text-slv-text-muted",
                  )}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full text-[11px]">
                    {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : s.id + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </GlassCard>

      <GlassCard className="p-5 sm:p-7">
        {stepError ? (
          <div
            role="alert"
            className="border-status-red-border bg-status-red-bg text-status-red-text mb-5 rounded-[12px] border px-4 py-3 text-sm font-medium"
          >
            {stepError}
          </div>
        ) : null}

        {step === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="prop-title" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Property title
              </label>
              <Input
                id="prop-title"
                placeholder="e.g. 2 BHK Apartment"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className="text-slv-text mb-1.5 block text-xs font-semibold">
                Listing type
              </label>
              <Select
                value={listingType}
                onValueChange={(v) => setListingType(v as ListingType)}
              >
                <SelectTrigger aria-label="Listing type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sale">For Sale</SelectItem>
                  <SelectItem value="rent">For Rent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-slv-text mb-1.5 block text-xs font-semibold">
                Property type
              </label>
              <Select
                value={propertyType}
                onValueChange={(v) => {
                  const next = v as PropertyType;
                  setPropertyType(next);
                  if (next === "plot" || next === "commercial") setBhk("");
                }}
              >
                <SelectTrigger aria-label="Property type">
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

            {propertyType !== "plot" && propertyType !== "commercial" ? (
              <div>
                <label htmlFor="prop-bhk" className="text-slv-text mb-1.5 block text-xs font-semibold">
                  BHK
                </label>
                <Input
                  id="prop-bhk"
                  type="number"
                  min={1}
                  max={20}
                  value={bhk}
                  onChange={(e) => setBhk(e.target.value)}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="prop-price" className="text-slv-text mb-1.5 block text-xs font-semibold">
                {listingType === "rent" ? "Monthly rent (INR)" : "Price (INR)"}
              </label>
              <Input
                id="prop-price"
                type="number"
                min={1}
                placeholder={listingType === "rent" ? "28000" : "8500000"}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="prop-area" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Area (sq.ft)
              </label>
              <Input
                id="prop-area"
                type="number"
                min={1}
                placeholder="1200"
                value={areaSqft}
                onChange={(e) => setAreaSqft(e.target.value)}
              />
            </div>

            <div>
              <label className="text-slv-text mb-1.5 block text-xs font-semibold">
                Possession
              </label>
              <Select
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

            <div className="sm:col-span-2">
              <label
                htmlFor="prop-amenities"
                className="text-slv-text mb-1.5 block text-xs font-semibold"
              >
                Amenities (comma separated)
              </label>
              <Input
                id="prop-amenities"
                placeholder="Covered parking, Lift, Security, Clubhouse"
                value={amenitiesText}
                onChange={(e) => setAmenitiesText(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prop-desc" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Description
              </label>
              <textarea
                id="prop-desc"
                rows={3}
                placeholder="Key highlights of the property..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="border-slv-glass-border-inner text-slv-text placeholder:text-slv-text-muted/80 focus-visible:border-slv-indigo w-full rounded-[12px] border bg-white/92 p-3 text-sm focus-visible:outline-none"
              />
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prop-locality"
                className="text-slv-text mb-1.5 block text-xs font-semibold"
              >
                Locality
              </label>
              <Input
                id="prop-locality"
                placeholder="e.g. Yelahanka, Jakkur, Hebbal"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="prop-city" className="text-slv-text mb-1.5 block text-xs font-semibold">
                City
              </label>
              <Input
                id="prop-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="prop-address"
                className="text-slv-text mb-1.5 block text-xs font-semibold"
              >
                Street address (internal only — never shown on public website)
              </label>
              <Input
                id="prop-address"
                placeholder="Plot/Flat number, street, landmark"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[240px] flex-1">
                <label className="text-slv-text mb-1.5 block text-xs font-semibold">
                  Property owner (internal only)
                </label>
                <Select value={ownerId} onValueChange={setOwnerId}>
                  <SelectTrigger aria-label="Select property owner">
                    <SelectValue placeholder="Choose an owner" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Assign later</SelectItem>
                    {owners.map((owner) => (
                      <SelectItem key={owner.id} value={owner.id}>
                        {owner.full_name} {owner.phone ? `(${owner.phone})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowNewOwner((prev) => !prev)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {showNewOwner ? "Cancel new owner" : "Add new owner"}
              </Button>
            </div>

            {showNewOwner ? (
              <GlassCard variant="inner" className="grid gap-3 p-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="owner-name"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Owner full name
                  </label>
                  <Input
                    id="owner-name"
                    placeholder="Owner name"
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="owner-phone"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Phone (+91)
                  </label>
                  <Input
                    id="owner-phone"
                    placeholder="+919800000001"
                    value={newOwnerPhone}
                    onChange={(e) => setNewOwnerPhone(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="owner-email"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Email (optional)
                  </label>
                  <Input
                    id="owner-email"
                    type="email"
                    placeholder="owner@example.com"
                    value={newOwnerEmail}
                    onChange={(e) => setNewOwnerEmail(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    disabled={creatingOwner}
                    onClick={() => void handleCreateInlineOwner()}
                  >
                    {creatingOwner ? "Saving owner..." : "Save owner"}
                  </Button>
                </div>
              </GlassCard>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center justify-center rounded-[18px] border-2 border-dashed border-[#c7cef0] bg-white/65 px-6 py-8 text-center">
              <div className="bg-status-indigo-bg text-slv-indigo mb-3 flex h-11 w-11 items-center justify-center rounded-[14px]">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-slv-text text-sm font-semibold">
                Add photos for this draft listing
              </p>
              <p className="text-slv-text-muted mt-1 text-xs">
                JPEG, PNG, or WebP up to 10 MB each. Uploaded directly to secure storage when you
                save.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                aria-label="Select property photos"
                onChange={(e) => handleAddFiles(e.target.files)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose photos
              </Button>
            </div>

            {stagedPhotos.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {stagedPhotos.map((photo, idx) => (
                  <GlassCard key={photo.localId} variant="inner" className="p-2">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#dfe4f8]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.previewUrl}
                        alt={`Selected photo ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {photo.isCover ? (
                        <div className="absolute top-2 left-2">
                          <StatusBadge status="Cover" tone="indigo" />
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={photo.isCover ? "default" : "secondary"}
                        disabled={photo.isCover}
                        onClick={() =>
                          setStagedPhotos((prev) =>
                            prev.map((p) => ({ ...p, isCover: p.localId === photo.localId })),
                          )
                        }
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        {photo.isCover ? "Cover" : "Set cover"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove selected photo ${idx + 1}`}
                        onClick={() =>
                          setStagedPhotos((prev) => {
                            const filtered = prev.filter((p) => p.localId !== photo.localId);
                            if (photo.isCover && filtered[0]) {
                              filtered[0] = { ...filtered[0], isCover: true };
                            }
                            return filtered;
                          })
                        }
                        className="text-status-red-text hover:bg-status-red-bg"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </GlassCard>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <GlassCard variant="inner" className="grid gap-3 p-4 text-sm sm:grid-cols-2">
              <div>
                <span className="text-slv-text-muted text-xs">Title</span>
                <p className="font-semibold">{title}</p>
              </div>
              <div>
                <span className="text-slv-text-muted text-xs">Type & Listing</span>
                <p className="font-semibold">
                  {formatPropertyType(propertyType)} · {listingType === "rent" ? "Rent" : "Sale"}
                </p>
              </div>
              <div>
                <span className="text-slv-text-muted text-xs">Price</span>
                <p className="font-semibold">
                  {Number(price) > 0 ? formatInr(Number(price), listingType) : "—"}
                </p>
              </div>
              <div>
                <span className="text-slv-text-muted text-xs">Location</span>
                <p className="font-semibold">
                  {locality}, {city}
                </p>
              </div>
              <div>
                <span className="text-slv-text-muted text-xs">Owner</span>
                <p className="font-semibold">
                  {selectedOwner ? selectedOwner.full_name : "Assign later"}
                </p>
              </div>
              <div>
                <span className="text-slv-text-muted text-xs">Photos staged</span>
                <p className="font-semibold">{stagedPhotos.length}</p>
              </div>
            </GlassCard>
            <p className="text-slv-text-muted text-xs">
              Saving creates a <strong>Draft</strong> listing. All required legal documents must be
              verified before the listing can be published as Active.
            </p>
          </div>
        ) : null}

        {/* Wizard Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e8f7] pt-4">
          <Button
            type="button"
            variant="secondary"
            disabled={step === 0 || submitting}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </Button>

          {step < STEPS.length - 1 ? (
            <Button type="button" onClick={handleNext}>
              Next
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="button" disabled={submitting} onClick={() => void handleSubmitDraft()}>
              {submitting ? "Saving draft..." : "Save draft property"}
            </Button>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
