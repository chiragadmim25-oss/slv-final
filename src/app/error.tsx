"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Something went wrong"
      description="An unexpected error occurred while rendering this screen. Please try again."
      onRetry={reset}
    />
  );
}
