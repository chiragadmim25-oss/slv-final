import { z } from "zod";

/** Indian mobile numbers: accepts +91, 91 or 0 prefixes and returns the 10 digits. */
const phone = z
  .string()
  .transform((v) => {
    const digits = v.replace(/\D/g, "");
    return digits.length > 10 ? digits.slice(-10) : digits;
  })
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10 digit mobile number");

export const enquirySchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone,
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  message: z.string().trim().max(1000).optional(),
  property_id: z.string().uuid().optional(),
  intent: z.enum(["buy", "rent", "sell"]).default("buy"),
  // Honeypot: hidden field that real visitors never fill in
  company_website: z.string().optional(),
});

export type EnquiryInput = z.infer<typeof enquirySchema>;
