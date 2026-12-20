"use client";

import { Toaster as Sonner, toast } from "sonner";

function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[16px] !border !border-white/85 !bg-white/95 !text-slv-text !shadow-[0_14px_34px_rgba(42,50,110,0.16)] !backdrop-blur-xl",
          description: "!text-slv-text-muted",
          actionButton: "!bg-slv-indigo !text-white !rounded-[10px]",
          cancelButton: "!bg-muted !text-slv-text !rounded-[10px]",
        },
      }}
    />
  );
}

export { Toaster, toast };
