import * as React from "react";
import { BrandMark } from "@/components/shell/sidebar";
import { GlassCard } from "@/components/ui/glass-card";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="slv-glass-frame w-full max-w-[460px] rounded-[28px] p-4 sm:p-6">
        <GlassCard className="p-6 sm:p-8">
          <div className="mb-6 flex justify-center">
            <BrandMark />
          </div>
          <div className="mb-6 text-center">
            <h1 className="text-slv-text text-2xl font-bold tracking-tight">{title}</h1>
            {subtitle ? (
              <p className="text-slv-text-muted mt-1.5 text-sm leading-relaxed">{subtitle}</p>
            ) : null}
          </div>
          {children}
        </GlassCard>
      </div>
    </div>
  );
}
