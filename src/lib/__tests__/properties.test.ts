import { describe, expect, it } from "vitest";
import { formatInr, formatViews, normalizeIndianPhone } from "@/lib/format";
import {
  createPropertySchema,
  createUploadUrlSchema,
  PROPERTY_MEDIA_MAX_BYTES,
} from "@/lib/validators/property";
import { isValidPropertyMediaPath } from "@/app/api/properties/[id]/media/route";

describe("INR, views, and phone formatting", () => {
  it("formats INR in lakh, crore, and monthly rent", () => {
    expect(formatInr(8_500_000)).toBe("₹85 L");
    expect(formatInr(18_000_000)).toBe("₹1.8 Cr");
    expect(formatInr(45_000, "rent")).toBe("₹45 K / mo");
    expect(formatInr(28_000, "rent")).toBe("₹28 K / mo");
  });

  it("formats view counts and +91 phones", () => {
    expect(formatViews(640)).toBe("640");
    expect(formatViews(12_500)).toBe("12.5K");
    expect(normalizeIndianPhone("9800000001")).toBe("+919800000001");
    expect(normalizeIndianPhone("+91 98000 00001")).toBe("+919800000001");
  });
});

describe("property & media Zod schemas", () => {
  it("rejects BHK on plots and accepts valid apartments", () => {
    expect(
      createPropertySchema.safeParse({
        title: "Green Acres Plot 14",
        listing_type: "sale",
        property_type: "plot",
        bhk: 2,
        price: 8_000_000,
        locality: "Devanahalli",
      }).success,
    ).toBe(false);

    expect(
      createPropertySchema.safeParse({
        title: "2 BHK Apartment",
        listing_type: "sale",
        property_type: "apartment",
        bhk: 2,
        price: 8_500_000,
        locality: "Yelahanka",
      }).success,
    ).toBe(true);
  });

  it("enforces MIME type and 10 MB limit on photo upload URLs", () => {
    expect(
      createUploadUrlSchema.safeParse({
        filename: "photo.jpg",
        contentType: "image/jpeg",
        size: 1024,
      }).success,
    ).toBe(true);

    expect(
      createUploadUrlSchema.safeParse({
        filename: "bad.svg",
        contentType: "image/svg+xml",
        size: 1024,
      }).success,
    ).toBe(false);

    expect(
      createUploadUrlSchema.safeParse({
        filename: "huge.png",
        contentType: "image/png",
        size: PROPERTY_MEDIA_MAX_BYTES + 1,
      }).success,
    ).toBe(false);
  });

  it("enforces propertyId prefix on media storage paths", () => {
    const pid = "11111111-1111-4111-8111-111111111111";
    expect(isValidPropertyMediaPath(pid, `${pid}/abc-123.jpg`)).toBe(true);
    expect(isValidPropertyMediaPath(pid, `other-id/abc-123.jpg`)).toBe(false);
    expect(isValidPropertyMediaPath(pid, `${pid}/../secret.jpg`)).toBe(false);
  });
});
