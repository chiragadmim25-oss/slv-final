import Link from "next/link";
import { Building2, MapPin } from "lucide-react";
import { getPublicCompany, getPublicProperties } from "@/lib/public-data";
import { PublicShell } from "@/components/public/public-shell";
import { formatInr } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PublicListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; listingType?: string; propertyType?: string }>;
}) {
  const sp = await searchParams;
  const [company, properties] = await Promise.all([
    getPublicCompany(),
    getPublicProperties({
      q: sp.q,
      listingType: sp.listingType,
      propertyType: sp.propertyType,
    }),
  ]);

  return (
    <PublicShell company={company}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1B2540] sm:text-3xl">
            Verified properties in {company.city}
          </h1>
          <p className="mt-1 text-sm text-[#4A5578]">
            {properties.length} live listing{properties.length === 1 ? "" : "s"}
          </p>
        </div>

        <form
          method="GET"
          action="/listings"
          className="grid gap-3 rounded-[18px] border border-white/80 bg-white/80 p-4 sm:grid-cols-4"
        >
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            aria-label="Search locality or title"
            placeholder="Search locality or title..."
            className="h-10 rounded-[12px] border border-[#d9def4] bg-white px-3 text-sm text-[#1B2540] outline-none focus:border-[#4A4AE0]"
          />
          <select
            name="listingType"
            defaultValue={sp.listingType ?? ""}
            aria-label="Filter by listing type"
            className="h-10 rounded-[12px] border border-[#d9def4] bg-white px-3 text-sm text-[#1B2540] outline-none focus:border-[#4A4AE0]"
          >
            <option value="">All (Buy &amp; Rent)</option>
            <option value="sale">For sale</option>
            <option value="rent">For rent</option>
          </select>
          <select
            name="propertyType"
            defaultValue={sp.propertyType ?? ""}
            aria-label="Filter by property type"
            className="h-10 rounded-[12px] border border-[#d9def4] bg-white px-3 text-sm text-[#1B2540] outline-none focus:border-[#4A4AE0]"
          >
            <option value="">All property types</option>
            <option value="apartment">Apartment</option>
            <option value="villa">Villa</option>
            <option value="house">House</option>
            <option value="plot">Plot</option>
            <option value="commercial">Commercial</option>
          </select>
          <button
            type="submit"
            className="h-10 cursor-pointer rounded-[12px] bg-[#4A4AE0] px-4 text-sm font-semibold text-white hover:bg-[#3f3fd0]"
          >
            Filter
          </button>
        </form>

        {properties.length === 0 ? (
          <div className="rounded-[20px] border border-white/80 bg-white/75 p-10 text-center text-sm text-[#4A5578]">
            No active listings match those filters right now.{" "}
            <Link href="/contact" className="font-semibold text-[#4A4AE0] hover:underline">
              Contact us
            </Link>{" "}
            for off-market options.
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
                    <span className="text-[#4A5578] capitalize">
                      {p.bhk ? `${p.bhk} BHK ` : ""}
                      {p.property_type}
                    </span>
                  </div>
                  <h2 className="truncate text-base font-bold text-[#1B2540]">{p.title}</h2>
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
      </div>
    </PublicShell>
  );
}
