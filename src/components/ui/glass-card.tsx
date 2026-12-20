import * as React from "react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "inner";
}

export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  ({ className, variant = "default", ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        variant === "inner" ? "slv-glass-inner" : "slv-glass-card",
        "text-slv-text",
        className,
      )}
      {...props}
    />
  ),
);
GlassCard.displayName = "GlassCard";
