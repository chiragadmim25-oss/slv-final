"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, HelpCircle, Sparkles } from "lucide-react";
import type {
  LeadStage,
  ListingType,
  MatchStatus,
  PossessionStatus,
  PropertyType,
} from "@/lib/database.types";
import {
  formatInr,
  formatLeadStage,
  formatMatchReason,
  formatPropertyType,
} from "@/lib/format";
import {
  scheduleVisitSchema,
  updateLeadRequirementSchema,
} from "@/lib/validators/appointments-matching";
import { usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

interface MatchingLead {
  id: string;
  stage: LeadStage;
  listing_type: ListingType;
  property_type: PropertyType | null;
  bhk: number | null;
  budget_min: number | null;
  budget_max: number | null;
  preferred_localities: string[];
  possession: PossessionStatus | null;
  assigned_to: string | null;
  customer: {
    id: string;
    full_name: string;
    type: string;
    phone: string | null;
  } | null;
}

interface MatchRow {
  id: string;
  lead_id: string;
  property_id: string;
  score: number;
  reasons: string[];
  status: MatchStatus;
  computed_at: string;
  property: {
    id: string;
    title: string;
    listing_type: ListingType;
    property_type: PropertyType;
    bhk: number | null;
    price: number;
    locality: string;
    possession: PossessionStatus | null;
    status: string;
  } | null;
}

interface MatchingResponse {
  data: {
    leads: MatchingLead[];
    selected_lead: MatchingLead | null;
    matches: MatchRow[];
  };
}

interface EmployeeOption {
  id: string;
  full_name: string;
  email: string | null;
}

function getDefaultTomorrowSlot(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(11, 0, 0, 0);
  return new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function formatBudgetRange(lead: MatchingLead): string {
  if (lead.budget_min && lead.budget_max) {
    return `${formatInr(lead.budget_min, lead.listing_type)} – ${formatInr(lead.budget_max, lead.listing_type)}`;
  }
  if (lead.budget_max) return `Up to ${formatInr(lead.budget_max, lead.listing_type)}`;
  if (lead.budget_min) return `From ${formatInr(lead.budget_min, lead.listing_type)}`;
  return "Any budget";
}

function formatPossessionLabel(p: PossessionStatus | null): string {
  if (p === "ready") return "Ready to move";
  if (p === "under_construction") return "Under construction";
  return "Any";
}

export function MatchingView({ initialLeadId }: { initialLeadId?: string }) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEditMatching = can("matching", "edit") || can("matching", "create");
  const canBookVisit = can("appointments", "create");

  const [selectedLeadId, setSelectedLeadId] = React.useState<string | undefined>(initialLeadId);

  // Edit requirement modal state
  const [editReqOpen, setEditReqOpen] = React.useState(false);
  const [reqPropType, setReqPropType] = React.useState<PropertyType>("apartment");
  const [reqBhk, setReqBhk] = React.useState("3");
  const [reqBudgetMin, setReqBudgetMin] = React.useState("");
  const [reqBudgetMax, setReqBudgetMax] = React.useState("");
  const [reqAreas, setReqAreas] = React.useState("");
  const [reqPossession, setReqPossession] = React.useState<PossessionStatus>("ready");
  const [reqError, setReqError] = React.useState<string | null>(null);

  // Schedule visit modal state
  const [visitMatch, setVisitMatch] = React.useState<MatchRow | null>(null);
  const [visitDateTime, setVisitDateTime] = React.useState("");
  const [visitAssignee, setVisitAssignee] = React.useState("");
  const [visitDuration, setVisitDuration] = React.useState("45");
  const [visitNotes, setVisitNotes] = React.useState("");
  const [visitError, setVisitError] = React.useState<string | null>(null);

  const matchingQuery = useQuery<MatchingResponse>({
    queryKey: ["matching", selectedLeadId ?? "default"],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedLeadId) params.set("lead_id", selectedLeadId);
      const res = await fetch(`/api/matching?${params.toString()}`);
      const payload = (await res.json()) as MatchingResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load matches");
      return payload;
    },
  });

  const employeesQuery = useQuery<{ data: EmployeeOption[] }>({
    queryKey: ["employees-options"],
    queryFn: async () => {
      const res = await fetch("/api/employees");
      if (!res.ok) return { data: [] };
      return (await res.json()) as { data: EmployeeOption[] };
    },
  });

  const refreshMutation = useMutation({
    mutationFn: async (leadId: string) => {
      const res = await fetch("/api/matching/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead_id: leadId }),
      });
      const payload = (await res.json()) as {
        data?: { refreshed: number };
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error ?? "Could not run matching");
      return payload;
    },
    onSuccess: (payload) => {
      toast.success(`Matching complete (${payload.data?.refreshed ?? 0} properties scored)`);
      void queryClient.invalidateQueries({ queryKey: ["matching"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Matching failed");
    },
  });

  const editReqMutation = useMutation({
    mutationFn: async ({ leadId, body }: { leadId: string; body: unknown }) => {
      const res = await fetch(`/api/leads/${leadId}/requirement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not update requirement");
      return payload;
    },
    onSuccess: (_res, vars) => {
      setEditReqOpen(false);
      toast.success("Requirement updated");
      refreshMutation.mutate(vars.leadId);
    },
    onError: (err) => {
      setReqError(err instanceof Error ? err.message : "Update failed");
    },
  });

  const scheduleVisitMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/matching/schedule-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not schedule visit");
      return payload;
    },
    onSuccess: () => {
      toast.success("Visit scheduled & lead moved to Site visit");
      setVisitMatch(null);
      setVisitNotes("");
      setVisitError(null);
      void queryClient.invalidateQueries({ queryKey: ["matching"] });
      void queryClient.invalidateQueries({ queryKey: ["leads"] });
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Scheduling failed";
      setVisitError(msg);
      toast.error(msg);
    },
  });

  const allLeads = matchingQuery.data?.data.leads ?? [];
  const lead = matchingQuery.data?.data.selected_lead ?? null;
  const matches = matchingQuery.data?.data.matches ?? [];
  const employees = employeesQuery.data?.data ?? [];

  const openEditRequirement = () => {
    if (!lead) return;
    setReqError(null);
    setReqPropType(lead.property_type ?? "apartment");
    setReqBhk(lead.bhk ? String(lead.bhk) : "");
    setReqBudgetMin(lead.budget_min ? String(lead.budget_min) : "");
    setReqBudgetMax(lead.budget_max ? String(lead.budget_max) : "");
    setReqAreas((lead.preferred_localities ?? []).join(", "));
    setReqPossession(lead.possession ?? "ready");
    setEditReqOpen(true);
  };

  const openScheduleVisit = (match: MatchRow) => {
    setVisitError(null);
    setVisitMatch(match);
    setVisitAssignee(lead?.assigned_to ?? employees[0]?.id ?? "");
    setVisitDateTime(getDefaultTomorrowSlot());
    setVisitDuration("45");
    setVisitNotes("");
  };

  const handleSaveRequirement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setReqError(null);
    const parsed = updateLeadRequirementSchema.safeParse({
      property_type: reqPropType,
      bhk: reqPropType === "plot" || reqPropType === "commercial" || !reqBhk ? null : Number(reqBhk),
      budget_min: reqBudgetMin.trim() ? Number(reqBudgetMin) : null,
      budget_max: reqBudgetMax.trim() ? Number(reqBudgetMax) : null,
      preferred_localities: reqAreas
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      possession: reqPossession,
    });
    if (!parsed.success) {
      setReqError(parsed.error.issues[0]?.message ?? "Invalid requirement fields.");
      return;
    }
    editReqMutation.mutate({ leadId: lead.id, body: parsed.data });
  };

  const handleScheduleVisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitMatch) return;
    setVisitError(null);
    const parsed = scheduleVisitSchema.safeParse({
      match_id: visitMatch.id,
      scheduled_at: visitDateTime ? new Date(visitDateTime).toISOString() : "",
      assigned_to: visitAssignee || null,
      duration_minutes: Number(visitDuration),
      notes: visitNotes.trim() || undefined,
    });
    if (!parsed.success) {
      setVisitError(parsed.error.issues[0]?.message ?? "Check the visit date and time.");
      return;
    }
    scheduleVisitMutation.mutate(parsed.data);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Matching AI"
        description="Best-fit properties for each customer"
        badge={
          <div className="flex items-center gap-2">
            <StatusBadge status="Rule-based matching" tone="indigo" />
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="text-slv-indigo-ink inline-flex cursor-pointer items-center gap-1 text-xs font-semibold hover:underline"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  How is this scored?
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 text-xs leading-relaxed">
                <p className="text-slv-text font-bold">Rule-based scoring (0–100)</p>
                <ul className="text-slv-text-muted mt-2 list-disc space-y-1 pl-4">
                  <li>
                    <strong>Budget (35 pts):</strong> within range (+35), up to 10% over (+18).
                  </li>
                  <li>
                    <strong>Area (25 pts):</strong> matches preferred Bangalore locality.
                  </li>
                  <li>
                    <strong>Property type (15 pts):</strong> matches Apartment / Villa / Plot /
                    Commercial.
                  </li>
                  <li>
                    <strong>BHK (15 pts):</strong> matches requested bedroom count.
                  </li>
                  <li>
                    <strong>Possession (10 pts):</strong> matches Ready to move / Under
                    construction.
                  </li>
                </ul>
                <p className="text-slv-text-muted mt-2">
                  Only live <strong>Active</strong> listings of the same sale/rent type scoring 40+
                  are included.
                </p>
              </PopoverContent>
            </Popover>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {allLeads.length > 0 ? (
              <Select
                value={lead?.id ?? ""}
                onValueChange={(v) => setSelectedLeadId(v)}
              >
                <SelectTrigger aria-label="Select lead" className="w-[210px] bg-white/95">
                  <SelectValue placeholder="Choose a lead" />
                </SelectTrigger>
                <SelectContent>
                  {allLeads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.customer?.full_name ?? "Lead"} · {formatLeadStage(l.stage)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}

            <Button
              disabled={!lead || !canEditMatching || refreshMutation.isPending}
              title={
                !canEditMatching
                  ? "Disabled: your role does not have permission to run matching."
                  : !lead
                    ? "Select an open lead to run rule-based matching."
                    : undefined
              }
              onClick={() => {
                if (lead) refreshMutation.mutate(lead.id);
              }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {refreshMutation.isPending ? "Running..." : "Run matching"}
            </Button>
          </div>
        }
      />

      {matchingQuery.isError ? (
        <ErrorState
          title="Could not load matching"
          description="Please check your connection and try again."
          onRetry={() => void matchingQuery.refetch()}
        />
      ) : matchingQuery.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-72 w-full rounded-[22px]" />
          <Skeleton className="h-72 w-full rounded-[22px]" />
        </div>
      ) : !lead ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
          title="No open leads to match"
          description="Create an open buyer or tenant lead first, then run rule-based matching against active properties."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Left: Requirement Panel */}
          <GlassCard className="flex flex-col justify-between p-5">
            <div>
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Requirement</h2>
              <div className="mt-1 flex items-center gap-2">
                <p className="text-slv-text-muted text-xs capitalize">
                  {lead.customer?.full_name} · {lead.customer?.type ?? "buyer"}
                </p>
                <StatusBadge status={formatLeadStage(lead.stage)} />
              </div>

              <dl className="mt-5 divide-y divide-[#e5e8f7] text-sm">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-slv-text-muted">Budget</dt>
                  <dd className="text-slv-text text-right font-semibold">
                    {formatBudgetRange(lead)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-slv-text-muted">Type</dt>
                  <dd className="text-slv-text text-right font-semibold">
                    {lead.bhk ? `${lead.bhk} BHK ` : ""}
                    {lead.property_type ? formatPropertyType(lead.property_type) : "Any"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-slv-text-muted">Areas</dt>
                  <dd className="text-slv-text text-right font-semibold">
                    {lead.preferred_localities.length > 0
                      ? lead.preferred_localities.join(", ")
                      : "Any"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-slv-text-muted">Possession</dt>
                  <dd className="text-slv-text text-right font-semibold">
                    {formatPossessionLabel(lead.possession)}
                  </dd>
                </div>
              </dl>
            </div>

            <Button
              type="button"
              className="mt-5 w-full sm:w-auto"
              disabled={!canEditMatching}
              onClick={openEditRequirement}
            >
              Edit requirement
            </Button>
          </GlassCard>

          {/* Right: Top Matches List */}
          <GlassCard className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-slv-text text-lg font-bold tracking-tight">Top matches</h2>
              <span className="text-slv-indigo-ink text-xs font-semibold">
                {matches.length} found
              </span>
            </div>

            {matches.length === 0 ? (
              <EmptyState
                title="No matches computed yet"
                description='Click "Run matching" to score active properties against this requirement.'
                action={
                  <Button
                    disabled={!canEditMatching || refreshMutation.isPending}
                    title={
                      !canEditMatching
                        ? "Disabled: your role does not have permission to run matching."
                        : undefined
                    }
                    onClick={() => refreshMutation.mutate(lead.id)}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Run matching
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {matches.map((match) => (
                  <GlassCard
                    key={match.id}
                    variant="inner"
                    data-testid={`match-row-${match.id}`}
                    className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-slv-text font-bold">
                        {match.property?.title ?? "Property"}
                        {match.property?.locality ? `, ${match.property.locality}` : ""}
                      </p>
                      <p className="text-slv-text-muted mt-0.5 text-xs">
                        {match.property
                          ? `${formatInr(match.property.price, match.property.listing_type)} · ${formatPossessionLabel(match.property.possession)}`
                          : "—"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(Array.isArray(match.reasons) ? match.reasons : []).map((reason) => (
                          <StatusBadge key={reason} status={formatMatchReason(reason)} />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:w-44">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{match.score}% match</span>
                      </div>
                      <ProgressBar value={match.score} max={100} label={`${match.score}% match`} />
                    </div>

                    <div className="shrink-0">
                      {match.status === "visit_booked" ? (
                        <StatusBadge status="Visit booked" tone="green" />
                      ) : (
                        <Button
                          type="button"
                          disabled={!canBookVisit}
                          title={
                            !canBookVisit
                              ? "Disabled: your role does not have permission to book visits."
                              : undefined
                          }
                          onClick={() => openScheduleVisit(match)}
                        >
                          <Calendar className="h-4 w-4" aria-hidden="true" />
                          Schedule visit
                        </Button>
                      )}
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {/* Edit Requirement Dialog */}
      <Dialog open={editReqOpen} onOpenChange={setEditReqOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit requirement</DialogTitle>
            <DialogDescription>
              Update the buyer/tenant criteria and automatically re-score matches.
            </DialogDescription>
          </DialogHeader>

          {reqError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {reqError}
            </div>
          ) : null}

          <form onSubmit={handleSaveRequirement} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
                  Property type
                </label>
                <Select
                  value={reqPropType}
                  onValueChange={(v) => setReqPropType(v as PropertyType)}
                >
                  <SelectTrigger aria-label="Requirement property type">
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

              {reqPropType !== "plot" && reqPropType !== "commercial" ? (
                <div>
                  <label htmlFor="req-bhk" className="text-slv-text mb-1 block text-xs font-semibold">
                    BHK
                  </label>
                  <Input
                    id="req-bhk"
                    type="number"
                    min={1}
                    max={20}
                    value={reqBhk}
                    onChange={(e) => setReqBhk(e.target.value)}
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="req-bmin" className="text-slv-text mb-1 block text-xs font-semibold">
                  Budget min (INR)
                </label>
                <Input
                  id="req-bmin"
                  type="number"
                  value={reqBudgetMin}
                  onChange={(e) => setReqBudgetMin(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="req-bmax" className="text-slv-text mb-1 block text-xs font-semibold">
                  Budget max (INR)
                </label>
                <Input
                  id="req-bmax"
                  type="number"
                  value={reqBudgetMax}
                  onChange={(e) => setReqBudgetMax(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="req-areas" className="text-slv-text mb-1 block text-xs font-semibold">
                Preferred areas (comma separated)
              </label>
              <Input
                id="req-areas"
                value={reqAreas}
                onChange={(e) => setReqAreas(e.target.value)}
              />
            </div>

            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">Possession</label>
              <Select
                value={reqPossession}
                onValueChange={(v) => setReqPossession(v as PossessionStatus)}
              >
                <SelectTrigger aria-label="Requirement possession">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ready">Ready to move</SelectItem>
                  <SelectItem value="under_construction">Under construction</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditReqOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={editReqMutation.isPending}>
                {editReqMutation.isPending ? "Saving..." : "Save & re-run"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Schedule Visit Dialog */}
      <Dialog
        open={Boolean(visitMatch)}
        onOpenChange={(open) => {
          if (!open) setVisitMatch(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule visit</DialogTitle>
            <DialogDescription>
              Books the appointment for{" "}
              <strong>{visitMatch?.property?.title ?? "this property"}</strong>, marks the match
              as booked, and moves the lead to Site visit atomically.
            </DialogDescription>
          </DialogHeader>

          {visitError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-semibold"
            >
              {visitError}
            </div>
          ) : null}

          <form onSubmit={handleScheduleVisit} className="space-y-3.5">
            <div>
              <label
                htmlFor="visit-datetime"
                className="text-slv-text mb-1 block text-xs font-semibold"
              >
                Date & time
              </label>
              <Input
                id="visit-datetime"
                type="datetime-local"
                value={visitDateTime}
                onChange={(e) => setVisitDateTime(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Assignee</label>
                <Select value={visitAssignee} onValueChange={setVisitAssignee}>
                  <SelectTrigger aria-label="Visit assignee">
                    <SelectValue placeholder="Choose employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.full_name || emp.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Duration</label>
                <Select value={visitDuration} onValueChange={setVisitDuration}>
                  <SelectTrigger aria-label="Visit duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">30 minutes</SelectItem>
                    <SelectItem value="45">45 minutes</SelectItem>
                    <SelectItem value="60">60 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label htmlFor="visit-notes" className="text-slv-text mb-1 block text-xs font-semibold">
                Notes (optional)
              </label>
              <Input
                id="visit-notes"
                placeholder="Meeting point or remarks"
                value={visitNotes}
                onChange={(e) => setVisitNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setVisitMatch(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={scheduleVisitMutation.isPending}>
                {scheduleVisitMutation.isPending ? "Scheduling..." : "Confirm & schedule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
