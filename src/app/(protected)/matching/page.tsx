import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { MatchingView } from "@/components/matching/matching-view";

export default async function MatchingPage({
  searchParams,
}: {
  searchParams: Promise<{ lead_id?: string }>;
}) {
  const params = await searchParams;
  return (
    <ModuleAccessGuard module="matching" pageTitle="Matching AI">
      <MatchingView initialLeadId={params.lead_id} />
    </ModuleAccessGuard>
  );
}
