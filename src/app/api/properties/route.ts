import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fail, requireUser } from "@/lib/http";
import { createPropertySchema, listPropertiesSchema } from "@/lib/validators/property";

function getPriceBounds(
  band: string,
  minPrice?: number,
  maxPrice?: number,
): { min?: number; max?: number } {
  if (minPrice !== undefined || maxPrice !== undefined) {
    return { min: minPrice, max: maxPrice };
  }
  switch (band) {
    case "under_50l":
      return { max: 5_000_000 };
    case "50l_1cr":
      return { min: 5_000_000, max: 10_000_000 };
    case "1cr_2cr":
      return { min: 10_000_000, max: 20_000_000 };
    case "above_2cr":
      return { min: 20_000_000 };
    default:
      return {};
  }
}

function getCurrentYearStartIso(): string {
  const istNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  );
  return new Date(Date.UTC(istNow.getFullYear(), 0, 1, -5, -30, 0)).toISOString();
}

/** GET /api/properties: counters, localities, and filtered/sorted/paginated listings. */
export async function GET(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const f = listPropertiesSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
    const from = (f.page - 1) * f.page_size;
    const { min, max } = getPriceBounds(f.price_band, f.min_price, f.max_price);

    let query = sb
      .from("properties")
      .select(
        "id,title,listing_type,property_type,bhk,price,area_sqft,locality,city,possession,status,view_count,published_at,sold_at,created_at,owner:customers!owner_id(id,full_name)",
        { count: "exact" },
      )
      .order(f.sort_by, { ascending: f.sort_dir === "asc" })
      .range(from, from + f.page_size - 1);

    if (f.q) {
      const safeQ = f.q.replace(/[%_,]/g, " ").trim();
      if (safeQ) {
        query = query.or(`title.ilike.%${safeQ}%,locality.ilike.%${safeQ}%,address.ilike.%${safeQ}%`);
      }
    }

    if (f.status) {
      query = query.eq("status", f.status);
    } else if (f.tab === "active") {
      query = query.eq("status", "active");
    } else if (f.tab === "pending") {
      query = query.in("status", ["draft", "pending_verification", "in_review"]);
    } else if (f.tab === "closed") {
      query = query.in("status", ["sold", "rented"]);
    }

    if (f.listing_type) query = query.eq("listing_type", f.listing_type);
    if (f.property_type) query = query.eq("property_type", f.property_type);
    if (f.locality) query = query.eq("locality", f.locality);
    if (min !== undefined) query = query.gte("price", min);
    if (max !== undefined) query = query.lte("price", max);

    const yearStart = getCurrentYearStartIso();

    const [
      listResult,
      totalCountRes,
      activeCountRes,
      pendingCountRes,
      soldOrRentedRes,
      localityRes,
    ] = await Promise.all([
      query,
      sb.from("properties").select("id", { count: "exact", head: true }),
      sb.from("properties").select("id", { count: "exact", head: true }).eq("status", "active"),
      sb
        .from("properties")
        .select("id", { count: "exact", head: true })
        .in("status", ["draft", "pending_verification", "in_review"]),
      sb
        .from("properties")
        .select("id", { count: "exact", head: true })
        .in("status", ["sold", "rented"])
        .gte("sold_at", yearStart),
      sb.from("properties").select("locality").order("locality", { ascending: true }),
    ]);

    if (listResult.error) throw listResult.error;

    const localities = Array.from(
      new Set((localityRes.data ?? []).map((row) => row.locality).filter(Boolean)),
    );

    return NextResponse.json({
      data: listResult.data ?? [],
      total: listResult.count ?? 0,
      page: f.page,
      page_size: f.page_size,
      counters: {
        total: totalCountRes.count ?? 0,
        active: activeCountRes.count ?? 0,
        pending: pendingCountRes.count ?? 0,
        sold_or_rented: soldOrRentedRes.count ?? 0,
      },
      localities,
    });
  } catch (e) {
    return fail(e);
  }
}

/** POST /api/properties: creates a draft listing. DB triggers seed required documents. */
export async function POST(req: NextRequest) {
  try {
    const sb = await createClient();
    const auth = await requireUser(sb);
    if ("response" in auth) return auth.response;

    const body = createPropertySchema.parse(await req.json());
    const { data, error } = await sb
      .from("properties")
      .insert({
        ...body,
        status: "draft",
        created_by: auth.user.id,
      })
      .select("id,title,status,property_type,locality")
      .single();

    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
