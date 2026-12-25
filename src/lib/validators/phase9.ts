import { z } from "zod";
import { appModuleSchema } from "@/lib/validators/admin";

export const activityLogQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  actorId: z.string().uuid().optional(),
  module: appModuleSchema.optional(),
  days: z.enum(["7", "30", "90", "all"]).optional().default("30"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const reportsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((v) => v === 7 || v === 30 || v === 90, "Days must be 7, 30, or 90")
    .default(30),
  tab: z.enum(["overview", "leads", "properties", "team", "revenue"]).default("overview"),
});

export const ALLOWED_SETTING_KEYS = [
  "public.company_name",
  "public.city",
  "public.contact_email",
  "public.phone",
  "public.logo_path",
  "notify.new_lead",
  "notify.appointment_reminder",
  "notify.daily_summary",
  "security.require_2fa_admins",
  "security.session_timeout_minutes",
  "leads.auto_assign_round_robin",
] as const;

export const updateSettingsSchema = z
  .object({
    "public.company_name": z.string().trim().min(2, "Company name is required").max(120).optional(),
    "public.city": z.string().trim().min(2, "City is required").max(80).optional(),
    "public.contact_email": z
      .string()
      .trim()
      .email("Enter a valid contact email")
      .or(z.literal(""))
      .optional(),
    "public.phone": z
      .string()
      .trim()
      .regex(/^\+91\d{10}$/, "Phone must be in +91XXXXXXXXXX format")
      .or(z.literal(""))
      .optional(),
    "public.logo_path": z
      .string()
      .trim()
      .max(300)
      .refine(
        (v) => v === "" || /^branding\/[a-zA-Z0-9._-]+$/.test(v),
        "Invalid branding logo path",
      )
      .nullable()
      .optional(),
    "notify.new_lead": z.boolean().optional(),
    "notify.appointment_reminder": z.boolean().optional(),
    "notify.daily_summary": z.boolean().optional(),
    "security.require_2fa_admins": z.boolean().optional(),
    "security.session_timeout_minutes": z.coerce
      .number()
      .int()
      .min(5, "Minimum 5 minutes")
      .max(240, "Maximum 240 minutes")
      .optional(),
    "leads.auto_assign_round_robin": z.boolean().optional(),
  })
  .strict();

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const logoUploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  contentType: z.enum(LOGO_MIME_TYPES),
  size: z.number().int().positive().max(LOGO_MAX_BYTES, "Logo must be 2 MB or smaller"),
});
