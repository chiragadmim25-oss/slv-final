"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, X } from "lucide-react";
import type { UserStatus } from "@/lib/database.types";
import { normalizeIndianPhone } from "@/lib/format";
import { inviteEmployeeSchema, updateEmployeeSchema } from "@/lib/validators/admin";
import { usePermissions } from "@/components/auth/auth-context";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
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

interface EmployeePerfRow {
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  user_status: UserStatus;
  role_id: string | null;
  role_name: string | null;
  active_leads: number;
  visits: number;
  closed_deals: number;
  conversion_rate: number;
  attendance_status: string;
}

interface EmployeesOverviewResponse {
  data: {
    summary: {
      team_members: number;
      present: number;
      on_leave: number;
      not_checked_in: number;
    };
    employees: EmployeePerfRow[];
    roles: Array<{ id: string; name: string }>;
  };
}

interface AccessRequestRow {
  id: string;
  user_id: string;
  module: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  requester: { id: string; full_name: string; email: string | null } | null;
}

function formatAttendanceOrUserStatus(row: EmployeePerfRow): string {
  if (row.user_status === "invited") return "Invited";
  if (row.user_status === "suspended") return "Suspended";
  if (row.attendance_status === "present") return "Present";
  if (row.attendance_status === "on_leave") return "On leave";
  return "Not checked in";
}

