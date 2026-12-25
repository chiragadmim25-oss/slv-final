"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  MessageSquare,
  Phone,
  Plus,
  Sparkles,
  UserPlus,
} from "lucide-react";
import type {
  LeadSource,
  LeadStage,
  ListingType,
  PossessionStatus,
  PropertyType,
} from "@/lib/database.types";
import {
  formatInr,
  formatIstDateTime,
  formatLeadSource,
  formatLeadStage,
  formatPropertyType,
  normalizeIndianPhone,
} from "@/lib/format";
import { createLeadActivitySchema, createLeadSchema } from "@/lib/validators/crm";
import { usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface LeadRow {
  id: string;
  customer_id: string;
  source: LeadSource;
  stage: LeadStage;
  listing_type: ListingType;
  property_type: PropertyType | null;
  bhk: number | null;
  budget_min: number | null;
  budget_max: number | null;
  preferred_localities: string[];
  possession: PossessionStatus | null;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  notes: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  customer: {
    id: string;
    full_name: string;
    phone: string | null;
    email: string | null;
    type: string;
  } | null;
  assignee: {
    id: string;
    full_name: string;
    email: string | null;
  } | null;
}

interface LeadsResponse {
  data: LeadRow[];
  total: number;
  new_this_week: number;
}

interface LeadDetailResponse {
  data: {
    lead: LeadRow;
    activities: Array<{
      id: string;
      kind: string;
      body: string | null;
      from_stage: LeadStage | null;
      to_stage: LeadStage | null;
      created_at: string;
      author: { id: string; full_name: string; email: string | null } | null;
    }>;
    deal: { id: string; final_price: number | null; commission: number | null } | null;
  };
}

interface EmployeeOption {
  id: string;
  full_name: string;
  email: string | null;
  job_title: string | null;
}

interface CustomerOption {
  customer_id: string;
  full_name: string;
  phone: string | null;
}

function summarizeRequirement(lead: LeadRow): string {
  const left = lead.listing_type === "rent"
    ? "Rent"
    : lead.bhk
      ? `${lead.bhk} BHK`
      : lead.property_type
        ? formatPropertyType(lead.property_type)
        : "Requirement";
  const budgetVal = lead.budget_max ?? lead.budget_min;
  const right = budgetVal ? formatInr(budgetVal, lead.listing_type) : null;
  return [left, right].filter(Boolean).join(" · ");
}

function DraggableLeadCard({
  lead,
  canEdit,
  onOpen,
}: {
  lead: LeadRow;
  canEdit: boolean;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
    disabled: !canEdit,
  });

  const style: React.CSSProperties | undefined = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      data-testid={`lead-card-${lead.id}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      role="button"
      tabIndex={0}
      className={cn(
        "slv-glass-inner cursor-pointer p-3.5 text-left transition-all hover:bg-white",
        isDragging && "z-30 opacity-85 shadow-xl",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-slv-text text-sm font-bold leading-snug">
          {lead.customer?.full_name ?? "Customer"}
        </p>
      </div>
      <p className="text-slv-text-muted mt-1 text-xs">{summarizeRequirement(lead)}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={formatLeadSource(lead.source)} />
        {lead.assignee?.full_name ? (
          <span className="text-slv-text-muted truncate text-[11px]">
            {lead.assignee.full_name}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function DroppableColumn({
  id,
  title,
  count,
  headerExtra,
  children,
}: {
  id: LeadStage;
  title: string;
  count: number;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      data-testid={`pipeline-col-${id}`}
      className={cn(
        "flex min-h-[380px] flex-col rounded-[20px] border border-white/75 bg-white/40 p-3 transition-colors backdrop-blur-md",
        isOver && "border-slv-indigo bg-status-indigo-bg/45",
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <h2 className="text-slv-text text-sm font-bold">{title}</h2>
          <span className="text-slv-text-muted text-xs font-semibold">· {count}</span>
        </div>
        {headerExtra}
      </div>
      <div className="flex flex-1 flex-col gap-2.5">{children}</div>
    </div>
  );
}

export function LeadsView() {
  const queryClient = useQueryClient();
  const { can, canView } = usePermissions();
  const { buildHref } = useDateRange();
  const canCreate = can("leads", "create");
  const canEdit = can("leads", "edit");
  const canViewMatching = canView("matching");

  const [tab, setTab] = React.useState<"pipeline" | "list" | "unassigned">("pipeline");
  const [closedMode, setClosedMode] = React.useState<"closed_won" | "closed_lost">("closed_won");
  const [optimisticLeads, setOptimisticLeads] = React.useState<LeadRow[] | null>(null);

  const [selectedLeadId, setSelectedLeadId] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);

  // Close as Won dialog state
  const [wonTargetLead, setWonTargetLead] = React.useState<LeadRow | null>(null);
  const [finalPrice, setFinalPrice] = React.useState("");
  const [commission, setCommission] = React.useState("");
  const [wonError, setWonError] = React.useState<string | null>(null);

  // Add lead form state
  const [customerMode, setCustomerMode] = React.useState<"existing" | "new">("new");
  const [existingCustomerId, setExistingCustomerId] = React.useState("");
  const [newCustName, setNewCustName] = React.useState("");
  const [newCustPhone, setNewCustPhone] = React.useState("+91");
  const [newCustEmail, setNewCustEmail] = React.useState("");
  const [source, setSource] = React.useState<LeadSource>("website");
  const [listingType, setListingType] = React.useState<ListingType>("sale");
  const [propertyType, setPropertyType] = React.useState<PropertyType>("apartment");
  const [bhk, setBhk] = React.useState("2");
  const [budgetMin, setBudgetMin] = React.useState("");
  const [budgetMax, setBudgetMax] = React.useState("");
  const [localitiesText, setLocalitiesText] = React.useState("");
  const [possession, setPossession] = React.useState<PossessionStatus>("ready");
  const [assigneeId, setAssigneeId] = React.useState<string>("unassigned");
  const [followUpDate, setFollowUpDate] = React.useState("");
  const [leadNotes, setLeadNotes] = React.useState("");
  const [addError, setAddError] = React.useState<string | null>(null);

  // Activity form state inside detail sheet
  const [activityKind, setActivityKind] = React.useState<"note" | "call" | "whatsapp">("note");
  const [activityBody, setActivityBody] = React.useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const leadsQuery = useQuery<LeadsResponse>({
    queryKey: ["leads"],
    queryFn: async () => {
      const res = await fetch("/api/leads");
      const payload = (await res.json()) as LeadsResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load leads");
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

  const customersQuery = useQuery<{ data: CustomerOption[] }>({
    queryKey: ["customers-options"],
    enabled: addOpen,
    queryFn: async () => {
      const res = await fetch("/api/customers?page_size=100");
      if (!res.ok) return { data: [] };
      return (await res.json()) as { data: CustomerOption[] };
    },
  });

  const leadDetailQuery = useQuery<LeadDetailResponse>({
    queryKey: ["lead-detail", selectedLeadId],
    enabled: Boolean(selectedLeadId),
    queryFn: async () => {
      const res = await fetch(`/api/leads/${selectedLeadId}`);
      const payload = (await res.json()) as LeadDetailResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load lead");
      return payload;
    },
  });

  const leads = optimisticLeads ?? leadsQuery.data?.data ?? [];

  const updateLeadMutation = useMutation({
    mutationFn: async ({
      leadId,
      body,
    }: {
      leadId: string;
      body: Record<string, unknown>;
    }) => {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not update lead");
      return payload;
    },
    onSuccess: (_res, vars) => {
      setOptimisticLeads(null);
      if (typeof vars.body.stage === "string") {
        toast.success(`Moved lead to ${formatLeadStage(vars.body.stage)}`);
      } else {
        toast.success("Lead updated");
      }
      void queryClient.invalidateQueries({ queryKey: ["leads"] });
      if (selectedLeadId) {
        void queryClient.invalidateQueries({ queryKey: ["lead-detail", selectedLeadId] });
      }
    },
    onError: (err) => {
      // Roll back optimistic state on error
      setOptimisticLeads(null);
      toast.error(err instanceof Error ? err.message : "Could not update lead — rolled back");
    },
  });

  const createLeadMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not create lead");
      return payload;
    },
    onSuccess: () => {
      toast.success("Lead created");
      setAddOpen(false);
      setNewCustName("");
      setNewCustPhone("+91");
      setNewCustEmail("");
      setLocalitiesText("");
      setBudgetMin("");
      setBudgetMax("");
      setLeadNotes("");
      setAddError(null);
      void queryClient.invalidateQueries({ queryKey: ["leads"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      setAddError(err instanceof Error ? err.message : "Could not create lead");
    },
  });

  const addActivityMutation = useMutation({
    mutationFn: async ({
      leadId,
      kind,
      body,
    }: {
      leadId: string;
      kind: "note" | "call" | "whatsapp";
      body: string;
    }) => {
      if (kind === "whatsapp") {
        const res = await fetch(`/api/leads/${leadId}/whatsapp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: body }),
        });
        const payload = (await res.json()) as {
          delivered?: boolean;
          fallbackUrl?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(payload.error ?? "Could not send WhatsApp");
        if (!payload.delivered && payload.fallbackUrl && typeof window !== "undefined") {
          window.open(payload.fallbackUrl, "_blank", "noopener,noreferrer");
        }
        return payload;
      }

      const res = await fetch(`/api/leads/${leadId}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, body }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not add note");
      return payload;
    },
    onSuccess: () => {
      setActivityBody("");
      toast.success("Timeline entry added");
      if (selectedLeadId) {
        void queryClient.invalidateQueries({ queryKey: ["lead-detail", selectedLeadId] });
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to save note");
    },
  });

  const requestStageChange = (lead: LeadRow, nextStage: LeadStage) => {
    if (!canEdit || lead.stage === nextStage) return;
    if (nextStage === "closed_won") {
      setWonTargetLead(lead);
      setFinalPrice(lead.budget_max ? String(lead.budget_max) : "");
      setCommission("");
      setWonError(null);
      return;
    }

    // Optimistic update on pipeline board
    setOptimisticLeads(leads.map((l) => (l.id === lead.id ? { ...l, stage: nextStage } : l)));
    updateLeadMutation.mutate({ leadId: lead.id, body: { stage: nextStage } });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || !canEdit) return;
    const lead = leads.find((l) => l.id === active.id);
    if (!lead) return;
    const nextStage = over.id as LeadStage;
    requestStageChange(lead, nextStage);
  };

  const handleConfirmWon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wonTargetLead) return;
    setWonError(null);
    const parsedPrice = Number(finalPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setWonError("Enter a valid final deal price in INR.");
      return;
    }
    const parsedComm = commission.trim() ? Number(commission) : null;
    if (parsedComm !== null && (!Number.isFinite(parsedComm) || parsedComm < 0)) {
      setWonError("Commission must be 0 or greater.");
      return;
    }

    const targetId = wonTargetLead.id;
    setOptimisticLeads(
      leads.map((l) => (l.id === targetId ? { ...l, stage: "closed_won" } : l)),
    );
    setWonTargetLead(null);
    updateLeadMutation.mutate({
      leadId: targetId,
      body: {
        stage: "closed_won",
        final_price: parsedPrice,
        commission: parsedComm,
      },
    });
  };

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);

    const payload = {
      customer_id: customerMode === "existing" ? existingCustomerId || undefined : undefined,
      new_customer:
        customerMode === "new"
          ? {
              type: listingType === "rent" ? ("tenant" as const) : ("buyer" as const),
              full_name: newCustName,
              phone: normalizeIndianPhone(newCustPhone),
              email: newCustEmail,
            }
          : undefined,
      source,
      listing_type: listingType,
      property_type: propertyType,
      bhk: propertyType === "plot" || propertyType === "commercial" || !bhk ? null : Number(bhk),
      budget_min: budgetMin.trim() ? Number(budgetMin) : null,
      budget_max: budgetMax.trim() ? Number(budgetMax) : null,
      preferred_localities: localitiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      possession,
      assigned_to: assigneeId !== "unassigned" ? assigneeId : null,
      next_follow_up_at: followUpDate ? new Date(followUpDate).toISOString() : null,
      notes: leadNotes.trim() || undefined,
    };

    const parsed = createLeadSchema.safeParse(payload);
    if (!parsed.success) {
      setAddError(parsed.error.issues[0]?.message ?? "Please check the lead fields.");
      return;
    }
    createLeadMutation.mutate(parsed.data);
  };

  const totalLeads = leadsQuery.data?.total ?? 0;
  const newThisWeek = leadsQuery.data?.new_this_week ?? 0;
  const unassignedLeads = leads.filter((l) => !l.assigned_to);
  const employees = employeesQuery.data?.data ?? [];
  const detail = leadDetailQuery.data?.data;

  const pipelineColumns: Array<{ id: LeadStage; title: string }> = [
    { id: "new", title: "New" },
    { id: "contacted", title: "Contacted" },
    { id: "site_visit", title: "Site visit" },
    { id: "negotiation", title: "Negotiation" },
    { id: closedMode, title: "Closed" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Leads"
        description={`${totalLeads} total · ${newThisWeek} new this week`}
        actions={
          <Button
            disabled={!canCreate}
            title={
              !canCreate
                ? "Disabled: your role does not have permission to create leads."
                : undefined
            }
            onClick={() => setAddOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add lead
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          <TabsTrigger value="list">List</TabsTrigger>
          <TabsTrigger value="unassigned">Unassigned ({unassignedLeads.length})</TabsTrigger>
        </TabsList>

        {leadsQuery.isError ? (
          <div className="mt-4">
            <ErrorState
              title="Could not load leads"
              description="Please check your connection and try again."
              onRetry={() => void leadsQuery.refetch()}
            />
          </div>
        ) : leadsQuery.isLoading ? (
          <div className="mt-4 grid gap-4 md:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-80 w-full rounded-[20px]" />
            ))}
          </div>
        ) : (
          <>
            <TabsContent value="pipeline">
              <DndContext
                sensors={sensors}
                collisionDetection={pointerWithin}
                onDragEnd={handleDragEnd}
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                  {pipelineColumns.map((col) => {
                    const colLeads = leads.filter((l) => l.stage === col.id);
                    return (
                      <DroppableColumn
                        key={col.id}
                        id={col.id}
                        title={col.title}
                        count={colLeads.length}
                        headerExtra={
                          col.title === "Closed" ? (
                            <div className="inline-flex rounded-full border border-[#d9def4] bg-white/80 p-0.5 text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setClosedMode("closed_won")}
                                className={cn(
                                  "cursor-pointer rounded-full px-2 py-0.5 transition-colors",
                                  closedMode === "closed_won"
                                    ? "bg-slv-indigo text-white"
                                    : "text-slv-text-muted",
                                )}
                              >
                                Won
                              </button>
                              <button
                                type="button"
                                onClick={() => setClosedMode("closed_lost")}
                                className={cn(
                                  "cursor-pointer rounded-full px-2 py-0.5 transition-colors",
                                  closedMode === "closed_lost"
                                    ? "bg-[#b42323] text-white"
                                    : "text-slv-text-muted",
                                )}
                              >
                                Lost
                              </button>
                            </div>
                          ) : null
                        }
                      >
                        {colLeads.length === 0 ? (
                          <p className="text-slv-text-muted py-6 text-center text-xs">
                            Drop lead here
                          </p>
                        ) : (
                          colLeads.map((lead) => (
                            <DraggableLeadCard
                              key={lead.id}
                              lead={lead}
                              canEdit={canEdit}
                              onOpen={() => setSelectedLeadId(lead.id)}
                            />
                          ))
                        )}
                      </DroppableColumn>
                    );
                  })}
                </div>
              </DndContext>
            </TabsContent>

            <TabsContent value="list">
              <LeadsTable
                leads={leads}
                onSelect={(id) => setSelectedLeadId(id)}
                emptyTitle="No leads yet"
              />
            </TabsContent>

            <TabsContent value="unassigned">
              <LeadsTable
                leads={unassignedLeads}
                onSelect={(id) => setSelectedLeadId(id)}
                emptyTitle="All leads are assigned"
              />
            </TabsContent>
          </>
        )}
      </Tabs>

      {/* Lead Detail Side Sheet */}
      <Sheet
        open={Boolean(selectedLeadId)}
        onOpenChange={(open) => {
          if (!open) setSelectedLeadId(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-[460px]">
          <SheetHeader>
            <SheetTitle>{detail?.lead.customer?.full_name ?? "Lead details"}</SheetTitle>
            <SheetDescription>
              {detail?.lead ? summarizeRequirement(detail.lead) : "Loading lead details..."}
            </SheetDescription>
          </SheetHeader>

          {leadDetailQuery.isLoading ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : detail ? (
            <div className="space-y-5 py-2">
              {/* Quick contact + Matching placeholder */}
              <div className="flex flex-wrap items-center gap-2">
                {detail.lead.customer?.phone ? (
                  <>
                    <Button variant="secondary" size="sm" asChild>
                      <a href={`tel:${detail.lead.customer.phone}`}>
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        Call
                      </a>
                    </Button>
                    <Button variant="secondary" size="sm" asChild>
                      <a
                        href={`https://wa.me/${detail.lead.customer.phone.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        WhatsApp
                      </a>
                    </Button>
                  </>
                ) : null}
                {canViewMatching ? (
                  <Button type="button" size="sm" asChild>
                    <Link href={`${buildHref("/matching")}&lead_id=${detail.lead.id}`}>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Check matches
                    </Link>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled
                    title="Your role does not have permission to view Matching AI."
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Check matches
                  </Button>
                )}
              </div>

              {/* Stage, Assignee & Follow-up controls */}
              <GlassCard variant="inner" className="space-y-3 p-4">
                <div>
                  <label className="text-slv-text mb-1 block text-xs font-semibold">Stage</label>
                  <Select
                    disabled={!canEdit}
                    value={detail.lead.stage}
                    onValueChange={(v) => requestStageChange(detail.lead, v as LeadStage)}
                  >
                    <SelectTrigger aria-label="Lead stage">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="new">New</SelectItem>
                      <SelectItem value="contacted">Contacted</SelectItem>
                      <SelectItem value="site_visit">Site visit</SelectItem>
                      <SelectItem value="negotiation">Negotiation</SelectItem>
                      <SelectItem value="closed_won">Closed won</SelectItem>
                      <SelectItem value="closed_lost">Closed lost</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="text-slv-text mb-1 block text-xs font-semibold">
                    Assigned employee
                  </label>
                  <Select
                    disabled={!canEdit}
                    value={detail.lead.assigned_to ?? "unassigned"}
                    onValueChange={(v) =>
                      updateLeadMutation.mutate({
                        leadId: detail.lead.id,
                        body: { assigned_to: v === "unassigned" ? null : v },
                      })
                    }
                  >
                    <SelectTrigger aria-label="Assigned employee">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.full_name || emp.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label
                    htmlFor="detail-followup"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Next follow-up
                  </label>
                  <Input
                    id="detail-followup"
                    type="datetime-local"
                    disabled={!canEdit}
                    defaultValue={
                      detail.lead.next_follow_up_at
                        ? detail.lead.next_follow_up_at.slice(0, 16)
                        : ""
                    }
                    onBlur={(e) => {
                      const val = e.target.value;
                      const nextIso = val ? new Date(val).toISOString() : null;
                      if (nextIso !== detail.lead.next_follow_up_at) {
                        updateLeadMutation.mutate({
                          leadId: detail.lead.id,
                          body: { next_follow_up_at: nextIso },
                        });
                      }
                    }}
                  />
                </div>

                {detail.deal?.final_price ? (
                  <div className="border-status-green-border bg-status-green-bg text-status-green-text rounded-[10px] border px-3 py-2 text-xs font-semibold">
                    Closed deal: {formatInr(detail.deal.final_price)}
                  </div>
                ) : null}
              </GlassCard>

              {/* Add Note / Call / WhatsApp entry */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = createLeadActivitySchema.safeParse({
                    kind: activityKind,
                    body: activityBody,
                  });
                  if (!parsed.success) {
                    toast.error(parsed.error.issues[0]?.message ?? "Enter a note");
                    return;
                  }
                  addActivityMutation.mutate({
                    leadId: detail.lead.id,
                    kind: parsed.data.kind as "note" | "call" | "whatsapp",
                    body: parsed.data.body,
                  });
                }}
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slv-text text-xs font-bold">Add timeline entry</span>
                  <Select
                    value={activityKind}
                    onValueChange={(v) => setActivityKind(v as typeof activityKind)}
                  >
                    <SelectTrigger aria-label="Activity type" className="h-8 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="note">Note</SelectItem>
                      <SelectItem value="call">Call</SelectItem>
                      <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <Input
                    aria-label="Timeline note"
                    placeholder="Log a call, WhatsApp update, or note..."
                    disabled={!canEdit}
                    value={activityBody}
                    onChange={(e) => setActivityBody(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!canEdit || addActivityMutation.isPending}
                  >
                    Add
                  </Button>
                </div>
              </form>

              {/* Timeline */}
              <div className="space-y-2">
                <h3 className="text-slv-text text-xs font-bold uppercase tracking-wider">
                  Timeline ({detail.activities.length})
                </h3>
                {detail.activities.map((act) => (
                  <GlassCard key={act.id} variant="inner" className="p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold capitalize">
                        {act.kind.replace("_", " ")}
                      </span>
                      <span className="text-slv-text-muted">
                        {formatIstDateTime(act.created_at)}
                      </span>
                    </div>
                    {act.body ? <p className="text-slv-text mt-1">{act.body}</p> : null}
                  </GlassCard>
                ))}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Close Lead as Won Dialog (captures final_price -> updates deals table) */}
      <Dialog
        open={Boolean(wonTargetLead)}
        onOpenChange={(open) => {
          if (!open) setWonTargetLead(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close lead as won</DialogTitle>
            <DialogDescription>
              Enter the final agreed price to create the closed deal record for{" "}
              <strong>{wonTargetLead?.customer?.full_name}</strong>.
            </DialogDescription>
          </DialogHeader>

          {wonError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {wonError}
            </div>
          ) : null}

          <form onSubmit={handleConfirmWon} className="space-y-3.5">
            <div>
              <label htmlFor="won-price" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Final price (INR)
              </label>
              <Input
                id="won-price"
                type="number"
                min={1}
                placeholder="8500000"
                value={finalPrice}
                onChange={(e) => setFinalPrice(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="won-commission"
                className="text-slv-text mb-1.5 block text-xs font-semibold"
              >
                Commission (INR, optional)
              </label>
              <Input
                id="won-commission"
                type="number"
                min={0}
                placeholder="170000"
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setWonTargetLead(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateLeadMutation.isPending}>
                {updateLeadMutation.isPending ? "Closing..." : "Create deal & close won"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Lead Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add lead</DialogTitle>
            <DialogDescription>
              Create a buyer or tenant enquiry with requirement details.
            </DialogDescription>
          </DialogHeader>

          {addError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {addError}
            </div>
          ) : null}

          <form onSubmit={handleCreateLead} className="space-y-4">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={customerMode === "new" ? "default" : "secondary"}
                onClick={() => setCustomerMode("new")}
              >
                New customer
              </Button>
              <Button
                type="button"
                size="sm"
                variant={customerMode === "existing" ? "default" : "secondary"}
                onClick={() => setCustomerMode("existing")}
              >
                Existing customer
              </Button>
            </div>

            {customerMode === "new" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="lead-cust-name"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Customer name
                  </label>
                  <Input
                    id="lead-cust-name"
                    placeholder="Client full name"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-cust-phone"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Phone (+91)
                  </label>
                  <Input
                    id="lead-cust-phone"
                    placeholder="+919800000001"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="lead-cust-email"
                    className="text-slv-text mb-1 block text-xs font-semibold"
                  >
                    Email (optional)
                  </label>
                  <Input
                    id="lead-cust-email"
                    type="email"
                    placeholder="client@example.com"
                    value={newCustEmail}
                    onChange={(e) => setNewCustEmail(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
                  Select customer
                </label>
                <Select value={existingCustomerId} onValueChange={setExistingCustomerId}>
                  <SelectTrigger aria-label="Select existing customer">
                    <SelectValue placeholder="Choose customer" />
                  </SelectTrigger>
                  <SelectContent>
                    {(customersQuery.data?.data ?? []).map((c) => (
                      <SelectItem key={c.customer_id} value={c.customer_id}>
                        {c.full_name} {c.phone ? `(${c.phone})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Source</label>
                <Select value={source} onValueChange={(v) => setSource(v as LeadSource)}>
                  <SelectTrigger aria-label="Lead source">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="website">Website</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="referral">Referral</SelectItem>
                    <SelectItem value="walk_in">Walk-in</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
                  Looking to
                </label>
                <Select value={listingType} onValueChange={(v) => setListingType(v as ListingType)}>
                  <SelectTrigger aria-label="Listing type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sale">Buy</SelectItem>
                    <SelectItem value="rent">Rent</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
                  Property type
                </label>
                <Select
                  value={propertyType}
                  onValueChange={(v) => setPropertyType(v as PropertyType)}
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
                  <label htmlFor="lead-bhk" className="text-slv-text mb-1 block text-xs font-semibold">
                    BHK
                  </label>
                  <Input
                    id="lead-bhk"
                    type="number"
                    min={1}
                    max={20}
                    value={bhk}
                    onChange={(e) => setBhk(e.target.value)}
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="lead-bmin" className="text-slv-text mb-1 block text-xs font-semibold">
                  Budget min (INR)
                </label>
                <Input
                  id="lead-bmin"
                  type="number"
                  placeholder="6000000"
                  value={budgetMin}
                  onChange={(e) => setBudgetMin(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="lead-bmax" className="text-slv-text mb-1 block text-xs font-semibold">
                  Budget max (INR)
                </label>
                <Input
                  id="lead-bmax"
                  type="number"
                  placeholder="8500000"
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="lead-localities"
                  className="text-slv-text mb-1 block text-xs font-semibold"
                >
                  Preferred localities (comma separated)
                </label>
                <Input
                  id="lead-localities"
                  placeholder="Yelahanka, Hebbal"
                  value={localitiesText}
                  onChange={(e) => setLocalitiesText(e.target.value)}
                />
              </div>

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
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

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">
                  Assign to
                </label>
                <Select value={assigneeId} onValueChange={setAssigneeId}>
                  <SelectTrigger aria-label="Assign to employee">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.full_name || emp.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label
                  htmlFor="lead-followup"
                  className="text-slv-text mb-1 block text-xs font-semibold"
                >
                  Follow-up date
                </label>
                <Input
                  id="lead-followup"
                  type="datetime-local"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="lead-notes" className="text-slv-text mb-1 block text-xs font-semibold">
                  Notes
                </label>
                <Input
                  id="lead-notes"
                  placeholder="Initial enquiry notes"
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createLeadMutation.isPending}>
                {createLeadMutation.isPending ? "Saving..." : "Save lead"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LeadsTable({
  leads,
  onSelect,
  emptyTitle,
}: {
  leads: LeadRow[];
  onSelect: (id: string) => void;
  emptyTitle: string;
}) {
  if (leads.length === 0) {
    return (
      <EmptyState
        icon={<UserPlus className="h-6 w-6" aria-hidden="true" />}
        title={emptyTitle}
        description="Leads matching this view will appear here."
      />
    );
  }

  return (
    <GlassCard className="p-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="text-slv-text-muted border-b border-[#d9def4] text-xs">
              <th className="px-3 py-3 font-semibold">Customer</th>
              <th className="px-3 py-3 font-semibold">Requirement</th>
              <th className="px-3 py-3 font-semibold">Source</th>
              <th className="px-3 py-3 font-semibold">Stage</th>
              <th className="px-3 py-3 font-semibold">Assignee</th>
              <th className="px-3 py-3 font-semibold">Follow-up</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr
                key={lead.id}
                onClick={() => onSelect(lead.id)}
                className="cursor-pointer border-b border-[#e5e8f7] transition-colors last:border-b-0 hover:bg-white/55"
              >
                <td className="px-3 py-3.5 font-semibold">
                  {lead.customer?.full_name ?? "Customer"}
                </td>
                <td className="text-slv-text-muted px-3 py-3.5">
                  {summarizeRequirement(lead)}
                </td>
                <td className="px-3 py-3.5">
                  <StatusBadge status={formatLeadSource(lead.source)} />
                </td>
                <td className="px-3 py-3.5">
                  <StatusBadge status={formatLeadStage(lead.stage)} />
                </td>
                <td className="text-slv-text-muted px-3 py-3.5">
                  {lead.assignee?.full_name ?? "Unassigned"}
                </td>
                <td className="text-slv-text-muted px-3 py-3.5 text-xs">
                  {formatIstDateTime(lead.next_follow_up_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}
