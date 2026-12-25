"use client";

import * as React from "react";

export function PublicViewTracker({ propertyId }: { propertyId: string }) {
  React.useEffect(() => {
    void fetch(`/api/public/properties/${propertyId}/view`, { method: "POST" }).catch(() => {
      // Ignore view-counter errors on public page
    });
  }, [propertyId]);

  return null;
}
