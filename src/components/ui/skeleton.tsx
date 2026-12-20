import * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-[12px] bg-[#d8ddf3]/80", className)}
      {...props}
    />
  );
}

export { Skeleton };
