import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  normalizeIndianPhone,
  publicEnquirySchema,
  publicListPropertySchema,
  sendWhatsAppSchema,
} from "@/lib/validators/public";

describe("Phase 10 public forms, phone normalization, and rate limiting", () => {
  it("normalizes 10-digit and 91-prefixed Indian mobile numbers to +91", () => {
    expect(normalizeIndianPhone("9876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("91 98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+919876543210")).toBe("+919876543210");
  });

  it("validates public enquiry and list-your-property schemas", () => {
    expect(
      publicEnquirySchema.safeParse({
        name: "Rohan",
        phone: "9876543210",
        message: "Looking for 3 BHK in Jakkur",
      }).success,
    ).toBe(true);

    expect(
      publicEnquirySchema.safeParse({
        name: "Rohan",
        phone: "12345",
      }).success,
    ).toBe(false);

    expect(
      publicListPropertySchema.safeParse({
        ownerName: "Suresh",
        phone: "9876543210",
        listingType: "sale",
        propertyType: "villa",
        locality: "Jakkur",
        bhk: 3,
        expectedPrice: 18000000,
      }).success,
    ).toBe(true);

    expect(sendWhatsAppSchema.safeParse({ message: "Hi! Visit at 4 PM?" }).success).toBe(true);
    expect(sendWhatsAppSchema.safeParse({ message: "   " }).success).toBe(false);
  });

  it("enforces IP rate limit window", () => {
    const key = `unit-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
  });
});
