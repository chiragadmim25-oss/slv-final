import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, MapPin } from "lucide-react";
import { getPublicCompany, getPublicPropertyById } from "@/lib/public-data";
import { PublicShell } from "@/components/public/public-shell";
import { EnquiryForm } from "@/components/public/enquiry-form";
import { PublicViewTracker } from "@/components/public/view-tracker";
import { formatInr } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PublicPropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [company, result] = await Promise.all([
    getPublicCompany(),
    getPublicPropertyById(id),
  ]);

  if (!result) notFound();

  const { property, gallery } = result;
  const heroUrl = gallery[0]?.url ?? property.cover_url;

  return (
    <PublicShell company={company}>
      <PublicViewTracker propertyId={property.id} />

      <div className="space-y-6">
        <Link
          href="/listings"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A4AE0] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to listings
        </Link>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-5">
            <div className="overflow-hidden rounded-[22px] border border-white/80 bg-white/85">
              <div className="flex h-72 w-full items-center justify-center bg-[#dfe4fb]/70 sm:h-96">
                {heroUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={heroUrl}
                    alt={property.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-12 w-12 text-[#4A5578]" aria-hidden="true" />
                )}
              </div>

              {gallery.length > 1 ? (
                <div className="grid grid-cols-4 gap-2 p-3">
                  {gallery.slice(1, 5).map((img, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={img.url}
                      alt={`${property.title} photo ${i + 2}`}
                      className="h-20 w-full rounded-[10px] object-cover"
                    />
                  ))}
                </div>
              ) : null}
            </div>

            <div className="space-y-4 rounded-[22px] border border-white/80 bg-white/85 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-[#eef0fb] px-3 py-1 text-xs font-semibold text-[#4A4AE0] capitalize">
                    {property.listing_type === "rent" ? "For rent" : "For sale"} ·{" "}
                    {property.property_type}
                  </span>
                  <h1 className="mt-2 text-2xl font-bold text-[#1B2540]">{property.title}</h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-[#4A5578]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    {property.locality}, {property.city}
                  </p>
                </div>
                <p className="text-2xl font-bold text-[#1B2540]">
                  {formatInr(property.price, property.listing_type)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-y border-[#eef0fb] py-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#4A5578]">Configuration</p>
                  <p className="font-semibold text-[#1B2540]">
                    {property.bhk ? `${property.bhk} BHK` : property.property_type}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4A5578]">Built-up / Plot area</p>
                  <p className="font-semibold text-[#1B2540]">
                    {property.area_sqft ? `${property.area_sqft} sq.ft` : "On request"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4A5578]">Possession</p>
                  <p className="font-semibold text-[#1B2540] capitalize">
                    {property.possession ? property.possession.replace(/_/g, " ") : "Ready"}
                  </p>
                </div>
              </div>

              {property.description ? (
                <div>
                  <h2 className="text-sm font-bold text-[#1B2540]">About this property</h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#4A5578]">
                    {property.description}
                  </p>
                </div>
              ) : null}

              {property.amenities.length > 0 ? (
                <div>
                  <h2 className="text-sm font-bold text-[#1B2540]">Amenities</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {property.amenities.map((a) => (
                      <span
                        key={a}
                        className="rounded-full border border-[#e5e8f7] bg-white px-3 py-1 text-xs font-medium text-[#1B2540]"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <aside className="h-fit rounded-[22px] border border-white/80 bg-white/90 p-5 shadow-xs">
            <h2 className="text-base font-bold text-[#1B2540]">Enquire about this property</h2>
            <p className="mt-1 mb-4 text-xs text-[#4A5578]">
              Schedule a site visit or request verified floor plans.
            </p>
            <EnquiryForm propertyId={property.id} propertyTitle={property.title} />
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
