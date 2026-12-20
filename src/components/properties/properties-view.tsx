"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Search,
} from "lucide-react";
import type { ListingType, PropertyStatus, PropertyType } from "@/lib/database.types";
import {
  formatInr,
  formatPropertyStatus,
  formatPropertyType,
  formatViews,
} from "@/lib/format";
import { usePermissions } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { GlassCard } from "@/components/ui/glass-card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";

interface PropertyRow {
  id: string;
  title: string;
  listing_type: ListingType;
  property_type: PropertyType;
  bhk: number | null;
  price: number;
  locality: string;
  status: PropertyStatus;
  view_count: number;
  created_at: string;
  owner: { id: string; full_name: string } | null;
}

interface PropertiesResponse {
  data: PropertyRow[];
  total: number;
  page: number;
  page_size: number;
  counters: {
    total: number;
    active: number;
    pending: number;
    sold_or_rented: number;
  };
  localities: string[];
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

const columnHelper = createColumnHelper<PropertyRow>();

export function PropertiesView() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { buildHref } = useDateRange();

  const canCreate = can("properties", "create");
  const canEdit = can("properties", "edit");

  const [tab, setTab] = React.useState<"all" | "active" | "pending" | "closed">("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [propertyType, setPropertyType] = React.useState<string>("all");
  const [locality, setLocality] = React.useState<string>("all");
  const [priceBand, setPriceBand] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [sortBy, setSortBy] = React.useState<string>("created_at");
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("desc");
  const [page, setPage] = React.useState(1);
  const pageSize = 10;

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = React.useMemo(() => {
    const params = new URLSearchParams({
      tab,
      price_band: priceBand,
      sort_by: sortBy,
      sort_dir: sortDir,
      page: String(page),
      page_size: String(pageSize),
    });
    if (debouncedQ) params.set("q", debouncedQ);
    if (propertyType !== "all") params.set("property_type", propertyType);
    if (locality !== "all") params.set("locality", locality);
    if (statusFilter !== "all") params.set("status", statusFilter);
    return params.toString();
  }, [tab, debouncedQ, propertyType, locality, priceBand, statusFilter, sortBy, sortDir, page]);

  const { data, isLoading, isError, refetch } = useQuery<PropertiesResponse>({
    queryKey: ["properties", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/properties?${queryParams}`);
      const payload = (await res.json()) as PropertiesResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Failed to load properties");
      }
      return payload;
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PropertyStatus }) => {
      const res = await fetch(`/api/properties/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not update property status");
      }
      return payload;
    },
    onSuccess: (_data, vars) => {
      toast.success(`Status updated to ${formatPropertyStatus(vars.status)}`);
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Status update failed");
    },
  });

  const toggleSort = React.useCallback(
    (field: string) => {
      if (sortBy === field) {
        setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      } else {
        setSortBy(field);
        setSortDir("asc");
      }
      setPage(1);
    },
    [sortBy],
  );

  const renderSortIcon = React.useCallback(
    (field: string) => {
      if (sortBy !== field) return <ArrowUpDown className="h-3.5 w-3.5 opacity-60" />;
      return sortDir === "asc" ? (
        <ArrowUp className="text-slv-indigo h-3.5 w-3.5" />
      ) : (
        <ArrowDown className="text-slv-indigo h-3.5 w-3.5" />
      );
    },
    [sortBy, sortDir],
  );

