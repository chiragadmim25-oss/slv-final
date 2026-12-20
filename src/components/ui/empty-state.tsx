import * as React from "react";
import { Inbox } from "lucide-react";
import { GlassCard } from "@/components/ui/glass-card";
import { cn } from "@/lib/utils";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  badge,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <GlassCard
      className={cn(
        "flex flex-col items-center justify-center px-6 py-14 text-center sm:px-10 sm:py-16",
        className,
      )}
      {...props}
    >
      <div className="bg-status-indigo-bg text-slv-indigo mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] border border-white/80 shadow-[0_6px_18px_rgba(74,74,224,0.12)]">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      {badge ? <div className="mb-3">{badge}</div> : null}
      <h2 className="text-slv-text text-lg font-bold tracking-tight">{title}</h2>
      <p className="text-slv-text-muted mt-2 max-w-md text-sm leading-relaxed">{description}</p>
      {action ? <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{action}</div> : null}
    </GlassCard>
  );
}