export function EmployeesView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canCreate = can("employees", "create");
  const canEdit = can("employees", "edit");
  const canReviewRequests = can("users_roles", "edit");

  // Invite employee dialog state
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [invEmail, setInvEmail] = React.useState("");
  const [invName, setInvName] = React.useState("");
  const [invPhone, setInvPhone] = React.useState("+91");
  const [invJobTitle, setInvJobTitle] = React.useState("");
  const [invRoleId, setInvRoleId] = React.useState("");
  const [invError, setInvError] = React.useState<string | null>(null);

  // Edit employee dialog state
  const [editTarget, setEditTarget] = React.useState<EmployeePerfRow | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editJobTitle, setEditJobTitle] = React.useState("");
  const [editRoleId, setEditRoleId] = React.useState("");
  const [editStatus, setEditStatus] = React.useState<UserStatus>("active");
  const [editError, setEditError] = React.useState<string | null>(null);

  const overviewQuery = useQuery<EmployeesOverviewResponse>({
    queryKey: ["employees-overview"],
    queryFn: async () => {
      const res = await fetch("/api/employees/overview");
      const payload = (await res.json()) as EmployeesOverviewResponse & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Failed to load employees");
      return payload;
    },
  });

  const accessReqQuery = useQuery<{ data: AccessRequestRow[] }>({
    queryKey: ["access-requests"],
    queryFn: async () => {
      const res = await fetch("/api/access-requests");
      if (!res.ok) return { data: [] };
      return (await res.json()) as { data: AccessRequestRow[] };
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/employees/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to invite employee");
      return json;
    },
    onSuccess: () => {
      toast.success("Invite sent");
      setInviteOpen(false);
      setInvEmail("");
      setInvName("");
      setInvPhone("+91");
      setInvJobTitle("");
      setInvError(null);
      void queryClient.invalidateQueries({ queryKey: ["employees-overview"] });
    },
    onError: (err) => {
      setInvError(err instanceof Error ? err.message : "Invite failed");
    },
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: unknown }) => {
      const res = await fetch(`/api/employees/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not update employee");
      return json;
    },
    onSuccess: () => {
      toast.success("Employee updated");
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["employees-overview"] });
    },
    onError: (err) => {
      setEditError(err instanceof Error ? err.message : "Update failed");
    },
  });

  const reviewRequestMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const res = await fetch(`/api/access-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not update access request");
      return json;
    },
    onSuccess: (_res, vars) => {
      toast.success(`Access request ${vars.status}`);
      void queryClient.invalidateQueries({ queryKey: ["access-requests"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Action failed");
    },
  });

  const summary = overviewQuery.data?.data.summary ?? {
    team_members: 0,
    present: 0,
    on_leave: 0,
    not_checked_in: 0,
  };
  const employees = overviewQuery.data?.data.employees ?? [];
  const roles = overviewQuery.data?.data.roles ?? [];
  const pendingRequests = (accessReqQuery.data?.data ?? []).filter(
    (r) => r.status === "pending",
  );

  const openEdit = (emp: EmployeePerfRow) => {
    setEditError(null);
    setEditTarget(emp);
    setEditName(emp.full_name || "");
    setEditPhone(emp.phone ?? "");
    setEditJobTitle(emp.job_title ?? "");
    setEditRoleId(emp.role_id ?? "");
    setEditStatus(emp.user_status);
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInvError(null);
    const normalizedPhone = invPhone.trim() === "+91" || !invPhone.trim()
      ? ""
      : normalizeIndianPhone(invPhone);
    const parsed = inviteEmployeeSchema.safeParse({
      email: invEmail,
      full_name: invName,
      role_id: invRoleId,
      job_title: invJobTitle.trim() || undefined,
      phone: normalizedPhone,
    });
    if (!parsed.success) {
      setInvError(parsed.error.issues[0]?.message ?? "Check invite fields.");
      return;
    }
    inviteMutation.mutate(parsed.data);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    const normalizedPhone = editPhone.trim() ? normalizeIndianPhone(editPhone) : "";
    const parsed = updateEmployeeSchema.safeParse({
      full_name: editName,
      phone: normalizedPhone,
      job_title: editJobTitle.trim() || null,
      role_id: editRoleId || null,
      status: editStatus,
    });
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message ?? "Check employee fields.");
      return;
    }
    editMutation.mutate({ id: editTarget.user_id, body: parsed.data });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Employees"
        description={`${summary.team_members} team members`}
        actions={
          <Button
            disabled={!canCreate}
            title={
              !canCreate
                ? "Disabled: your role does not have permission to invite employees."
                : undefined
            }
            onClick={() => {
              setInvError(null);
              setInviteOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add employee
          </Button>
        }
      />

      {/* Top 4 Attendance Counters matching PDF Page 8 */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overviewQuery.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <GlassCard key={i} className="p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-8 w-14" />
            </GlassCard>
          ))
        ) : (
          <>
            <StatCard label="Team members" value={summary.team_members} />
            <StatCard label="Present today" value={summary.present} helper="Checked in" />
            <StatCard label="On leave" value={summary.on_leave} />
            <StatCard label="Not checked in" value={summary.not_checked_in} />
          </>
        )}
      </div>

      {/* Team Performance Table */}
      <GlassCard className="p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-slv-text text-lg font-bold tracking-tight">Team performance</h2>
          <span className="text-slv-indigo-ink text-xs font-semibold">Live</span>
        </div>

        {overviewQuery.isError ? (
          <ErrorState
            title="Could not load employees"
            description="Please try again."
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="text-slv-text-muted border-b border-[#d9def4] text-xs">
                  <th className="px-3 py-3 font-semibold">Employee</th>
                  <th className="px-3 py-3 font-semibold">Role</th>
                  <th className="px-3 py-3 font-semibold">Active leads</th>
                  <th className="px-3 py-3 font-semibold">Visits</th>
                  <th className="px-3 py-3 font-semibold">Conversion</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => (
                  <tr
                    key={emp.user_id}
                    className="border-b border-[#e5e8f7] last:border-b-0 hover:bg-white/55"
                  >
                    <td className="px-3 py-3.5">
                      <div className="text-slv-text font-semibold">
                        {emp.full_name || emp.email}
                      </div>
                      {emp.email ? (
                        <div className="text-slv-text-muted text-xs">{emp.email}</div>
                      ) : null}
                    </td>
                    <td className="text-slv-text-muted px-3 py-3.5">
                      {emp.role_name ?? "No role"}
                    </td>
                    <td className="px-3 py-3.5 tabular-nums">{emp.active_leads}</td>
                    <td className="px-3 py-3.5 tabular-nums">{emp.visits}</td>
                    <td className="w-40 px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <ProgressBar
                          value={emp.conversion_rate}
                          max={100}
                          label={`${emp.conversion_rate}% conversion`}
                        />
                        <span className="text-slv-text-muted text-xs tabular-nums">
                          {emp.conversion_rate}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={formatAttendanceOrUserStatus(emp)} />
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => openEdit(emp)}
                        className="text-slv-indigo-ink cursor-pointer text-xs font-semibold hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* Pending Access Requests */}
      {pendingRequests.length > 0 ? (
        <GlassCard className="p-5">
          <h2 className="text-slv-text mb-3 text-lg font-bold tracking-tight">
            Access requests ({pendingRequests.length})
          </h2>
          <div className="space-y-2.5">
            {pendingRequests.map((req) => (
              <GlassCard
                key={req.id}
                variant="inner"
                className="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div>
                  <p className="text-slv-text text-sm font-semibold">
                    {req.requester?.full_name || req.requester?.email || "User"} requested{" "}
                    <span className="text-slv-indigo-ink">{req.module.replace("_", " ")}</span>
                  </p>
                  <p className="text-slv-text-muted mt-0.5 text-xs">{req.reason}</p>
                </div>
                {canReviewRequests ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        reviewRequestMutation.mutate({ id: req.id, status: "approved" })
                      }
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-status-red-text hover:bg-status-red-bg"
                      onClick={() =>
                        reviewRequestMutation.mutate({ id: req.id, status: "rejected" })
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  </div>
                ) : (
                  <StatusBadge status="Pending" tone="amber" />
                )}
              </GlassCard>
            ))}
          </div>
        </GlassCard>
      ) : null}

      {/* Invite Employee Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite employee</DialogTitle>
            <DialogDescription>
              Sends an email invite with the selected role attached. Their account activates on first
              sign-in.
            </DialogDescription>
          </DialogHeader>
          {invError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {invError}
            </div>
          ) : null}
          <form onSubmit={handleInviteSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="inv-name" className="text-slv-text mb-1 block text-xs font-semibold">
                Full name
              </label>
              <Input
                id="inv-name"
                placeholder="Employee full name"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="inv-email" className="text-slv-text mb-1 block text-xs font-semibold">
                Work email
              </label>
              <Input
                id="inv-email"
                type="email"
                placeholder="employee@slvproperties.in"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Role</label>
                <Select value={invRoleId} onValueChange={setInvRoleId}>
                  <SelectTrigger aria-label="Invite role">
                    <SelectValue placeholder="Choose role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label
                  htmlFor="inv-phone"
                  className="text-slv-text mb-1 block text-xs font-semibold"
                >
                  Phone (+91, optional)
                </label>
                <Input
                  id="inv-phone"
                  placeholder="+919800000001"
                  value={invPhone}
                  onChange={(e) => setInvPhone(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label htmlFor="inv-title" className="text-slv-text mb-1 block text-xs font-semibold">
                Job title (optional)
              </label>
              <Input
                id="inv-title"
                placeholder="e.g. Field agent"
                value={invJobTitle}
                onChange={(e) => setInvJobTitle(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={inviteMutation.isPending}>
                {inviteMutation.isPending ? "Sending invite..." : "Send invite"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Employee Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit employee</DialogTitle>
            <DialogDescription>
              Suspending a user immediately blocks them from signing in.
            </DialogDescription>
          </DialogHeader>
          {editError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {editError}
            </div>
          ) : null}
          <form onSubmit={handleEditSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="ed-name" className="text-slv-text mb-1 block text-xs font-semibold">
                Full name
              </label>
              <Input
                id="ed-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ed-phone" className="text-slv-text mb-1 block text-xs font-semibold">
                  Phone (+91)
                </label>
                <Input
                  id="ed-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="ed-title" className="text-slv-text mb-1 block text-xs font-semibold">
                  Job title
                </label>
                <Input
                  id="ed-title"
                  value={editJobTitle}
                  onChange={(e) => setEditJobTitle(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Role</label>
                <Select value={editRoleId} onValueChange={setEditRoleId}>
                  <SelectTrigger aria-label="Employee role">
                    <SelectValue placeholder="Choose role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-slv-text mb-1 block text-xs font-semibold">Status</label>
                <Select value={editStatus} onValueChange={(v) => setEditStatus(v as UserStatus)}>
                  <SelectTrigger aria-label="Employee status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="invited">Invited</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={editMutation.isPending}>
                {editMutation.isPending ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
