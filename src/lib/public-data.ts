import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PublicCompanyInfo {
  companyName: string;
  city: string;
  contactEmail: string;
  phone: string;
  logoUrl: string | null;
}

export interface PublicPropertySummary {
  id: string;
  title: string;
  listing_type: "sale" | "rent";
  property_type: "apartment" | "villa" | "house" | "plot" | "commercial";
  bhk: number | null;
  price: number;
  area_sqft: number | null;
  locality: string;
  city: string;
  description: string | null;
  amenities: string[];
  possession: string | null;
  published_at: string | null;
  cover_url: string | null;
}

export async function getPublicCompany(): Promise<PublicCompanyInfo> {
  const sb = createPublicClient();
  if (!sb) {
    return {
      companyName: "SLV Properties",
      city: "Bangalore",
      contactEmail: "",
      phone: "",
      logoUrl: null,
    };
  }
  const { data } = await sb.from("public_company").select("key, value");

  const map = new Map<string, unknown>();
  for (const row of data ?? []) {
    if (row.key) map.set(row.key, row.value);
  }

  const logoPath = typeof map.get("public.logo_path") === "string" ? String(map.get("public.logo_path")) : "";
  const logoUrl = logoPath
    ? sb.storage.from("property-media").getPublicUrl(logoPath).data.publicUrl
    : null;

  return {
    companyName:
      typeof map.get("public.company_name") === "string" && map.get("public.company_name")
        ? String(map.get("public.company_name"))
        : "SLV Properties",
    city:
      typeof map.get("public.city") === "string" && map.get("public.city")
        ? String(map.get("public.city"))
        : "Bangalore",
    contactEmail:
      typeof map.get("public.contact_email") === "string" ? String(map.get("public.contact_email")) : "",
    phone: typeof map.get("public.phone") === "string" ? String(map.get("public.phone")) : "",
    logoUrl,
  };
}

export async function getPublicProperties(filters?: {
  q?: string;
  listingType?: string;
  propertyType?: string;
  locality?: string;
  limit?: number;
}): Promise<PublicPropertySummary[]> {
  const sb = createPublicClient();
  if (!sb) return [];
  let query = sb
    .from("public_properties")
    .select(
      "id, title, listing_type, property_type, bhk, price, area_sqft, locality, city, description, amenities, possession, published_at, cover_path",
    )
    .order("published_at", { ascending: false, nullsFirst: false });

  if (filters?.listingType === "sale" || filters?.listingType === "rent") {
    query = query.eq("listing_type", filters.listingType);
  }
  if (
    filters?.propertyType &&
    ["apartment", "villa", "house", "plot", "commercial"].includes(filters.propertyType)
  ) {
    query = query.eq(
      "property_type",
      filters.propertyType as "apartment" | "villa" | "house" | "plot" | "commercial",
    );
  }
  if (filters?.locality) {
    query = query.ilike("locality", `%${filters.locality}%`);
  }
  if (filters?.q) {
    const term = filters.q.replace(/[%_]/g, "");
    query = query.or(`title.ilike.%${term}%,locality.ilike.%${term}%`);
  }
  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data } = await query;
  return (data ?? [])
    .filter((p) => Boolean(p.id && p.title))
    .map((p) => ({
      id: p.id!,
      title: p.title!,
      listing_type: (p.listing_type === "rent" ? "rent" : "sale") as "sale" | "rent",
      property_type: (p.property_type ?? "apartment") as PublicPropertySummary["property_type"],
      bhk: p.bhk,
      price: Number(p.price ?? 0),
      area_sqft: p.area_sqft,
      locality: p.locality ?? "Bangalore",
      city: p.city ?? "Bangalore",
      description: p.description,
      amenities: Array.isArray(p.amenities) ? p.amenities : [],
      possession: p.possession,
      published_at: p.published_at,
      cover_url: p.cover_path
        ? sb.storage.from("property-media").getPublicUrl(p.cover_path).data.publicUrl
        : null,
    }));
}

export async function getPublicPropertyById(id: string) {
  const sb = createPublicClient();
  if (!sb) return null;
  const [propRes, mediaRes] = await Promise.all([
    sb
      .from("public_properties")
      .select(
        "id, title, listing_type, property_type, bhk, price, area_sqft, locality, city, description, amenities, possession, published_at, cover_path",
      )
      .eq("id", id)
      .maybeSingle(),
    sb
      .from("public_property_media")
      .select("storage_path, kind, sort_order")
      .eq("property_id", id)
      .order("sort_order", { ascending: true }),
  ]);

  if (!propRes.data || !propRes.data.id) return null;
  const p = propRes.data;

  const gallery = (mediaRes.data ?? [])
    .filter((m) => Boolean(m.storage_path))
    .map((m) => ({
      url: sb.storage.from("property-media").getPublicUrl(m.storage_path!).data.publicUrl,
      kind: m.kind ?? "photo",
    }));

  return {
    property: {
      id: p.id!,
      title: p.title ?? "Property",
      listing_type: (p.listing_type === "rent" ? "rent" : "sale") as "sale" | "rent",
      property_type: (p.property_type ?? "apartment") as PublicPropertySummary["property_type"],
      bhk: p.bhk,
      price: Number(p.price ?? 0),
      area_sqft: p.area_sqft,
      locality: p.locality ?? "Bangalore",
      city: p.city ?? "Bangalore",
      description: p.description,
      amenities: Array.isArray(p.amenities) ? p.amenities : [],
      possession: p.possession,
      published_at: p.published_at,
      cover_url: p.cover_path
        ? sb.storage.from("property-media").getPublicUrl(p.cover_path).data.publicUrl
        : null,
    },
    gallery,
  };
}
