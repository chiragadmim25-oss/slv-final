import { getPublicCompany } from "@/lib/public-data";
import { PublicShell } from "@/components/public/public-shell";
import { ListPropertyForm } from "@/components/public/list-property-form";

export const dynamic = "force-dynamic";

export default async function PublicListPropertyPage() {
  const company = await getPublicCompany();

  return (
    <PublicShell company={company}>
      <div className="mx-auto max-w-2xl space-y-5 rounded-[24px] border border-white/80 bg-white/85 p-6 shadow-xs sm:p-8">
        <div>
          <h1 className="text-2xl font-bold text-[#1B2540] sm:text-3xl">List your property</h1>
          <p className="mt-1 text-sm text-[#4A5578]">
            Share your property details and our {company.city} team will verify documents and
            publish it to qualified buyers and tenants.
          </p>
        </div>
        <ListPropertyForm />
      </div>
    </PublicShell>
  );
}
