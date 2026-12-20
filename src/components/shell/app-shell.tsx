"use client";

import * as React from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <div className="min-h-dvh p-2.5 sm:p-4 lg:p-6">
      <a
        href="#main-content"
        className="bg-slv-indigo sr-only fixed top-4 left-4 z-[60] rounded-[10px] px-4 py-2 text-sm font-semibold text-white shadow-lg focus:not-sr-only"
      >
        Skip to main content
      </a>

      <div className="slv-glass-frame mx-auto flex min-h-[calc(100dvh-1.25rem)] max-w-[1440px] gap-4 rounded-[24px] p-3 sm:min-h-[calc(100dvh-2rem)] sm:rounded-[28px] sm:p-4 lg:min-h-[calc(100dvh-3rem)] lg:gap-5 lg:p-5">
        {/* Desktop Sidebar (>= 1000px) */}
        <aside
          aria-label="Sidebar"
          className="slv-glass-card hidden w-[232px] shrink-0 flex-col p-3.5 min-[1000px]:flex"
        >
          <Sidebar />
        </aside>

        {/* Mobile / Tablet Drawer (< 1000px) */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="w-[272px] p-4 min-[1000px]:hidden">
            <SheetTitle className="sr-only">Navigation menu</SheetTitle>
            <SheetDescription className="sr-only">
              Navigate between workspace and administration sections.
            </SheetDescription>
            <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* Main area */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 lg:gap-5">
          <Topbar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
