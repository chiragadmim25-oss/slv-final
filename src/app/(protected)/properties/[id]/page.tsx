import { PropertyDetailView } from "@/components/properties/property-detail-view";

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PropertyDetailView propertyId={id} />;
}
