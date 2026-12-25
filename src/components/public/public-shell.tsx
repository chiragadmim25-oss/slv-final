import * as React from "react";
import Link from "next/link";
import type { PublicCompanyInfo } from "@/lib/public-data";

export function PublicShell({
  company,
  children,
}: {
  company: PublicCompanyInfo;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#ede9fe_0%,#eef2ff_42%,#f8fafc_100%)] text-[#1B2540]">
      <header className="sticky top-0 z-30 border-b border-white/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            {company.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={company.logoUrl}
                alt={company.companyName}
                className="h-9 w-9 rounded-[10px] object-contain"
              />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#1B2540] text-xs font-bold text-white">
                SLV
              </span>
            )}
            <div>
              <p className="text-sm leading-tight font-bold text-[#1B2540]">{company.companyName}</p>
              <p className="text-[11px] font-medium text-[#4A5578]">{company.city} Real Estate</p>
            </div>
          </Link>

          <nav aria-label="Public navigation" className="flex flex-wrap items-center gap-2 sm:gap-4">
            <Link
              href="/listings"
              className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-[#1B2540] hover:bg-[#eef0fb]"
            >
              Listings
            </Link>
            <Link
              href="/list-property"
              className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-[#1B2540] hover:bg-[#eef0fb]"
            >
              List your property
            </Link>
            <Link
              href="/contact"
              className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-[#1B2540] hover:bg-[#eef0fb]"
            >
              Contact
            </Link>
            <Link
              href="/login"
              className="rounded-full bg-[#4A4AE0] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#3f3fd0]"
            >
              Staff sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>

      <footer className="mt-12 border-t border-[#e5e8f7] bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#4A5578] sm:px-6">
          <p>
            {company.companyName} · {company.city}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {company.phone ? <span>{company.phone}</span> : null}
            {company.contactEmail ? <span>{company.contactEmail}</span> : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
