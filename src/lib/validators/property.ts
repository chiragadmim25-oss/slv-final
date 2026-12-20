import { z } from "zod";

export const listingTypeSchema = z.enum(["sale", "rent"]);
export const propertyTypeSchema = z.enum(["apartment", "villa", "house", "plot", "commercial"]);
export const possessionStatusSchema = z.enum(["ready", "under_construction"]);
export const propertyStatusSchema = z.enum([
  "draft",
  "pending_verification",
  "in_review",
  "active",
  "on_hold",
  "sold",
  "rented",
  "rejected",
]);

export const PROPERTY_MEDIA_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const PROPERTY_MEDIA_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const createOwnerInlineSchema = z.object({
  full_name: z.string().trim().min(2, "Owner name must be at least 2 characters").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+91\d{10}$/, "Phone must be in +91XXXXXXXXXX format"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
});

export const createPropertyBaseSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(140),
  listing_type: listingTypeSchema,
  property_type: propertyTypeSchema,
  bhk: z.number().int().min(1).max(20).nullish(),
  price: z.number().positive("Price must be greater than 0").max(10_000_000_000),
  area_sqft: z.number().positive("Area must be greater than 0").max(10_000_000).nullish(),
  locality: z.string().trim().min(2, "Locality is required").max(80),
  city: z.string().trim().min(2).max(60).default("Bangalore"),
  address: z.string().trim().max(300).optional(),
  description: z.string().trim().max(5000).optional(),
  amenities: z.array(z.string().trim().min(1).max(40)).max(40).default([]),
  possession: possessionStatusSchema.nullish(),
  owner_id: z.string().uuid("Select a valid owner").nullish(),
  assigned_to: z.string().uuid().nullish(),
});

/**
 * Shared schema between the "+ Post property" wizard and POST /api/properties.
 * Status is always "draft" on create: publishing requires passing document verification.
 */
export const createPropertySchema = createPropertyBaseSchema.refine(
  (v) => !(v.property_type === "plot" && v.bhk != null),
  {
    message: "Plots cannot have a BHK count",
    path: ["bhk"],
  },
);

export const updatePropertySchema = createPropertyBaseSchema
  .partial()
  .extend({
    status: propertyStatusSchema.optional(),
  })
  .refine((v) => !(v.property_type === "plot" && v.bhk != null), {
    message: "Plots cannot have a BHK count",
    path: ["bhk"],
  });

export const listPropertiesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  tab: z.enum(["all", "active", "pending", "closed"]).default("all"),
  status: propertyStatusSchema.optional(),
  listing_type: listingTypeSchema.optional(),
  property_type: propertyTypeSchema.optional(),
  locality: z.string().trim().max(80).optional(),
  price_band: z.enum(["all", "under_50l", "50l_1cr", "1cr_2cr", "above_2cr"]).default("all"),
  min_price: z.coerce.number().nonnegative().optional(),
  max_price: z.coerce.number().positive().optional(),
  sort_by: z
    .enum(["title", "locality", "property_type", "price", "status", "view_count", "created_at"])
    .default("created_at"),
  sort_dir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(10),
});

export const createUploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  contentType: z.enum(PROPERTY_MEDIA_MIME_TYPES),
  size: z
    .number()
    .int()
    .positive()
    .max(PROPERTY_MEDIA_MAX_BYTES, "File must be 10 MB or smaller"),
});

export const registerMediaSchema = z.object({
  storage_path: z.string().trim().min(5).max(300),
  kind: z.enum(["photo", "video", "floorplan"]).default("photo"),
  is_cover: z.boolean().default(false),
});

export const updateMediaOrderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reorder"),
    ordered_ids: z.array(z.string().uuid()).min(1),
  }),
  z.object({
    action: z.literal("set_cover"),
    media_id: z.string().uuid(),
  }),
]);

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type ListPropertiesQuery = z.infer<typeof listPropertiesSchema>;
export type CreateUploadUrlInput = z.infer<typeof createUploadUrlSchema>;
export type RegisterMediaInput = z.infer<typeof registerMediaSchema>;
export type UpdateMediaOrderInput = z.infer<typeof updateMediaOrderSchema>;
export type CreateOwnerInlineInput = z.infer<typeof createOwnerInlineSchema>;
