import { MatchingView } from "@/components/matching/matching-view";

export default async function MatchingPage({
  searchParams,
}: {
  searchParams: Promise<{ lead_id?: string }>;
}) {
  const params = await searchParams;
  return <MatchingView initialLeadId={params.lead_id} />;
}
