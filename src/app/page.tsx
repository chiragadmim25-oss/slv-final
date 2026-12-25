import Link from "next/link";
import { Building2, MapPin } from "lucide-react";
import { getPublicCompany, getPublicProperties } from "@/lib/public-data";
import { PublicShell } from "@/components/public/public-shell";
import { EnquiryForm } from "@/components/public/enquiry-form";
import { formatInr } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PublicHomePage() {
  const [company, properties] = await Promise.all([
    getPublicCompany(),
    getPublicProperties({ limit: 6 }),
  ]);

  return (
    <PublicShell company={company}>
      <section className="grid gap-8 rounded-[24px] border border-white/80 bg-white/75 p-6 shadow-[0_12px_36px_rgba(40,48,108,0.08)] backdrop-blur-md sm:p-8 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col justify-center gap-4">
          <span className="w-fit rounded-full bg-[#eef0fb] px-3 py-1 text-xs font-semibold text-[#4A4AE0]">
            Verified Bangalore Properties
          </span>
          <h1 className="text-3xl leading-tight font-bold tracking-tight text-[#1B2540] sm:text-4xl">
            Find your next home or investment in {company.city}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[#4A5578] sm:text-base">
            Explore verified apartments, villas, independent houses, plots, and commercial spaces
            across Yelahanka, Jakkur, Hebbal, Indiranagar, and Whitefield.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/listings"
              className="rounded-[12px] bg-[#4A4AE0] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#3f3fd0]"
            >
              Browse listings
            </Link>
            <Link
              href="/list-property"
              className="rounded-[12px] border border-[#d9def4] bg-white px-5 py-2.5 text-sm font-semibold text-[#1B2540] hover:bg-[#eef0fb]"
            >
              List your property
            </Link>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#e5e8f7] bg-white/95 p-5 shadow-xs">
          <h2 className="mb-1 text-base font-bold text-[#1B2540]">Quick enquiry</h2>
          <p className="mb-4 text-xs text-[#4A5578]">
            Share your requirement and our advisor will call you back.
          </p>
          <EnquiryForm />
        </div>
      </section>

      <section className="mt-10 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#1B2540]">Featured properties</h2>
          <Link href="/listings" className="text-sm font-semibold text-[#4A4AE0] hover:underline">
            View all listings
          </Link>
        </div>

        {properties.length === 0 ? (
          <div className="rounded-[20px] border border-white/80 bg-white/75 p-10 text-center text-sm text-[#4A5578]">
            New verified listings are being published soon. Submit an enquiry above to get early
            access.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((p) => (
              <Link
                key={p.id}
                href={`/listings/${p.id}`}
                className="group overflow-hidden rounded-[20px] border border-white/80 bg-white/85 shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="flex h-44 w-full items-center justify-center overflow-hidden bg-[#dfe4fb]/70">
                  {p.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.cover_url}
                      alt={p.title}
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                    />
                  ) : (
                    <Building2 className="h-9 w-9 text-[#4A5578]" aria-hidden="true" />
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="rounded-full bg-[#eef0fb] px-2.5 py-0.5 font-semibold text-[#4A4AE0] capitalize">
                      {p.listing_type === "rent" ? "For rent" : "For sale"}
                    </span>
                    <span className="text-[#4A5578] capitalize">{p.property_type}</span>
                  </div>
                  <h3 className="truncate text-base font-bold text-[#1B2540]">{p.title}</h3>
                  <p className="flex items-center gap-1 text-xs text-[#4A5578]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {p.locality}, {p.city}
                  </p>
                  <p className="pt-1 text-base font-bold text-[#1B2540]">
                    {formatInr(p.price, p.listing_type)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </PublicShell>
  );
}
