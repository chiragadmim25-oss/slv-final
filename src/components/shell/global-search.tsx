"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Clock, Search, UserCheck, UserRound, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useDateRange } from "@/components/shell/date-range-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface SearchHit {
  kind: "property" | "lead" | "customer" | "employee";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

const RECENT_STORAGE_KEY = "slv_recent_searches";

function loadRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string) {
  if (typeof window === "undefined") return;
  const cleaned = term.trim();
  if (!cleaned) return;
  const existing = loadRecentSearches().filter((x) => x.toLowerCase() !== cleaned.toLowerCase());
  const next = [cleaned, ...existing].slice(0, 5);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function kindIcon(kind: SearchHit["kind"]) {
  switch (kind) {
    case "property":
      return <Building2 className="text-slv-indigo h-4 w-4" aria-hidden="true" />;
    case "lead":
      return <UserCheck className="text-status-green-text h-4 w-4" aria-hidden="true" />;
    case "customer":
      return <UserRound className="text-status-amber-text h-4 w-4" aria-hidden="true" />;
    case "employee":
      return <Users className="text-slv-text-muted h-4 w-4" aria-hidden="true" />;
  }
}

function kindLabel(kind: SearchHit["kind"]) {
  switch (kind) {
    case "property":
      return "Property";
    case "lead":
      return "Lead";
    case "customer":
      return "Customer";
    case "employee":
      return "Employee";
  }
}

export function GlobalSearch() {
  const router = useRouter();
  const { buildHref } = useDateRange();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [recents, setRecents] = React.useState<string[]>([]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setRecents(loadRecentSearches());
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchQuery = useQuery<{ data: SearchHit[] }>({
    queryKey: ["global-search", debounced],
    enabled: open && debounced.length >= 1,
    queryFn: async () => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(debounced)}&limit=15`);
      const json = (await res.json()) as { data: SearchHit[]; error?: string };
      if (!res.ok) throw new Error(json.error ?? "Search failed");
      return json;
    },
  });

  const hits = React.useMemo(() => searchQuery.data?.data ?? [], [searchQuery.data?.data]);
  const safeActiveIndex = hits.length > 0 ? Math.min(activeIndex, hits.length - 1) : 0;

  const navigateToHit = (hit: SearchHit) => {
    saveRecentSearch(debounced || hit.title);
    setRecents(loadRecentSearches());
    setOpen(false);
    router.push(buildHref(hit.href));
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (debounced.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (hits.length > 0 ? (prev + 1) % hits.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (hits.length > 0 ? (prev - 1 + hits.length) % hits.length : 0));
    } else if (e.key === "Enter" && hits[safeActiveIndex]) {
      e.preventDefault();
      navigateToHit(hits[safeActiveIndex]);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setRecents(loadRecentSearches());
          setOpen(true);
        }}
        aria-label="Search properties, leads, customers (Ctrl+K)"
        className="border-slv-glass-border-inner text-slv-text-muted focus-visible:outline-slv-indigo relative order-3 flex h-10 w-full cursor-pointer items-center justify-between rounded-[12px] border bg-white/95 pr-2.5 pl-3.5 text-left text-sm shadow-[0_2px_8px_rgba(56,65,130,0.04)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 sm:order-none sm:flex-1"
      >
        <span className="flex items-center gap-2.5 truncate">
          <Search className="text-slv-text-muted h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Search properties, leads, users...</span>
        </span>
        <kbd
          aria-hidden="true"
          className="text-slv-text-muted hidden shrink-0 rounded-full border border-[#d9def4] bg-[#eef0fb] px-2 py-0.5 font-sans text-[10px] font-semibold sm:inline-block"
        >
          Ctrl K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl gap-0 overflow-hidden p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Global search</DialogTitle>
            <DialogDescription>
              Search properties, leads, customers, and team members.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2.5 border-b border-[#e5e8f7] px-4 py-3">
            <Search className="text-slv-text-muted h-4 w-4 shrink-0" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              aria-label="Global search query"
              placeholder="Search properties, leads, customers, team..."
              className="text-slv-text placeholder:text-slv-text-muted w-full bg-transparent text-sm outline-none"
            />
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {debounced.length === 0 ? (
              recents.length > 0 ? (
                <div className="p-1">
                  <p className="text-slv-text-muted px-2 py-1 text-[11px] font-semibold uppercase tracking-wider">
                    Recent searches
                  </p>
                  <ul className="space-y-1">
                    {recents.map((term) => (
                      <li key={term}>
                        <button
                          type="button"
                          onClick={() => setQuery(term)}
                          className="text-slv-text flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-sm hover:bg-[#eef0fb]"
                        >
                          <Clock className="text-slv-text-muted h-3.5 w-3.5" aria-hidden="true" />
                          <span className="truncate">{term}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-slv-text-muted px-4 py-8 text-center text-sm">
                  Type to search properties, leads, customers, or team members.
                </p>
              )
            ) : searchQuery.isFetching ? (
              <p className="text-slv-text-muted px-4 py-8 text-center text-sm">Searching...</p>
            ) : hits.length === 0 ? (
              <p className="text-slv-text-muted px-4 py-8 text-center text-sm">
                No matching results for &ldquo;{debounced}&rdquo;.
              </p>
            ) : (
              <ul role="listbox" aria-label="Search results" className="space-y-1">
                {hits.map((hit, idx) => (
                  <li key={`${hit.kind}-${hit.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={idx === safeActiveIndex}
                      onClick={() => navigateToHit(hit)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors",
                        idx === safeActiveIndex ? "bg-[#eef0fb]" : "hover:bg-[#eef0fb]/60",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white shadow-xs">
                          {kindIcon(hit.kind)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-slv-text truncate text-sm font-semibold">{hit.title}</p>
                          <p className="text-slv-text-muted truncate text-xs">{hit.subtitle}</p>
                        </div>
                      </div>
                      <StatusBadge
                        status={kindLabel(hit.kind)}
                        tone={hit.kind === "property" ? "indigo" : "amber"}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
