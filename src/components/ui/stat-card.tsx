import * as React from "react";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusBadge, type StatusTone } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  helper?: React.ReactNode;
  trendLabel?: string;
  trendTone?: StatusTone;
  footer?: React.ReactNode;
}

export function StatCard({
  label,
  value,
  helper,
  trendLabel,
  trendTone = "green",
  footer,
  className,
  ...props
}: StatCardProps) {
  return (
    <GlassCard className={cn("flex flex-col justify-between p-5", className)} {...props}>
      <div>
        <p className="text-slv-text-muted text-sm font-medium">{label}</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
          <span className="text-slv-text text-[28px] leading-none font-bold tracking-tight tabular-nums">
            {value}
          </span>
          {trendLabel ? <StatusBadge status={trendLabel} tone={trendTone} /> : null}
        </div>
        {helper ? <p className="text-slv-text-muted mt-2 text-xs">{helper}</p> : null}
      </div>
      {footer ? <div className="mt-4">{footer}</div> : null}
    </GlassCard>
  );
}
