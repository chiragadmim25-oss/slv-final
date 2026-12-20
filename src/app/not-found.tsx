import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <EmptyState
      title="Page not found"
      description="The route you requested does not exist in the SLV Properties admin shell."
      action={
        <Button asChild>
          <Link href="/dashboard?range=30">Go to Dashboard</Link>
        </Button>
      }
    />
  );
}
