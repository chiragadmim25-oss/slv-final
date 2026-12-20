import { z } from "zod";
import {
  listingTypeSchema,
  possessionStatusSchema,
  propertyTypeSchema,
} from "@/lib/validators/property";

export const appointmentStatusSchema = z.enum([
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
]);

export const createAppointmentSchema = z.object({
  property_id: z.string().uuid("Select a property"),
  lead_id: z.string().uuid().nullish(),
  customer_id: z.string().uuid().nullish(),
  assigned_to: z.string().uuid("Select an employee"),
  scheduled_at: z.string().datetime("Enter a valid date and time"),
  duration_minutes: z.coerce.number().int().min(5).max(480).default(45),
  notes: z.string().trim().max(1000).optional(),
});

export const updateAppointmentSchema = z.object({
  status: appointmentStatusSchema,
  notes: z.string().trim().max(1000).optional(),
});

export const updateLeadRequirementSchema = z
  .object({
    listing_type: listingTypeSchema.optional(),
    property_type: propertyTypeSchema.nullish(),
    bhk: z.number().int().min(1).max(20).nullish(),
    budget_min: z.number().nonnegative().nullish(),
    budget_max: z.number().nonnegative().nullish(),
    preferred_localities: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    possession: possessionStatusSchema.nullish(),
  })
  .refine(
    (v) => v.budget_min == null || v.budget_max == null || v.budget_max >= v.budget_min,
    {
      message: "Max budget must be greater than or equal to min budget",
      path: ["budget_max"],
    },
  );

export const scheduleVisitSchema = z.object({
  match_id: z.string().uuid("Invalid match"),
  scheduled_at: z.string().datetime("Enter a valid date and time"),
  assigned_to: z.string().uuid().nullish(),
  duration_minutes: z.coerce.number().int().min(5).max(480).default(45),
  notes: z.string().trim().max(1000).optional(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;
export type UpdateLeadRequirementInput = z.infer<typeof updateLeadRequirementSchema>;
export type ScheduleVisitInput = z.infer<typeof scheduleVisitSchema>;
