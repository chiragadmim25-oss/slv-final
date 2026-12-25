import { z } from "zod";
import { propertyTypeSchema } from "@/lib/validators/property";

export const appModuleSchema = z.enum([
  "properties",
  "leads",
  "appointments",
  "customers",
  "matching",
  "verification",
  "reports",
  "employees",
  "users_roles",
  "activity_log",
  "settings",
]);

export const docTypeSchema = z.enum([
  "title_deed",
  "tax_receipt",
  "encumbrance_certificate",
  "approved_plan",
  "owner_id_proof",
  "sale_agreement",
  "khata_certificate",
]);

export const PROPERTY_DOC_MAX_BYTES = 15 * 1024 * 1024; // 15 MB
export const PROPERTY_DOC_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const createDocUploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  contentType: z.enum(PROPERTY_DOC_MIME_TYPES),
  size: z
    .number()
    .int()
    .positive()
    .max(PROPERTY_DOC_MAX_BYTES, "Document must be 15 MB or smaller"),
});

export const updatePropertyDocumentSchema = z
  .object({
    status: z.enum(["received", "verified", "rejected"]),
    storage_path: z.string().trim().max(300).optional(),
    expires_at: z.string().date().nullable().optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((v) => !(v.status === "rejected" && (!v.note || v.note.trim().length < 2)), {
    message: "Please provide a short rejection note",
    path: ["note"],
  });

export const verificationPropertyActionSchema = z.object({
  action: z.enum(["approve", "reject", "request_documents"]),
  note: z.string().trim().max(1000).optional(),
});

export const updateVerificationRulesSchema = z.object({
  property_type: propertyTypeSchema,
  rules: z
    .array(
      z.object({
        doc_type: docTypeSchema,
        label: z.string().trim().min(2, "Label is required").max(100),
        is_required: z.boolean(),
      }),
    )
    .min(1),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters").max(60),
  description: z.string().trim().max(240).optional(),
  sees_all: z.boolean().default(true),
});

export const setRolePermissionsSchema = z.object({
  grid: z
    .array(
      z.object({
        module: appModuleSchema,
        can_view: z.boolean(),
        can_create: z.boolean(),
        can_edit: z.boolean(),
        can_delete: z.boolean(),
      }),
    )
    .min(1),
});

export const inviteEmployeeSchema = z.object({
  email: z.string().trim().email("Enter a valid work email"),
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  role_id: z.string().uuid("Select a role"),
  job_title: z.string().trim().max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91\d{10}$/, "Phone must be in +91XXXXXXXXXX format")
    .optional()
    .or(z.literal("")),
});

export const updateEmployeeSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91\d{10}$/, "Phone must be in +91XXXXXXXXXX format")
    .nullable()
    .optional()
    .or(z.literal("")),
  job_title: z.string().trim().max(80).nullable().optional(),
  role_id: z.string().uuid("Select a valid role").nullable().optional(),
  status: z.enum(["invited", "active", "suspended"]).optional(),
});

export const attendanceActionSchema = z.object({
  action: z.enum(["check_in", "check_out"]),
  notes: z.string().trim().max(300).optional(),
});

export const createAccessRequestSchema = z.object({
  module: appModuleSchema,
  reason: z.string().trim().min(5, "Please explain why you need access").max(500),
});

export const reviewAccessRequestSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  review_note: z.string().trim().max(500).optional(),
});
