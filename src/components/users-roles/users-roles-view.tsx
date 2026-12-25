"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { AppModule } from "@/lib/database.types";
import { usePermissions } from "@/components/auth/auth-context";
import { createRoleSchema } from "@/lib/validators/admin";
import { PageHeader } from "@/components/ui/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const ALL_MODULES: Array<{ id: AppModule; label: string }> = [
  { id: "properties", label: "Properties" },
  { id: "leads", label: "Leads" },
  { id: "appointments", label: "Appointments" },
  { id: "customers", label: "Customers" },
  { id: "matching", label: "Matching AI" },
  { id: "verification", label: "Verification" },
  { id: "reports", label: "Reports" },
  { id: "employees", label: "Employees" },
  { id: "users_roles", label: "Users & roles" },
  { id: "activity_log", label: "Activity log" },
  { id: "settings", label: "Settings" },
];

interface RolePermRow {
  module: AppModule;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

interface RoleItem {
  id: string;
  name: string;
  description: string | null;
  sees_all: boolean;
  is_system: boolean;
  user_count: number;
  permissions: RolePermRow[];
}

type GridState = Record<
  AppModule,
  { can_view: boolean; can_create: boolean; can_edit: boolean; can_delete: boolean }
>;

function buildGridState(perms: RolePermRow[]): GridState {
  const map = new Map(perms.map((p) => [p.module, p]));
  const state = {} as GridState;
  for (const mod of ALL_MODULES) {
    const existing = map.get(mod.id);
    state[mod.id] = {
      can_view: existing?.can_view ?? false,
      can_create: existing?.can_create ?? false,
      can_edit: existing?.can_edit ?? false,
      can_delete: existing?.can_delete ?? false,
    };
  }
  return state;
}

export function UsersRolesView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canCreate = can("users_roles", "create");
  const canEdit = can("users_roles", "edit");
  const canDelete = can("users_roles", "delete");

  const [selectedRoleId, setSelectedRoleId] = React.useState<string | null>(null);
  const [draftGrid, setDraftGrid] = React.useState<{ roleId: string; grid: GridState } | null>(
    null,
  );

  // Add role dialog
  const [addOpen, setAddOpen] = React.useState(false);
  const [roleName, setRoleName] = React.useState("");
  const [roleDesc, setRoleDesc] = React.useState("");
  const [seesAll, setSeesAll] = React.useState(true);
  const [roleError, setRoleError] = React.useState<string | null>(null);

  // Delete role confirm
  const [deleteTarget, setDeleteTarget] = React.useState<RoleItem | null>(null);

  const rolesQuery = useQuery<{ data: RoleItem[] }>({
    queryKey: ["roles-with-permissions"],
    queryFn: async () => {
      const res = await fetch("/api/roles");
      const payload = (await res.json()) as { data?: RoleItem[]; error?: string };
      if (!res.ok || !payload.data) throw new Error(payload.error ?? "Failed to load roles");
      return { data: payload.data };
    },
  });

  const roles = React.useMemo(() => rolesQuery.data?.data ?? [], [rolesQuery.data]);
  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ??
    roles.find((r) => r.name === "Sales manager") ??
    roles[0] ??
    null;

  const activeGrid: GridState = React.useMemo(() => {
    if (!selectedRole) return buildGridState([]);
    if (draftGrid && draftGrid.roleId === selectedRole.id) {
      return draftGrid.grid;
    }
    return buildGridState(selectedRole.permissions);
  }, [selectedRole, draftGrid]);

  const isDirty = Boolean(selectedRole && draftGrid && draftGrid.roleId === selectedRole.id);
  const isSuperAdmin = selectedRole?.name === "Super admin";

