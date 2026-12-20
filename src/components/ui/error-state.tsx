import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { cn } from "@/lib/utils";

export interface ErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = "Something went wrong",
  description = "We could not load this section right now. Please try again.",
  onRetry,
  retryLabel = "Try again",
  className,
  ...props
}: ErrorStateProps) {
  return (
    <GlassCard
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center px-6 py-12 text-center sm:px-10",
        className,
      )}
      {...props}
    >
      <div className="bg-status-red-bg text-status-red-text mb-4 flex h-12 w-12 items-center justify-center rounded-[16px] border border-white/80">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-slv-text text-lg font-bold tracking-tight">{title}</h2>
      <p className="text-slv-text-muted mt-2 max-w-md text-sm leading-relaxed">{description}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} className="mt-5">
          {retryLabel}
        </Button>
      ) : null}
    </GlassCard>
  );
}
