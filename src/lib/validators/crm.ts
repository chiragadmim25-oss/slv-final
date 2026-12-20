import { z } from "zod";
import {
  listingTypeSchema,
  possessionStatusSchema,
  propertyTypeSchema,
} from "@/lib/validators/property";

export const customerTypeSchema = z.enum(["buyer", "tenant", "owner"]);
export const leadSourceSchema = z.enum(["website", "whatsapp", "referral", "walk_in", "other"]);
export const leadStageSchema = z.enum([
  "new",
  "contacted",
  "site_visit",
  "negotiation",
  "closed_won",
  "closed_lost",
]);
export const leadActivityKindSchema = z.enum(["note", "call", "whatsapp", "visit"]);

export const createCustomerSchema = z.object({
  type: customerTypeSchema.default("buyer"),
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+91\d{10}$/, "Phone must be a valid +91 Indian mobile number (+91XXXXXXXXXX)"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional(),
  assigned_to: z.string().uuid().nullish(),
});

export const listCustomersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(["all", "buyer", "tenant", "owner"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(10),
});

export const createLeadSchema = z
  .object({
    customer_id: z.string().uuid().optional(),
    new_customer: createCustomerSchema.omit({ assigned_to: true }).optional(),
    source: leadSourceSchema.default("website"),
    listing_type: listingTypeSchema.default("sale"),
    property_type: propertyTypeSchema.nullish(),
    bhk: z.number().int().min(1).max(20).nullish(),
    budget_min: z.number().nonnegative().nullish(),
    budget_max: z.number().nonnegative().nullish(),
    preferred_localities: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    possession: possessionStatusSchema.nullish(),
    assigned_to: z.string().uuid().nullish(),
    next_follow_up_at: z.string().datetime().nullish(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((v) => Boolean(v.customer_id || v.new_customer), {
    message: "Select an existing customer or create a new one",
    path: ["customer_id"],
  })
  .refine(
    (v) => v.budget_min == null || v.budget_max == null || v.budget_max >= v.budget_min,
    {
      message: "Max budget must be greater than or equal to min budget",
      path: ["budget_max"],
    },
  );

export const updateLeadSchema = z.object({
  stage: leadStageSchema.optional(),
  assigned_to: z.string().uuid().nullable().optional(),
  next_follow_up_at: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  final_price: z.number().positive("Final price must be greater than 0").optional(),
  commission: z.number().nonnegative().nullable().optional(),
  deal_notes: z.string().trim().max(1000).nullable().optional(),
});

export const createLeadActivitySchema = z.object({
  kind: leadActivityKindSchema.default("note"),
  body: z.string().trim().min(1, "Note cannot be empty").max(2000),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;
export type CreateLeadActivityInput = z.infer<typeof createLeadActivitySchema>;
