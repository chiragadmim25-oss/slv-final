"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfWeek } from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { AppointmentStatus } from "@/lib/database.types";
import { formatAppointmentStatus, formatIstTime } from "@/lib/format";
import { createAppointmentSchema } from "@/lib/validators/appointments-matching";
import { usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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

interface AppointmentRow {
  id: string;
  property_id: string;
  lead_id: string | null;
  customer_id: string | null;
  assigned_to: string | null;
  scheduled_at: string;
  duration_minutes: number;
  ends_at: string;
  status: AppointmentStatus;
  notes: string | null;
  property: { id: string; title: string; locality: string; property_type: string } | null;
  customer: { id: string; full_name: string; phone: string | null } | null;
  assignee: { id: string; full_name: string; email: string | null } | null;
}

interface AppointmentsResponse {
  data: AppointmentRow[];
  counters: {
    confirmed: number;
    pending: number;
    completed: number;
    cancelled: number;
  };
  total: number;
}

interface PropertyOption {
  id: string;
  title: string;
  locality: string;
}

interface EmployeeOption {
  id: string;
  full_name: string;
  email: string | null;
}

interface CustomerOption {
  customer_id: string;
  full_name: string;
  phone: string | null;
}

function getIstDayKey(dateOrIso: Date | string): string {
  const date = typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function AppointmentsView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canCreate = can("appointments", "create");
  const canEdit = can("appointments", "edit");

  const [viewMode, setViewMode] = React.useState<"week" | "day" | "month">("week");
  const [anchorDate, setAnchorDate] = React.useState<Date>(() => new Date());
  const [employeeFilter, setEmployeeFilter] = React.useState<string>("all");

  // New appointment dialog state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [propertyId, setPropertyId] = React.useState("");
  const [customerId, setCustomerId] = React.useState("none");
  const [assigneeId, setAssigneeId] = React.useState("");
  const [scheduledLocal, setScheduledLocal] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("45");
  const [notes, setNotes] = React.useState("");
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Selected appointment action dialog + Complete note modal
  const [activeAppt, setActiveAppt] = React.useState<AppointmentRow | null>(null);
  const [completeTarget, setCompleteTarget] = React.useState<AppointmentRow | null>(null);
  const [completeNote, setCompleteNote] = React.useState("");

  const apptsQuery = useQuery<AppointmentsResponse>({
    queryKey: ["appointments", employeeFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (employeeFilter !== "all") params.set("employee_id", employeeFilter);
      const res = await fetch(`/api/appointments?${params.toString()}`);
      const payload = (await res.json()) as AppointmentsResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load appointments");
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

  const propertiesQuery = useQuery<{ data: PropertyOption[] }>({
    queryKey: ["properties-options"],
    enabled: createOpen,
    queryFn: async () => {
      const res = await fetch("/api/properties?page_size=100");
      if (!res.ok) return { data: [] };
      return (await res.json()) as { data: PropertyOption[] };
    },
  });

  const customersQuery = useQuery<{ data: CustomerOption[] }>({
    queryKey: ["customers-options"],
    enabled: createOpen,
    queryFn: async () => {
      const res = await fetch("/api/customers?page_size=100");
      if (!res.ok) return { data: [] };
      return (await res.json()) as { data: CustomerOption[] };
    },
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not book appointment");
      return payload;
    },
    onSuccess: () => {
      toast.success("Appointment booked");
      setCreateOpen(false);
      setNotes("");
      setCreateError(null);
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Could not book appointment";
      setCreateError(msg);
      toast.error(msg);
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      note,
    }: {
      id: string;
      status: AppointmentStatus;
      note?: string;
    }) => {
      const res = await fetch(`/api/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...(note !== undefined ? { notes: note } : {}) }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Could not update appointment");
      return payload;
    },
    onSuccess: (_res, vars) => {
      toast.success(`Appointment marked ${formatAppointmentStatus(vars.status)}`);
      setActiveAppt(null);
      setCompleteTarget(null);
      setCompleteNote("");
      void queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Status update failed");
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const parsed = createAppointmentSchema.safeParse({
      property_id: propertyId,
      customer_id: customerId !== "none" ? customerId : null,
      assigned_to: assigneeId,
      scheduled_at: scheduledLocal ? new Date(scheduledLocal).toISOString() : "",
      duration_minutes: Number(durationMinutes),
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? "Please check the appointment fields.");
      return;
    }
    createMutation.mutate(parsed.data);
  };

  const rows = React.useMemo(() => apptsQuery.data?.data ?? [], [apptsQuery.data]);
  const counters = apptsQuery.data?.counters ?? {
    confirmed: 0,
    pending: 0,
    completed: 0,
    cancelled: 0,
  };
  const todayKey = getIstDayKey(new Date());
  const todayCount = rows.filter((r) => getIstDayKey(r.scheduled_at) === todayKey).length;

  const weekStart = startOfWeek(anchorDate, { weekStartsOn: 1 }); // Monday
  const weekDays = Array.from({ length: 6 }, (_, i) => addDays(weekStart, i)); // Mon to Sat

  const monthStart = startOfMonth(anchorDate);
  const monthEnd = endOfMonth(anchorDate);
  const monthDays: Date[] = [];
  for (let d = monthStart; d <= monthEnd; d = addDays(d, 1)) {
    monthDays.push(d);
  }

  const employees = employeesQuery.data?.data ?? [];

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === "week") setAnchorDate((d) => addDays(d, dir * 7));
    else if (viewMode === "day") setAnchorDate((d) => addDays(d, dir));
    else setAnchorDate((d) => addMonths(d, dir));
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Appointments"
        description={`${apptsQuery.data?.total ?? 0} total · ${todayCount} today`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
              <SelectTrigger aria-label="Filter by employee" className="w-[175px] bg-white/95">
                <SelectValue placeholder="All employees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employees</SelectItem>
                {employees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.full_name || emp.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              disabled={!canCreate}
              title={
                !canCreate
                  ? "Disabled: your role does not have permission to book appointments."
                  : undefined
              }
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New appointment
            </Button>
          </div>
        }
      />

      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as typeof viewMode)}>
            <TabsList>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="day">Day</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Previous period"
              onClick={() => shiftPeriod(-1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setAnchorDate(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-label="Next period"
              onClick={() => shiftPeriod(1)}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="text-slv-text ml-1 text-xs font-semibold">
              {viewMode === "month"
                ? format(anchorDate, "MMMM yyyy")
                : viewMode === "day"
                  ? format(anchorDate, "EEE, dd MMM yyyy")
                  : `${format(weekDays[0]!, "dd MMM")} – ${format(weekDays[5]!, "dd MMM yyyy")}`}
            </span>
          </div>
        </div>

        <div className="mt-4">
          {apptsQuery.isError ? (
            <ErrorState
              title="Could not load appointments"
              description="Please try again."
              onRetry={() => void apptsQuery.refetch()}
            />
          ) : apptsQuery.isLoading ? (
            <div className="grid gap-3 md:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-56 w-full rounded-[16px]" />
              ))}
            </div>
          ) : viewMode === "week" ? (
            <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
              {weekDays.map((day) => {
                const key = getIstDayKey(day);
                const isToday = key === todayKey;
                const dayAppts = rows.filter((r) => getIstDayKey(r.scheduled_at) === key);

                return (
                  <div
                    key={key}
                    className="flex min-h-[240px] flex-col rounded-[18px] border border-white/75 bg-white/40 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between gap-1.5">
                      <span className="text-slv-text text-sm font-bold">
                        {format(day, "EEE dd")}
                      </span>
                      {isToday ? <StatusBadge status="Today" tone="indigo" /> : null}
                    </div>
                    <div className="flex flex-1 flex-col gap-2">
                      {dayAppts.length === 0 ? (
                        <p className="text-slv-text-muted py-4 text-center text-xs">No visits</p>
                      ) : (
                        dayAppts.map((appt) => (
                          <AppointmentCard
                            key={appt.id}
                            appt={appt}
                            onClick={() => setActiveAppt(appt)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === "day" ? (
            <div className="space-y-2.5">
              {(() => {
                const key = getIstDayKey(anchorDate);
                const dayAppts = rows.filter((r) => getIstDayKey(r.scheduled_at) === key);
                if (dayAppts.length === 0) {
                  return (
                    <p className="text-slv-text-muted py-10 text-center text-sm">
                      No appointments scheduled for {format(anchorDate, "dd MMM yyyy")}.
                    </p>
                  );
                }
                return dayAppts.map((appt) => (
                  <AppointmentCard
                    key={appt.id}
                    appt={appt}
                    onClick={() => setActiveAppt(appt)}
                  />
                ));
              })()}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {monthDays.map((day) => {
                const key = getIstDayKey(day);
                const dayAppts = rows.filter((r) => getIstDayKey(r.scheduled_at) === key);
                return (
                  <div
                    key={key}
                    className="min-h-[110px] rounded-[14px] border border-white/75 bg-white/45 p-2.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-slv-text text-xs font-bold">{format(day, "dd")}</span>
                      {dayAppts.length > 0 ? (
                        <StatusBadge status={String(dayAppts.length)} tone="indigo" />
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      {dayAppts.slice(0, 2).map((appt) => (
                        <button
                          key={appt.id}
                          type="button"
                          onClick={() => setActiveAppt(appt)}
                          className="text-slv-text block w-full cursor-pointer truncate rounded-[8px] bg-white/90 px-2 py-1 text-left text-[11px] font-medium hover:bg-white"
                        >
                          {formatIstTime(appt.scheduled_at)} · {appt.property?.title ?? "Visit"}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </GlassCard>

      {/* Bottom 4 Status Counters matching PDF Page 4 */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Confirmed" value={counters.confirmed} />
        <StatCard label="Pending" value={counters.pending} />
        <StatCard label="Completed" value={counters.completed} />
        <StatCard label="Cancelled" value={counters.cancelled} />
      </div>

      {/* New Appointment Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New appointment</DialogTitle>
            <DialogDescription>
              Schedule a site visit in Asia/Kolkata time. Overlapping bookings for the same
              employee are blocked automatically.
            </DialogDescription>
          </DialogHeader>

          {createError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-semibold"
            >
              {createError}
            </div>
          ) : null}

          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">Property</label>
              <Select value={propertyId} onValueChange={setPropertyId}>
                <SelectTrigger aria-label="Select property">
                  <SelectValue placeholder="Choose a property" />
                </SelectTrigger>
                <SelectContent>
                  {(propertiesQuery.data?.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title} ({p.locality})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">
                Customer (optional)
              </label>
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger aria-label="Select customer">
                  <SelectValue placeholder="Choose customer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No customer selected</SelectItem>
                  {(customersQuery.data?.data ?? []).map((c) => (
                    <SelectItem key={c.customer_id} value={c.customer_id}>
                      {c.full_name} {c.phone ? `(${c.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-slv-text mb-1 block text-xs font-semibold">
                Assigned employee
              </label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger aria-label="Assign employee">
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="appt-datetime"
                  className="text-slv-text mb-1 block text-xs font-semibold"
                >
                  Date & time
                </label>
                <Input
                  id="appt-datetime"
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                />
              </div>

              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Duration</label>
                <Select value={durationMinutes} onValueChange={setDurationMinutes}>
                  <SelectTrigger aria-label="Duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">30 minutes</SelectItem>
                    <SelectItem value="45">45 minutes</SelectItem>
                    <SelectItem value="60">60 minutes</SelectItem>
                    <SelectItem value="90">90 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <label htmlFor="appt-notes" className="text-slv-text mb-1 block text-xs font-semibold">
                Notes (optional)
              </label>
              <Input
                id="appt-notes"
                placeholder="Meeting point or instructions"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Booking..." : "Book appointment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Appointment Status Action Dialog */}
      <Dialog
        open={Boolean(activeAppt)}
        onOpenChange={(open) => {
          if (!open) setActiveAppt(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{activeAppt?.property?.title ?? "Appointment"}</DialogTitle>
            <DialogDescription>
              {activeAppt
                ? `${formatIstTime(activeAppt.scheduled_at)} · ${activeAppt.property?.locality ?? ""} · ${activeAppt.assignee?.full_name ?? "Unassigned"}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {activeAppt ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-slv-text-muted text-xs">Current status:</span>
                <StatusBadge status={formatAppointmentStatus(activeAppt.status)} />
              </div>

              {activeAppt.notes ? (
                <p className="text-slv-text rounded-[12px] bg-white/80 p-3 text-xs">
                  {activeAppt.notes}
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canEdit || activeAppt.status === "confirmed"}
                  onClick={() =>
                    statusMutation.mutate({ id: activeAppt.id, status: "confirmed" })
                  }
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  disabled={!canEdit || activeAppt.status === "completed"}
                  onClick={() => {
                    setCompleteTarget(activeAppt);
                    setCompleteNote(activeAppt.notes ?? "");
                    setActiveAppt(null);
                  }}
                >
                  Complete
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!canEdit || activeAppt.status === "cancelled"}
                  onClick={() =>
                    statusMutation.mutate({ id: activeAppt.id, status: "cancelled" })
                  }
                >
                  Cancel visit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={!canEdit || activeAppt.status === "no_show"}
                  onClick={() =>
                    statusMutation.mutate({ id: activeAppt.id, status: "no_show" })
                  }
                >
                  No-show
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Complete Visit Note Dialog */}
      <Dialog
        open={Boolean(completeTarget)}
        onOpenChange={(open) => {
          if (!open) setCompleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete appointment</DialogTitle>
            <DialogDescription>
              Add a short visit note before marking this appointment completed.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!completeTarget) return;
              statusMutation.mutate({
                id: completeTarget.id,
                status: "completed",
                note: completeNote.trim(),
              });
            }}
            className="space-y-4"
          >
            <Input
              aria-label="Completion note"
              placeholder="Client liked the layout, wants follow-up..."
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setCompleteTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={statusMutation.isPending}>
                {statusMutation.isPending ? "Saving..." : "Mark completed"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AppointmentCard({
  appt,
  onClick,
}: {
  appt: AppointmentRow;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "slv-glass-inner w-full cursor-pointer p-3 text-left transition-all hover:bg-white",
      )}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-slv-text inline-flex items-center gap-1 text-xs font-bold">
          <CalendarIcon className="text-slv-indigo h-3 w-3" aria-hidden="true" />
          {formatIstTime(appt.scheduled_at)}
        </span>
        <StatusBadge status={formatAppointmentStatus(appt.status)} />
      </div>
      <p className="text-slv-text mt-1.5 text-xs font-semibold">
        {appt.property?.title ?? "Property"}
        {appt.property?.locality ? `, ${appt.property.locality}` : ""}
      </p>
      <p className="text-slv-text-muted mt-0.5 text-[11px]">
        {appt.assignee?.full_name ?? "Unassigned"}
      </p>
    </button>
  );
}
