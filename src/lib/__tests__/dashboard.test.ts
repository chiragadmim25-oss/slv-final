import { describe, expect, it } from "vitest";
import {
  computePercentChange,
  dashboardQuerySchema,
  globalSearchQuerySchema,
  markNotificationReadSchema,
} from "@/lib/validators/dashboard";

describe("dashboard validators", () => {
  it("accepts only 7, 30, or 90 days", () => {
    expect(dashboardQuerySchema.safeParse({ days: 7 }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ days: "30" }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ days: 90 }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ days: 14 }).success).toBe(false);
  });

  it("validates global search query", () => {
    expect(globalSearchQuerySchema.safeParse({ q: "Jakkur" }).success).toBe(true);
    expect(globalSearchQuerySchema.safeParse({ q: "   " }).success).toBe(false);
  });

  it("validates notification mark-read payloads", () => {
    expect(
      markNotificationReadSchema.safeParse({ id: "11111111-1111-4111-8111-111111111111" })
        .success,
    ).toBe(true);
    expect(markNotificationReadSchema.safeParse({ markAll: true }).success).toBe(true);
    expect(markNotificationReadSchema.safeParse({}).success).toBe(false);
  });

  it("computes percent change cleanly", () => {
    expect(computePercentChange(0, 0)).toBe(0);
    expect(computePercentChange(5, 0)).toBe(100);
    expect(computePercentChange(15, 10)).toBe(50);
    expect(computePercentChange(5, 10)).toBe(-50);
  });
});
