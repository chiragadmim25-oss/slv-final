import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slv-indigo disabled:pointer-events-none disabled:opacity-55 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-slv-indigo text-white shadow-[0_8px_20px_rgba(74,74,224,0.24)] hover:bg-slv-indigo-hover active:scale-[0.99]",
        secondary:
          "border border-slv-glass-border-inner bg-white/90 text-slv-text shadow-[0_2px_8px_rgba(56,65,130,0.06)] hover:bg-white",
        outline:
          "border border-slv-glass-border-inner bg-white/60 text-slv-text hover:bg-white/90",
        ghost: "text-slv-text hover:bg-white/65",
        destructive:
          "bg-[#b42323] text-white shadow-[0_6px_16px_rgba(180,35,35,0.22)] hover:bg-[#991b1b]",
        link: "text-slv-indigo-ink underline-offset-4 hover:underline h-auto p-0 font-semibold",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-[10px] px-3 text-xs",
        lg: "h-11 rounded-[14px] px-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...(!asChild ? { type: type ?? "button" } : {})}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
