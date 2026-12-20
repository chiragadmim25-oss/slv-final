import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "border-slv-glass-border-inner text-slv-text placeholder:text-slv-text-muted/80 focus-visible:border-slv-indigo focus-visible:ring-slv-indigo/25 flex h-10 w-full rounded-[12px] border bg-white/92 px-3.5 py-2 text-sm shadow-[0_2px_8px_rgba(56,65,130,0.04)] transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
