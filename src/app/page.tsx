import { redirect } from "next/navigation";
import { parseDateRange } from "@/lib/date-range";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const params = await searchParams;
  const range = parseDateRange(params.range);
  redirect(`/dashboard?range=${range}`);
}
