import { GlassCard } from "@/components/ui/glass-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading page">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <GlassCard className="flex flex-col items-center gap-4 px-6 py-16">
        <Skeleton className="h-14 w-14 rounded-[18px]" />
        <Skeleton className="h-6 w-60" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </GlassCard>
    </div>
  );
}
