import { z } from "zod";

export const listingType = z.enum(["sale", "rent"]);
export const propertyType = z.enum(["apartment", "villa", "house", "plot", "commercial"]);
export const propertyStatus = z.enum([
  "draft", "pending_verification", "in_review", "active", "on_hold", "sold", "rented",
]);

/** Body for creating a property. Status is always "draft": publishing goes through verification. */
export const createPropertySchema = z
  .object({
    title: z.string().trim().min(5).max(140),
    listing_type: listingType,
    property_type: propertyType,
    bhk: z.number().int().min(1).max(20).nullish(),
    price: z.number().positive().max(10_000_000_000),
    area_sqft: z.number().positive().nullish(),
    locality: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(60).default("Bangalore"),
    address: z.string().trim().max(300).optional(),
    description: z.string().trim().max(5000).optional(),
    amenities: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
    possession: z.enum(["ready", "under_construction"]).nullish(),
    owner_id: z.string().uuid().nullish(),
    assigned_to: z.string().uuid().nullish(),
  })
  .refine((v) => !(v.property_type === "plot" && v.bhk), {
    message: "Plots cannot have a BHK count",
    path: ["bhk"],
  });

/** Query string for the Properties screen: search, filters and paging. */
export const listPropertiesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: propertyStatus.optional(),
  listing_type: listingType.optional(),
  property_type: propertyType.optional(),
  locality: z.string().trim().max(80).optional(),
  min_price: z.coerce.number().nonnegative().optional(),
  max_price: z.coerce.number().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
