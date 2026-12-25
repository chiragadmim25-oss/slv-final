"use client";

import * as React from "react";
import { Building2, ImageUp } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePermissions } from "@/components/auth/auth-context";
import { GlassCard } from "@/components/ui/glass-card";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface SettingsPayload {
  settings: {
    "public.company_name": string;
    "public.city": string;
    "public.contact_email": string;
    "public.phone": string;
    "public.logo_path": string | null;
    "notify.new_lead": boolean;
    "notify.appointment_reminder": boolean;
    "notify.daily_summary": boolean;
    "security.require_2fa_admins": boolean;
    "security.session_timeout_minutes": number;
    "leads.auto_assign_round_robin": boolean;
  };
  logoUrl: string | null;
  integrations: {
    whatsappConnected: boolean;
    emailConnected: boolean;
  };
}

type SettingsFormState = SettingsPayload["settings"];

const SECTIONS = [
  { id: "company", label: "Company profile" },
  { id: "branding", label: "Branding" },
  { id: "notifications", label: "Notifications" },
  { id: "security", label: "Security" },
  { id: "integrations", label: "Integrations" },
] as const;

export function SettingsView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEdit = can("settings", "edit");

  const [activeSection, setActiveSection] =
    React.useState<(typeof SECTIONS)[number]["id"]>("company");
  const [draft, setDraft] = React.useState<SettingsFormState | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = React.useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);

  const settingsQuery = useQuery<SettingsPayload>({
    queryKey: ["app-settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      const json = (await res.json()) as SettingsPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to load settings");
      return json;
    },
  });

  const currentValues = draft ?? settingsQuery.data?.settings ?? null;
  const isDirty = Boolean(draft);

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<SettingsFormState>) => {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not save settings");
      return json;
    },
    onSuccess: () => {
      toast.success("Settings saved");
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["activity-log"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Save failed");
    },
  });

  const updateField = <K extends keyof SettingsFormState>(key: K, value: SettingsFormState[K]) => {
    setDraft((prev) => {
      const base = prev ?? settingsQuery.data?.settings;
      if (!base) return prev;
      return { ...base, [key]: value };
    });
  };

  const handleLogoUpload = async (file: File) => {
    if (!canEdit) return;
    setUploadingLogo(true);
    try {
      const res = await fetch("/api/settings/logo-upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const json = (await res.json()) as {
        signedUrl?: string;
        storagePath?: string;
        publicUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.signedUrl || !json.storagePath) {
        throw new Error(json.error ?? "Could not prepare logo upload");
      }

      const uploadRes = await fetch(json.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploadRes.ok) throw new Error("Logo upload failed");

      updateField("public.logo_path", json.storagePath);
      setLogoPreviewUrl(json.publicUrl ?? null);
      toast.success("Logo uploaded. Click Save changes to apply.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingLogo(false);
    }
  };

  const scrollToSection = (id: (typeof SECTIONS)[number]["id"]) => {
    setActiveSection(id);
    const el = document.getElementById(`settings-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        description="Company, notifications and security"
        actions={
          <Button
            type="button"
            disabled={!canEdit || !isDirty || saveMutation.isPending}
            title={!canEdit ? "Your role cannot edit settings." : undefined}
            onClick={() => {
              if (draft) saveMutation.mutate(draft);
            }}
          >
            {saveMutation.isPending ? "Saving..." : "Save changes"}
          </Button>
        }
      />

      {settingsQuery.isError ? (
        <ErrorState
          title="Could not load settings"
          description={
            settingsQuery.error instanceof Error
              ? settingsQuery.error.message
              : "Please try again."
          }
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : settingsQuery.isLoading || !currentValues ? (
        <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
          <Skeleton className="h-64 rounded-[22px]" />
          <Skeleton className="h-96 rounded-[22px]" />
        </div>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[240px_1fr]">
          {/* Left section nav (Billing intentionally hidden) */}
          <GlassCard className="h-fit min-w-0 p-3">
            <nav aria-label="Settings sections" className="space-y-1">
              {SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSection(s.id)}
                  className={cn(
                    "w-full cursor-pointer rounded-[12px] px-3.5 py-2.5 text-left text-sm font-semibold transition-all",
                    activeSection === s.id
                      ? "slv-indigo-pill text-white"
                      : "text-slv-text hover:bg-white/65",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </nav>
          </GlassCard>

          <div className="min-w-0 space-y-5">
            {/* Company profile */}
            <GlassCard id="settings-company" className="min-w-0 space-y-4 p-5">
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Company profile</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="company-name"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Company name
                  </label>
                  <Input
                    id="company-name"
                    disabled={!canEdit}
                    value={currentValues["public.company_name"]}
                    onChange={(e) => updateField("public.company_name", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="company-city"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    City
                  </label>
                  <Input
                    id="company-city"
                    disabled={!canEdit}
                    value={currentValues["public.city"]}
                    onChange={(e) => updateField("public.city", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-email"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Contact email
                  </label>
                  <Input
                    id="contact-email"
                    type="email"
                    disabled={!canEdit}
                    placeholder="hello@slvproperties.in"
                    value={currentValues["public.contact_email"]}
                    onChange={(e) => updateField("public.contact_email", e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="contact-phone"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Phone
                  </label>
                  <Input
                    id="contact-phone"
                    disabled={!canEdit}
                    placeholder="+919876543210"
                    value={currentValues["public.phone"]}
                    onChange={(e) => updateField("public.phone", e.target.value)}
                  />
                </div>
              </div>
            </GlassCard>

            {/* Notifications */}
            <GlassCard id="settings-notifications" className="min-w-0 space-y-4 p-5">
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Notifications</h2>
              <div className="divide-y divide-[#eef0fb]">
                <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                  <div>
                    <p className="text-slv-text text-sm font-medium">New lead alerts</p>
                    <p className="text-slv-text-muted text-xs">
                      Create in-app alerts when a lead is submitted or assigned.
                    </p>
                  </div>
                  <Switch
                    aria-label="New lead alerts"
                    disabled={!canEdit}
                    checked={currentValues["notify.new_lead"]}
                    onCheckedChange={(v) => updateField("notify.new_lead", v)}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-slv-text text-sm font-medium">Appointment reminders</p>
                    <p className="text-slv-text-muted text-xs">
                      Notify the assigned employee about 1 hour before a site visit.
                    </p>
                  </div>
                  <Switch
                    aria-label="Appointment reminders"
                    disabled={!canEdit}
                    checked={currentValues["notify.appointment_reminder"]}
                    onCheckedChange={(v) => updateField("notify.appointment_reminder", v)}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                  <div>
                    <p className="text-slv-text text-sm font-medium">Daily summary email</p>
                    <p className="text-slv-text-muted text-xs">
                      Send a morning digest of new leads and scheduled visits.
                    </p>
                  </div>
                  <Switch
                    aria-label="Daily summary email"
                    disabled={!canEdit}
                    checked={currentValues["notify.daily_summary"]}
                    onCheckedChange={(v) => updateField("notify.daily_summary", v)}
                  />
                </div>
              </div>
            </GlassCard>

            {/* Security */}
            <GlassCard id="settings-security" className="min-w-0 space-y-4 p-5">
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Security</h2>
              <div className="divide-y divide-[#eef0fb]">
                <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                  <div>
                    <p className="text-slv-text text-sm font-medium">
                      Require two-factor for admins
                    </p>
                    <p className="text-slv-text-muted text-xs">
                      Super admin and Admin accounts must verify a TOTP code before access.
                    </p>
                  </div>
                  <Switch
                    aria-label="Require two-factor for admins"
                    disabled={!canEdit}
                    checked={currentValues["security.require_2fa_admins"]}
                    onCheckedChange={(v) => updateField("security.require_2fa_admins", v)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-slv-text text-sm font-medium">
                      Auto sign-out after inactivity (minutes)
                    </p>
                    <p className="text-slv-text-muted text-xs">
                      Applies across active dashboard sessions (5 to 240 minutes).
                    </p>
                  </div>
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    disabled={!canEdit}
                    aria-label="Auto sign-out minutes"
                    className="w-28"
                    value={currentValues["security.session_timeout_minutes"]}
                    onChange={(e) =>
                      updateField(
                        "security.session_timeout_minutes",
                        Number.parseInt(e.target.value, 10) || 30,
                      )
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                  <div>
                    <p className="text-slv-text text-sm font-medium">
                      Round-robin lead auto-assignment
                    </p>
                    <p className="text-slv-text-muted text-xs">
                      Automatically assign new unassigned leads to active sales staff in rotation.
                    </p>
                  </div>
                  <Switch
                    aria-label="Round-robin lead auto-assignment"
                    disabled={!canEdit}
                    checked={currentValues["leads.auto_assign_round_robin"]}
                    onCheckedChange={(v) => updateField("leads.auto_assign_round_robin", v)}
                  />
                </div>
              </div>
            </GlassCard>

            {/* Branding */}
            <GlassCard id="settings-branding" className="min-w-0 space-y-4 p-5">
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Branding</h2>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[16px] border border-[#e5e8f7] bg-white">
                  {logoPreviewUrl ?? settingsQuery.data?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={(logoPreviewUrl ?? settingsQuery.data?.logoUrl)!}
                      alt="Company logo"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Building2 className="text-slv-text-muted h-7 w-7" aria-hidden="true" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="inline-flex">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!canEdit || uploadingLogo}
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleLogoUpload(file);
                      }}
                    />
                    <span
                      className={cn(
                        "border-slv-glass-border-inner text-slv-text inline-flex h-9 items-center gap-2 rounded-[12px] border bg-white px-3 text-xs font-semibold shadow-xs",
                        !canEdit || uploadingLogo
                          ? "cursor-not-allowed opacity-60"
                          : "cursor-pointer hover:bg-[#eef0fb]",
                      )}
                    >
                      <ImageUp className="h-4 w-4" aria-hidden="true" />
                      {uploadingLogo ? "Uploading..." : "Upload logo"}
                    </span>
                  </label>
                  <p className="text-slv-text-muted text-xs">PNG, JPEG, or WebP up to 2 MB.</p>
                </div>
              </div>
            </GlassCard>

            {/* Integrations (placeholders only; secrets stay in server env vars) */}
            <GlassCard id="settings-integrations" className="min-w-0 space-y-4 p-5">
              <div>
                <h2 className="text-slv-text text-lg font-bold tracking-tight">Integrations</h2>
                <p className="text-slv-text-muted text-xs">
                  API credentials are managed in server environment variables and are never stored
                  in browser settings.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-[14px] border border-[#e5e8f7] bg-white/80 p-3.5">
                  <div>
                    <p className="text-slv-text text-sm font-semibold">WhatsApp Business</p>
                    <p className="text-slv-text-muted text-xs">WHATSAPP_API_TOKEN</p>
                  </div>
                  <StatusBadge
                    status={
                      settingsQuery.data?.integrations.whatsappConnected
                        ? "Connected"
                        : "Not connected"
                    }
                    tone={
                      settingsQuery.data?.integrations.whatsappConnected ? "green" : "amber"
                    }
                  />
                </div>

                <div className="flex items-center justify-between rounded-[14px] border border-[#e5e8f7] bg-white/80 p-3.5">
                  <div>
                    <p className="text-slv-text text-sm font-semibold">Transactional Email</p>
                    <p className="text-slv-text-muted text-xs">RESEND_API_KEY / SMTP_HOST</p>
                  </div>
                  <StatusBadge
                    status={
                      settingsQuery.data?.integrations.emailConnected
                        ? "Connected"
                        : "Not connected"
                    }
                    tone={settingsQuery.data?.integrations.emailConnected ? "green" : "amber"}
                  />
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
