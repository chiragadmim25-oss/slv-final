import type { ListingType, PropertyStatus, PropertyType } from "@/lib/database.types";

const IST_DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_DATETIME_FORMAT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function trimTrailingZero(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Formats INR amounts using Indian Lakh / Crore conventions:
 * - >= 1 Cr -> ₹1.8 Cr
 * - >= 1 L  -> ₹85 L
 * - >= 1 K  -> ₹45 K (with " / mo" when listingType === "rent")
 */
export function formatInr(amount: number, listingType?: ListingType): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  let formatted: string;

  if (abs >= 10_000_000) {
    formatted = `${sign}₹${trimTrailingZero(abs / 10_000_000)} Cr`;
  } else if (abs >= 100_000) {
    formatted = `${sign}₹${trimTrailingZero(abs / 100_000)} L`;
  } else if (abs >= 1_000) {
    formatted = `${sign}₹${trimTrailingZero(abs / 1_000)} K`;
  } else {
    formatted = `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
  }

  return listingType === "rent" ? `${formatted} / mo` : formatted;
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) {
    return `${trimTrailingZero(views / 1_000_000)}M`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(views);
}

export function formatIstDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return IST_DATE_FORMAT.format(date);
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return IST_DATETIME_FORMAT.format(date);
}

const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  draft: "Draft",
  pending_verification: "Pending",
  in_review: "In review",
  active: "Active",
  on_hold: "On hold",
  sold: "Sold",
  rented: "Rented",
  rejected: "Rejected",
};

export function formatPropertyStatus(status: PropertyStatus): string {
  return PROPERTY_STATUS_LABELS[status] ?? status;
}

const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  apartment: "Apartment",
  villa: "Villa",
  house: "House",
  plot: "Plot",
  commercial: "Commercial",
};

export function formatPropertyType(type: PropertyType): string {
  return PROPERTY_TYPE_LABELS[type] ?? type;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return raw.trim();
}

export function formatLeadStage(stage: string): string {
  switch (stage) {
    case "new":
      return "New";
    case "contacted":
      return "Contacted";
    case "site_visit":
      return "Site visit";
    case "negotiation":
      return "Negotiation";
    case "closed_won":
      return "Closed won";
    case "closed_lost":
      return "Closed lost";
    default:
      return stage;
  }
}

export function formatLeadSource(source: string): string {
  switch (source) {
    case "website":
      return "Website";
    case "whatsapp":
      return "WhatsApp";
    case "referral":
      return "Referral";
    case "walk_in":
      return "Walk-in";
    default:
      return "Other";
  }
}

export function formatAppointmentStatus(status: string): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case "no_show":
      return "No-show";
    default:
      return status;
  }
}

export function formatMatchReason(reason: string): string {
  switch (reason) {
    case "budget_fit":
      return "Budget fit";
    case "slightly_over_budget":
      return "Top of budget";
    case "area_fit":
      return "Area fit";
    case "area_nearby":
      return "Area nearby";
    case "type_fit":
      return "Type fit";
    case "bhk_fit":
      return "BHK fit";
    case "possession_fit":
      return "Possession fit";
    default:
      return reason.replaceAll("_", " ");
  }
}

export function formatIstTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}


