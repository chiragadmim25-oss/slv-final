import { Mail, MapPin, Phone } from "lucide-react";
import { getPublicCompany } from "@/lib/public-data";
import { PublicShell } from "@/components/public/public-shell";
import { EnquiryForm } from "@/components/public/enquiry-form";

export const dynamic = "force-dynamic";

export default async function PublicContactPage() {
  const company = await getPublicCompany();

  return (
    <PublicShell company={company}>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4 rounded-[24px] border border-white/80 bg-white/80 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-[#1B2540] sm:text-3xl">Contact {company.companyName}</h1>
          <p className="text-sm leading-relaxed text-[#4A5578]">
            Looking to buy, rent, or sell in {company.city}? Reach out to our advisors for curated
            recommendations and accompanied site visits.
          </p>

          <div className="space-y-3 pt-2 text-sm text-[#1B2540]">
            <p className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-[#4A4AE0]" aria-hidden="true" />
              {company.city}, Karnataka
            </p>
            {company.phone ? (
              <p className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-[#4A4AE0]" aria-hidden="true" />
                {company.phone}
              </p>
            ) : null}
            {company.contactEmail ? (
              <p className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#4A4AE0]" aria-hidden="true" />
                {company.contactEmail}
              </p>
            ) : null}
          </div>
        </div>

        <div className="rounded-[24px] border border-white/80 bg-white/90 p-6 sm:p-8">
          <h2 className="mb-1 text-lg font-bold text-[#1B2540]">Send us a message</h2>
          <p className="mb-4 text-xs text-[#4A5578]">
            We respond promptly during business hours (IST).
          </p>
          <EnquiryForm />
        </div>
      </div>
    </PublicShell>
  );
}
