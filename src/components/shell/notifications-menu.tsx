"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useCurrentUser } from "@/components/auth/auth-context";
import { useDateRange } from "@/components/shell/date-range-context";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface NotificationRow {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  entity_table: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

interface NotificationsPayload {
  data: NotificationRow[];
  unreadCount: number;
}

function formatKolkataRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

function resolveNotificationHref(n: NotificationRow): string | null {
  if (!n.entity_table || !n.entity_id) return null;
  switch (n.entity_table) {
    case "leads":
      return `/leads?focus=${n.entity_id}`;
    case "appointments":
      return `/appointments?focus=${n.entity_id}`;
    case "properties":
      return `/properties/${n.entity_id}`;
    case "access_requests":
      return "/employees";
    default:
      return null;
  }
}

export function NotificationsMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { profile } = useCurrentUser();
  const userId = profile?.id ?? null;
  const { buildHref } = useDateRange();
  const [open, setOpen] = React.useState(false);

  const queryKey = React.useMemo(() => ["notifications", userId ?? "anon"], [userId]);

  const { data } = useQuery<NotificationsPayload>({
    queryKey,
    enabled: Boolean(userId),
    queryFn: async () => {
      const res = await fetch("/api/notifications");
      const json = (await res.json()) as NotificationsPayload & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Could not load notifications");
      return json;
    },
  });

  // Live updates via Supabase Realtime
  React.useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, queryKey, userId]);

  const markReadMutation = useMutation({
    mutationFn: async (payload: { id?: string; markAll?: boolean }) => {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "Could not update notification");
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const items = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
          data-testid="notifications-bell"
          className="border-slv-glass-border-inner text-slv-text focus-visible:outline-slv-indigo relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border bg-white/95 shadow-[0_2px_8px_rgba(56,65,130,0.05)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              data-testid="notifications-unread-badge"
              className="bg-slv-indigo absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white shadow-sm"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between gap-2 border-b border-[#e8ebf8] px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-slv-text text-sm font-bold">Notifications</h3>
            {unreadCount > 0 ? <StatusBadge status={`${unreadCount} new`} tone="indigo" /> : null}
          </div>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={markReadMutation.isPending}
              onClick={() => markReadMutation.mutate({ markAll: true })}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          ) : null}
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="text-slv-text-muted px-3 py-6 text-center text-sm">
              No notifications yet. Alerts for new leads and assigned visits will appear here.
            </p>
          ) : (
            <ul className="space-y-1">
              {items.map((n) => {
                const target = resolveNotificationHref(n);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.is_read) {
                          markReadMutation.mutate({ id: n.id });
                        }
                        if (target) {
                          setOpen(false);
                          router.push(buildHref(target));
                        }
                      }}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-2.5 rounded-[12px] px-3 py-2.5 text-left transition-colors hover:bg-[#eef0fb]/80",
                        !n.is_read ? "bg-[#eef0fb]/60" : "bg-transparent",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          n.is_read ? "bg-transparent" : "bg-slv-indigo",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-slv-text truncate text-xs font-semibold">{n.title}</p>
                          <span className="text-slv-text-muted shrink-0 text-[11px]">
                            {formatKolkataRelative(n.created_at)}
                          </span>
                        </div>
                        {n.body ? (
                          <p className="text-slv-text-muted mt-0.5 line-clamp-2 text-xs">
                            {n.body}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
