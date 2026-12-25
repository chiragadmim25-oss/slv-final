import { z } from "zod";
import { propertyTypeSchema, listingTypeSchema } from "@/lib/validators/property";

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return raw.trim();
}

export const publicEnquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(120),
  phone: z
    .string()
    .trim()
    .transform(normalizeIndianPhone)
    .refine((v) => /^\+91\d{10}$/.test(v), "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  propertyId: z.string().uuid().optional().or(z.literal("")),
  message: z.string().trim().max(1000).optional().or(z.literal("")),
  // Honeypot field: real users leave this empty
  website: z.string().max(200).optional().default(""),
  captchaToken: z.string().max(2048).optional().default(""),
});

export const publicListPropertySchema = z.object({
  ownerName: z.string().trim().min(2, "Enter your full name").max(120),
  phone: z
    .string()
    .trim()
    .transform(normalizeIndianPhone)
    .refine((v) => /^\+91\d{10}$/.test(v), "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  listingType: listingTypeSchema.default("sale"),
  propertyType: propertyTypeSchema.default("apartment"),
  locality: z.string().trim().min(2, "Enter the locality in Bangalore").max(120),
  bhk: z.coerce.number().int().min(1).max(10).optional(),
  expectedPrice: z.coerce.number().positive("Enter an expected price"),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  website: z.string().max(200).optional().default(""),
  captchaToken: z.string().max(2048).optional().default(""),
});

export const sendWhatsAppSchema = z.object({
  message: z.string().trim().min(1, "Enter a message").max(1000),
});
