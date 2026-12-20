"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Search, User } from "lucide-react";
import type { CustomerType, LeadStage, ListingType, PropertyType } from "@/lib/database.types";
import {
  formatInr,
  formatIstDateTime,
  formatLeadStage,
  formatPropertyType,
  normalizeIndianPhone,
} from "@/lib/format";
import { createCustomerSchema } from "@/lib/validators/crm";
import { usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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

interface CustomerOverviewRow {
  customer_id: string;
  full_name: string;
  type: CustomerType;
  phone: string | null;
  email: string | null;
  assigned_to: string | null;
  agent_name: string;
  created_at: string;
  open_lead_count: number;
  latest_lead_id: string | null;
  latest_lead_stage: LeadStage | null;
  latest_lead_listing_type: ListingType | null;
  latest_lead_property_type: PropertyType | null;
  latest_lead_bhk: number | null;
  latest_lead_budget_min: number | null;
  latest_lead_budget_max: number | null;
  latest_lead_localities: string[] | null;
}

interface CustomersListResponse {
  data: CustomerOverviewRow[];
  total: number;
  page: number;
  page_size: number;
}

interface CustomerSnapshotResponse {
  data: {
    customer: CustomerOverviewRow;
    looking_for: string;
    timeline: Array<{
      id: string;
      kind: "lead_note" | "appointment" | "match";
      title: string;
      subtitle: string;
      timestamp: string;
    }>;
  };
}

function formatLookingFor(row: CustomerOverviewRow): string {
  const parts = [
    row.latest_lead_bhk ? `${row.latest_lead_bhk} BHK` : null,
    row.latest_lead_property_type ? formatPropertyType(row.latest_lead_property_type) : null,
    row.latest_lead_localities?.[0] ?? null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "—";
}

function formatBudget(row: CustomerOverviewRow): string {
  const val = row.latest_lead_budget_max ?? row.latest_lead_budget_min;
  if (!val) return "—";
  return formatInr(val, row.latest_lead_listing_type ?? undefined);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "CU";
}

export function CustomersView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canCreate = can("customers", "create");

  const [tab, setTab] = React.useState<"all" | CustomerType>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const pageSize = 10;

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);

  // Add customer form state
  const [custType, setCustType] = React.useState<CustomerType>("buyer");
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("+91");
  const [email, setEmail] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const queryParams = React.useMemo(() => {
    const p = new URLSearchParams({
      type: tab,
      page: String(page),
      page_size: String(pageSize),
    });
    if (debouncedQ) p.set("q", debouncedQ);
    return p.toString();
  }, [tab, debouncedQ, page]);

  const { data, isLoading, isError, refetch } = useQuery<CustomersListResponse>({
    queryKey: ["customers", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/customers?${queryParams}`);
      const payload = (await res.json()) as CustomersListResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load customers");
      return payload;
    },
  });

  const rows = React.useMemo(() => data?.data ?? [], [data]);
  const activeCustomerId =
    selectedId && rows.some((r) => r.customer_id === selectedId)
      ? selectedId
      : (rows[0]?.customer_id ?? null);

  const snapshotQuery = useQuery<CustomerSnapshotResponse>({
    queryKey: ["customer-snapshot", activeCustomerId],
    enabled: Boolean(activeCustomerId),
    queryFn: async () => {
      const res = await fetch(`/api/customers/${activeCustomerId}`);
      const payload = (await res.json()) as CustomerSnapshotResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load customer snapshot");
      return payload;
    },
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { data?: { id: string; full_name: string }; error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not add customer");
      return payload;
    },
    onSuccess: (payload) => {
      toast.success(`Customer "${payload.data?.full_name ?? "Customer"}" added`);
      setAddOpen(false);
      setFullName("");
      setPhone("+91");
      setEmail("");
      setNotes("");
      setFormError(null);
      if (payload.data?.id) setSelectedId(payload.data.id);
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Could not save customer");
    },
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = createCustomerSchema.safeParse({
      type: custType,
      full_name: fullName,
      phone: normalizeIndianPhone(phone),
      email,
      notes,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the customer fields.");
      return;
    }
    createMutation.mutate(parsed.data);
  };

  const totalRows = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const snapshot = snapshotQuery.data?.data;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Customers"
        description="Buyers, tenants and owners"
        actions={
          <Button
            disabled={!canCreate}
            title={
              !canCreate
                ? "Disabled: your role does not have permission to create customers."
                : undefined
            }
            onClick={() => setAddOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add customer
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: Customers Directory Table */}
        <GlassCard className="min-w-0 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Tabs
              value={tab}
              onValueChange={(v) => {
                setTab(v as typeof tab);
                setPage(1);
              }}
            >
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="buyer">Buyers</TabsTrigger>
                <TabsTrigger value="tenant">Tenants</TabsTrigger>
                <TabsTrigger value="owner">Owners</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="relative w-full sm:w-56">
              <Search
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search customers"
                placeholder="Search name or +91 phone..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-9 pl-9 text-xs"
              />
            </div>
          </div>

          <div className="mt-4">
            {isError ? (
              <ErrorState
                title="Could not load customers"
                description="Please try again."
                onRetry={() => void refetch()}
              />
            ) : isLoading ? (
              <div className="space-y-3 py-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<User className="h-6 w-6" aria-hidden="true" />}
                title="No customers found"
                description="Add a buyer, tenant, or property owner to start tracking enquiries."
                action={
                  canCreate ? (
                    <Button onClick={() => setAddOpen(true)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add customer
                    </Button>
                  ) : null
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#d9def4] text-xs">
                        <th className="px-3 py-3 font-semibold">Customer</th>
                        <th className="px-3 py-3 font-semibold">Type</th>
                        <th className="px-3 py-3 font-semibold">Looking for</th>
                        <th className="px-3 py-3 font-semibold">Budget</th>
                        <th className="px-3 py-3 font-semibold">Agent</th>
                        <th className="px-3 py-3 font-semibold">Stage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const isSelected = row.customer_id === activeCustomerId;
                        return (
                          <tr
                            key={row.customer_id}
                            onClick={() => setSelectedId(row.customer_id)}
                            className={cn(
                              "cursor-pointer border-b border-[#e5e8f7] transition-colors last:border-b-0",
                              isSelected ? "bg-status-indigo-bg/45" : "hover:bg-white/55",
                            )}
                          >
                            <td className="px-3 py-3.5">
                              <div className="text-slv-text font-semibold">{row.full_name}</div>
                              {row.phone ? (
                                <div className="text-slv-text-muted text-xs">{row.phone}</div>
                              ) : null}
                            </td>
                            <td className="text-slv-text-muted px-3 py-3.5 capitalize">
                              {row.type}
                            </td>
                            <td className="text-slv-text-muted px-3 py-3.5">
                              {formatLookingFor(row)}
                            </td>
                            <td className="px-3 py-3.5 font-medium tabular-nums">
                              {formatBudget(row)}
                            </td>
                            <td className="text-slv-text-muted px-3 py-3.5">{row.agent_name}</td>
                            <td className="px-3 py-3.5">
                              {row.latest_lead_stage ? (
                                <StatusBadge status={formatLeadStage(row.latest_lead_stage)} />
                              ) : (
                                <StatusBadge
                                  status={row.type === "owner" ? "Listed" : "New"}
                                  tone={row.type === "owner" ? "green" : "indigo"}
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="text-slv-text-muted mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e8f7] pt-3 text-xs">
                  <span>
                    Showing {rows.length} of {totalRows} · Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </GlassCard>

        {/* Right: Customer Snapshot Panel */}
        <GlassCard className="min-w-0 p-5">
          <h2 className="text-slv-text text-lg font-bold tracking-tight">Customer snapshot</h2>

          {!activeCustomerId ? (
            <p className="text-slv-text-muted mt-4 text-sm">
              Select a customer from the table to view their activity timeline.
            </p>
          ) : snapshotQuery.isLoading ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : snapshot ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className="bg-slv-indigo flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm">
                  {getInitials(snapshot.customer.full_name)}
                </div>
                <div className="min-w-0">
                  <p className="text-slv-text truncate font-bold">
                    {snapshot.customer.full_name}
                  </p>
                  <p className="text-slv-text-muted truncate text-xs capitalize">
                    {snapshot.customer.type} · {snapshot.looking_for}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {snapshot.timeline.length === 0 ? (
                  <p className="text-slv-text-muted rounded-[14px] bg-white/60 p-4 text-center text-xs">
                    No lead notes, appointments, or matches recorded yet.
                  </p>
                ) : (
                  snapshot.timeline.map((item) => (
                    <GlassCard key={item.id} variant="inner" className="p-3.5">
                      <p className="text-slv-text text-sm font-semibold">{item.title}</p>
                      {item.subtitle ? (
                        <p className="text-slv-text-muted mt-0.5 text-xs">{item.subtitle}</p>
                      ) : null}
                      <p className="text-slv-text-muted mt-1 text-[11px]">
                        {formatIstDateTime(item.timestamp)}
                      </p>
                    </GlassCard>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </GlassCard>
      </div>

      {/* Add Customer Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add customer</DialogTitle>
            <DialogDescription>
              Phone numbers are normalized to +91 and checked for duplicates before saving.
            </DialogDescription>
          </DialogHeader>

          {formError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {formError}
            </div>
          ) : null}

          <form onSubmit={handleAddSubmit} className="space-y-3.5">
            <div>
              <label className="text-slv-text mb-1.5 block text-xs font-semibold">
                Customer type
              </label>
              <Select value={custType} onValueChange={(v) => setCustType(v as CustomerType)}>
                <SelectTrigger aria-label="Customer type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="buyer">Buyer</SelectItem>
                  <SelectItem value="tenant">Tenant</SelectItem>
                  <SelectItem value="owner">Owner</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="cust-name" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Full name
              </label>
              <Input
                id="cust-name"
                placeholder="Client full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="cust-phone" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Phone (+91)
              </label>
              <Input
                id="cust-phone"
                placeholder="+919800000001"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="cust-email" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Email (optional)
              </label>
              <Input
                id="cust-email"
                type="email"
                placeholder="client@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="cust-notes" className="text-slv-text mb-1.5 block text-xs font-semibold">
                Notes (optional)
              </label>
              <Input
                id="cust-notes"
                placeholder="Preferences or remarks"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Saving..." : "Save customer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