  const columns = React.useMemo(
    () => [
      columnHelper.accessor("title", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("title")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Property {renderSortIcon("title")}
          </button>
        ),
        cell: (info) => (
          <Link
            href={buildHref(`/properties/${info.row.original.id}`)}
            className="text-slv-text hover:text-slv-indigo font-semibold hover:underline"
          >
            {info.getValue()}
          </Link>
        ),
      }),
      columnHelper.accessor("locality", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("locality")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Location {renderSortIcon("locality")}
          </button>
        ),
        cell: (info) => <span className="text-slv-text-muted">{info.getValue()}</span>,
      }),
      columnHelper.accessor("property_type", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("property_type")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Type {renderSortIcon("property_type")}
          </button>
        ),
        cell: (info) => (
          <span className="text-slv-text-muted">{formatPropertyType(info.getValue())}</span>
        ),
      }),
      columnHelper.accessor("price", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("price")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Price {renderSortIcon("price")}
          </button>
        ),
        cell: (info) => (
          <span className="font-medium tabular-nums">
            {formatInr(info.getValue(), info.row.original.listing_type)}
          </span>
        ),
      }),
      columnHelper.accessor((row) => row.owner?.full_name ?? "Unassigned", {
        id: "owner",
        header: "Owner",
        cell: (info) => <span className="text-slv-text-muted">{info.getValue()}</span>,
      }),
      columnHelper.accessor("status", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("status")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Status {renderSortIcon("status")}
          </button>
        ),
        cell: (info) => <StatusBadge status={formatPropertyStatus(info.getValue())} />,
      }),
      columnHelper.accessor("view_count", {
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort("view_count")}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold"
          >
            Views {renderSortIcon("view_count")}
          </button>
        ),
        cell: (info) => (
          <span className="text-slv-text-muted tabular-nums">{formatViews(info.getValue())}</span>
        ),
      }),
      columnHelper.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const prop = row.original;
          return (
            <div className="flex items-center justify-end gap-2">
              <Link
                href={buildHref(`/properties/${prop.id}`)}
                className="text-slv-indigo-ink text-xs font-semibold hover:underline"
              >
                {canEdit ? "Edit" : "View"}
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={!canEdit || statusMutation.isPending}
                    aria-label={`Change status for ${prop.title}`}
                    title={
                      !canEdit
                        ? "Your role does not have permission to edit properties"
                        : "Change status"
                    }
                    className="text-slv-text-muted hover:text-slv-text rounded-[8px] p-1 hover:bg-white/80 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Set status</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {ALL_STATUSES.map((st) => (
                    <DropdownMenuItem
                      key={st}
                      disabled={st === prop.status}
                      onSelect={() => statusMutation.mutate({ id: prop.id, status: st })}
                    >
                      {formatPropertyStatus(st)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      }),
    ],
    [buildHref, canEdit, renderSortIcon, statusMutation, toggleSort],
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
  });

  const counters = data?.counters ?? { total: 0, active: 0, pending: 0, sold_or_rented: 0 };
  const totalRows = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const shownCount = data?.data.length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Properties"
        description={`${counters.total} listings across Bangalore`}
        actions={
          canCreate ? (
            <Button asChild>
              <Link href={buildHref("/properties/new")}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Post property
              </Link>
            </Button>
          ) : (
            <Button
              disabled
              title="Disabled: your role does not have permission to create properties."
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Post property
            </Button>
          )
        }
      />

      {/* 4 KPI Stat Cards matching PDF Page 2 */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <GlassCard key={i} className="p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-8 w-16" />
              <Skeleton className="mt-2 h-3 w-28" />
            </GlassCard>
          ))
        ) : (
          <>
            <StatCard label="Total listings" value={counters.total} helper="All statuses" />
            <StatCard label="Active" value={counters.active} helper="Live on website" />
            <StatCard
              label="Pending verification"
              value={counters.pending}
              helper="Waiting for legal checks"
            />
            <StatCard
              label="Sold or rented"
              value={counters.sold_or_rented}
              helper="This year"
            />
          </>
        )}
      </div>

      {/* Main Properties Table Card */}
      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as typeof tab);
              setStatusFilter("all");
              setPage(1);
            }}
            className="shrink-0"
          >
            <TabsList className="flex-wrap sm:flex-nowrap">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
              <TabsTrigger value="closed">Sold / Rented</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search properties"
                placeholder="Search title or area..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="h-9 pl-9 text-xs"
              />
            </div>

            <Select
              value={propertyType}
              onValueChange={(v) => {
                setPropertyType(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by type" className="h-9 w-[124px] text-xs">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="apartment">Apartment</SelectItem>
                <SelectItem value="villa">Villa</SelectItem>
                <SelectItem value="house">House</SelectItem>
                <SelectItem value="plot">Plot</SelectItem>
                <SelectItem value="commercial">Commercial</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={locality}
              onValueChange={(v) => {
                setLocality(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by location" className="h-9 w-[136px] text-xs">
                <SelectValue placeholder="Location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All locations</SelectItem>
                {(data?.localities ?? []).map((loc) => (
                  <SelectItem key={loc} value={loc}>
                    {loc}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={priceBand}
              onValueChange={(v) => {
                setPriceBand(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by price" className="h-9 w-[132px] text-xs">
                <SelectValue placeholder="Price" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any price</SelectItem>
                <SelectItem value="under_50l">Under ₹50 L</SelectItem>
                <SelectItem value="50l_1cr">₹50 L – ₹1 Cr</SelectItem>
                <SelectItem value="1cr_2cr">₹1 Cr – ₹2 Cr</SelectItem>
                <SelectItem value="above_2cr">Above ₹2 Cr</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status" className="h-9 w-[132px] text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {ALL_STATUSES.map((st) => (
                  <SelectItem key={st} value={st}>
                    {formatPropertyStatus(st)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4">
          {isError ? (
            <ErrorState
              title="Could not load properties"
              description="Please check your connection and try again."
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
            <div className="space-y-3 py-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : shownCount === 0 ? (
            <EmptyState
              title="No properties match these filters"
              description="Try clearing a filter or post a new property draft to get started."
              action={
                canCreate ? (
                  <Button asChild>
                    <Link href={buildHref("/properties/new")}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Post property
                    </Link>
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr
                        key={headerGroup.id}
                        className="border-b border-[#d9def4] text-xs text-slv-text-muted"
                      >
                        {headerGroup.headers.map((header) => (
                          <th key={header.id} className="px-3 py-3 font-semibold">
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-[#e5e8f7] transition-colors last:border-b-0 hover:bg-white/55"
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3 py-3.5 align-middle">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e8f7] pt-3 text-xs text-slv-text-muted">
                <span>
                  Showing {shownCount} of {totalRows} · Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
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
    </div>
  );
}
