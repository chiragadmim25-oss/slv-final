import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        green: "border-status-green-border bg-status-green-bg text-status-green-text",
        amber: "border-status-amber-border bg-status-amber-bg text-status-amber-text",
        red: "border-status-red-border bg-status-red-bg text-status-red-text",
        indigo: "border-status-indigo-border bg-status-indigo-bg text-status-indigo-text",
      },
    },
    defaultVariants: {
      variant: "indigo",
    },
  },
);

export type StatusTone = "green" | "amber" | "red" | "indigo";

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

const STATUS_TONE_MAP: Record<string, StatusTone> = {
  // Green
  active: "green",
  confirmed: "green",
  verified: "green",
  approved: "green",
  present: "green",
  received: "green",
  completed: "green",
  closed: "green",
  won: "green",
  listed: "green",
  referral: "green",
  whatsapp: "green",
  "budget fit": "green",
  "area fit": "green",
  "site visit": "green",
  // Amber
  pending: "amber",
  "on leave": "amber",
  "walk-in": "amber",
  "walk in": "amber",
  contacted: "amber",
  "top of budget": "amber",
  "area nearby": "amber",
  negotiation: "amber",
  users: "amber",
  warning: "amber",
  expiring: "amber",
  // Red
  rejected: "red",
  cancelled: "red",
  canceled: "red",
  missing: "red",
  rented: "red",
  sold: "red",
  lost: "red",
  expired: "red",
  inactive: "red",
  error: "red",
  settings: "red",
  // Indigo
  "in review": "indigo",
  "in_review": "indigo",
  invited: "indigo",
  new: "indigo",
  website: "indigo",
  properties: "indigo",
  leads: "indigo",
  appointments: "indigo",
  draft: "indigo",
  info: "indigo",
};

export function resolveStatusTone(status: string): StatusTone {
  const normalized = status.trim().toLowerCase().replaceAll("_", " ");
  if (normalized in STATUS_TONE_MAP) {
    return STATUS_TONE_MAP[normalized] as StatusTone;
  }
  if (
    normalized.includes("active") ||
    normalized.includes("confirm") ||
    normalized.includes("verif") ||
    normalized.includes("approv") ||
    normalized.includes("receiv") ||
    normalized.includes("complet") ||
    normalized.includes("present")
  ) {
    return "green";
  }
  if (
    normalized.includes("pend") ||
    normalized.includes("leave") ||
    normalized.includes("warn") ||
    normalized.includes("expir") ||
    normalized.includes("negotiat")
  ) {
    return "amber";
  }
  if (
    normalized.includes("reject") ||
    normalized.includes("cancel") ||
    normalized.includes("miss") ||
    normalized.includes("fail") ||
    normalized.includes("error") ||
    normalized.includes("rented") ||
    normalized.includes("lost")
  ) {
    return "red";
  }
  return "indigo";
}

export interface StatusBadgeProps extends Omit<BadgeProps, "variant"> {
  status: string;
  tone?: StatusTone;
}

function StatusBadge({ status, tone, children, ...props }: StatusBadgeProps) {
  return (
    <Badge variant={tone ?? resolveStatusTone(status)} {...props}>
      {children ?? status}
    </Badge>
  );
}

export { Badge, StatusBadge, badgeVariants };