  const savePermsMutation = useMutation({
    mutationFn: async ({ roleId, grid }: { roleId: string; grid: GridState }) => {
      const payload = ALL_MODULES.map((m) => ({
        module: m.id,
        ...grid[m.id],
      }));
      const res = await fetch(`/api/roles/${roleId}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grid: payload }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to save permissions");
      return json;
    },
    onSuccess: () => {
      toast.success(`Permissions saved for ${selectedRole?.name ?? "role"}`);
      setDraftGrid(null);
      void queryClient.invalidateQueries({ queryKey: ["roles-with-permissions"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Save failed");
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async (body: unknown) => {
      const res = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { data?: RoleItem; error?: string };
      if (!res.ok || !json.data) throw new Error(json.error ?? "Could not create role");
      return json.data;
    },
    onSuccess: (created) => {
      toast.success(`Role "${created.name}" created`);
      setAddOpen(false);
      setRoleName("");
      setRoleDesc("");
      setSeesAll(true);
      setRoleError(null);
      setSelectedRoleId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["roles-with-permissions"] });
    },
    onError: (err) => {
      setRoleError(err instanceof Error ? err.message : "Could not create role");
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: string) => {
      const res = await fetch(`/api/roles/${roleId}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not delete role");
    },
    onSuccess: () => {
      toast.success("Role deleted");
      setDeleteTarget(null);
      setSelectedRoleId(null);
      void queryClient.invalidateQueries({ queryKey: ["roles-with-permissions"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    },
  });

  const toggleCell = (
    mod: AppModule,
    field: "can_view" | "can_create" | "can_edit" | "can_delete",
  ) => {
    if (!selectedRole || isSuperAdmin || !canEdit) return;
    const current = activeGrid[mod];
    const nextVal = !current[field];
    const nextGrid: GridState = {
      ...activeGrid,
      [mod]: {
        ...current,
        [field]: nextVal,
      },
    };
    setDraftGrid({ roleId: selectedRole.id, grid: nextGrid });
  };

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    setRoleError(null);
    const parsed = createRoleSchema.safeParse({
      name: roleName,
      description: roleDesc,
      sees_all: seesAll,
    });
    if (!parsed.success) {
      setRoleError(parsed.error.issues[0]?.message ?? "Check role fields.");
      return;
    }
    createRoleMutation.mutate(parsed.data);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Users & roles"
        description="Control who can see and change what"
        actions={
          <Button
            disabled={!canCreate}
            title={
              !canCreate
                ? "Disabled: your role does not have permission to create roles."
                : undefined
            }
            onClick={() => setAddOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add role
          </Button>
        }
      />

      {rolesQuery.isError ? (
        <ErrorState
          title="Could not load roles"
          description="Please check your permissions and try again."
          onRetry={() => void rolesQuery.refetch()}
        />
      ) : rolesQuery.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <Skeleton className="h-80 w-full rounded-[22px]" />
          <Skeleton className="h-80 w-full rounded-[22px]" />
        </div>
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[280px_1fr]">
          {/* Left: Roles list */}
          <GlassCard className="min-w-0 p-4">
            <h2 className="text-slv-text mb-3 px-2 text-lg font-bold tracking-tight">Roles</h2>
            <ul className="space-y-1.5" role="listbox" aria-label="Roles">
              {roles.map((r) => {
                const isSelected = selectedRole?.id === r.id;
                return (
                  <li key={r.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedRoleId(r.id);
                        setDraftGrid(null);
                      }}
                      className={cn(
                        "flex flex-1 cursor-pointer items-center justify-between rounded-[12px] px-3 py-2.5 text-left text-sm font-semibold transition-all",
                        isSelected
                          ? "slv-indigo-pill text-white"
                          : "text-slv-text hover:bg-white/65",
                      )}
                    >
                      <span className="truncate">{r.name}</span>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          isSelected ? "text-white/90" : "text-slv-text-muted",
                        )}
                      >
                        {r.user_count} users
                      </span>
                    </button>
                    {!r.is_system && canDelete ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete role ${r.name}`}
                        onClick={() => setDeleteTarget(r)}
                        className="h-9 w-9 shrink-0 text-status-red-text hover:bg-status-red-bg"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </GlassCard>

          {/* Right: Permissions Matrix */}
          <GlassCard className="min-w-0 p-5">
            {selectedRole ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-slv-text text-lg font-bold tracking-tight">
                      Permissions: {selectedRole.name}
                    </h2>
                    {isSuperAdmin ? (
                      <StatusBadge status="Read-only" tone="indigo" />
                    ) : selectedRole.is_system ? (
                      <StatusBadge status="System role" tone="amber" />
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    disabled={
                      !canEdit || isSuperAdmin || !isDirty || savePermsMutation.isPending
                    }
                    title={
                      isSuperAdmin
                        ? "Super admin permissions cannot be modified."
                        : !canEdit
                          ? "Your role cannot edit permissions."
                          : undefined
                    }
                    onClick={() =>
                      savePermsMutation.mutate({ roleId: selectedRole.id, grid: activeGrid })
                    }
                  >
                    {savePermsMutation.isPending ? "Saving..." : "Save changes"}
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="text-slv-text-muted border-b border-[#d9def4] text-xs">
                        <th className="px-3 py-3 font-semibold">Module</th>
                        <th className="px-3 py-3 text-center font-semibold">View</th>
                        <th className="px-3 py-3 text-center font-semibold">Create</th>
                        <th className="px-3 py-3 text-center font-semibold">Edit</th>
                        <th className="px-3 py-3 text-center font-semibold">Delete</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ALL_MODULES.map((mod) => {
                        const row = activeGrid[mod.id];
                        const fields: Array<{
                          key: "can_view" | "can_create" | "can_edit" | "can_delete";
                          label: string;
                        }> = [
                          { key: "can_view", label: "View" },
                          { key: "can_create", label: "Create" },
                          { key: "can_edit", label: "Edit" },
                          { key: "can_delete", label: "Delete" },
                        ];

                        return (
                          <tr
                            key={mod.id}
                            className="border-b border-[#e5e8f7] last:border-b-0 hover:bg-white/45"
                          >
                            <td className="text-slv-text px-3 py-3 font-semibold">{mod.label}</td>
                            {fields.map((f) => {
                              const checked = row[f.key];
                              return (
                                <td key={f.key} className="px-3 py-3 text-center">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={checked}
                                    aria-label={`${mod.label} ${f.label}`}
                                    disabled={isSuperAdmin || !canEdit}
                                    onClick={() => toggleCell(mod.id, f.key)}
                                    className={cn(
                                      "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                                      checked
                                        ? "bg-status-green-bg text-status-green-text hover:bg-[#c8eed7]"
                                        : "bg-white/70 text-slv-text-muted hover:bg-white",
                                    )}
                                  >
                                    {checked ? (
                                      <Check className="h-4 w-4" aria-hidden="true" />
                                    ) : (
                                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </GlassCard>
        </div>
      )}

      {/* Add Role Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add custom role</DialogTitle>
            <DialogDescription>
              Create a new role and configure its module permissions in the grid.
            </DialogDescription>
          </DialogHeader>
          {roleError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {roleError}
            </div>
          ) : null}
          <form onSubmit={handleCreateRole} className="space-y-3.5">
            <div>
              <label htmlFor="role-name" className="text-slv-text mb-1 block text-xs font-semibold">
                Role name
              </label>
              <Input
                id="role-name"
                placeholder="e.g. Legal Reviewer"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="role-desc" className="text-slv-text mb-1 block text-xs font-semibold">
                Description (optional)
              </label>
              <Input
                id="role-desc"
                placeholder="Short summary of responsibilities"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between rounded-[12px] border border-[#e5e8f7] bg-white/80 p-3">
              <div>
                <p className="text-slv-text text-xs font-semibold">Sees all records</p>
                <p className="text-slv-text-muted text-[11px]">
                  Turn off for field agents who only see assigned leads & visits.
                </p>
              </div>
              <Switch checked={seesAll} onCheckedChange={setSeesAll} aria-label="Sees all records" />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createRoleMutation.isPending}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {createRoleMutation.isPending ? "Creating..." : "Create role"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete role "${deleteTarget?.name}"?`}
        description="Users assigned to this role will lose access until reassigned."
        confirmLabel="Delete role"
        destructive
        loading={deleteRoleMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteRoleMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
