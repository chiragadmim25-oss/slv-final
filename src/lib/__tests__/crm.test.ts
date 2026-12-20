import { describe, expect, it } from "vitest";
import { formatLeadSource, formatLeadStage } from "@/lib/format";
import {
  createCustomerSchema,
  createLeadActivitySchema,
  createLeadSchema,
  updateLeadSchema,
} from "@/lib/validators/crm";

describe("CRM Zod schemas and formatters", () => {
  it("validates Indian +91 customer phone and rejects invalid formats", () => {
    expect(
      createCustomerSchema.safeParse({
        type: "buyer",
        full_name: "Client Test",
        phone: "+919800000010",
      }).success,
    ).toBe(true);

    expect(
      createCustomerSchema.safeParse({
        type: "buyer",
        full_name: "Client Test",
        phone: "9800000010",
      }).success,
    ).toBe(false);
  });

  it("validates lead budget bounds and customer requirement", () => {
    expect(
      createLeadSchema.safeParse({
        source: "website",
      }).success,
    ).toBe(false);

    expect(
      createLeadSchema.safeParse({
        new_customer: {
          type: "buyer",
          full_name: "Buyer One",
          phone: "+919800000011",
        },
        budget_min: 9_000_000,
        budget_max: 5_000_000,
      }).success,
    ).toBe(false);

    expect(
      createLeadSchema.safeParse({
        new_customer: {
          type: "buyer",
          full_name: "Buyer One",
          phone: "+919800000011",
        },
        budget_min: 5_000_000,
        budget_max: 9_000_000,
        preferred_localities: ["Yelahanka"],
      }).success,
    ).toBe(true);
  });

  it("validates updateLeadSchema, activity schema, and labels", () => {
    expect(updateLeadSchema.safeParse({ stage: "negotiation" }).success).toBe(true);
    expect(createLeadActivitySchema.safeParse({ kind: "note", body: "" }).success).toBe(false);
    expect(createLeadActivitySchema.safeParse({ kind: "whatsapp", body: "Sent brochure" }).success).toBe(
      true,
    );
    expect(formatLeadStage("site_visit")).toBe("Site visit");
    expect(formatLeadSource("walk_in")).toBe("Walk-in");
  });
});
