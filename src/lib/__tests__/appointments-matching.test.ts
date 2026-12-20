import { describe, expect, it } from "vitest";
import { formatAppointmentStatus, formatMatchReason } from "@/lib/format";
import {
  createAppointmentSchema,
  scheduleVisitSchema,
  updateLeadRequirementSchema,
} from "@/lib/validators/appointments-matching";

describe("Appointments & Matching Zod schemas", () => {
  it("validates appointment creation bounds", () => {
    expect(
      createAppointmentSchema.safeParse({
        property_id: "11111111-1111-4111-8111-111111111111",
        assigned_to: "22222222-2222-4222-8222-222222222222",
        scheduled_at: "2026-12-22T10:30:00.000Z",
        duration_minutes: 45,
      }).success,
    ).toBe(true);

    expect(
      createAppointmentSchema.safeParse({
        property_id: "not-a-uuid",
        assigned_to: "22222222-2222-4222-8222-222222222222",
        scheduled_at: "2026-12-22T10:30:00.000Z",
        duration_minutes: 2,
      }).success,
    ).toBe(false);
  });

  it("validates requirement budget bounds and schedule_visit payload", () => {
    expect(
      updateLeadRequirementSchema.safeParse({
        budget_min: 10_000_000,
        budget_max: 5_000_000,
      }).success,
    ).toBe(false);

    expect(
      scheduleVisitSchema.safeParse({
        match_id: "11111111-1111-4111-8111-111111111111",
        scheduled_at: "2026-12-22T11:00:00.000Z",
        duration_minutes: 45,
      }).success,
    ).toBe(true);
  });

  it("formats appointment statuses and match reason chips", () => {
    expect(formatAppointmentStatus("no_show")).toBe("No-show");
    expect(formatAppointmentStatus("confirmed")).toBe("Confirmed");
    expect(formatMatchReason("budget_fit")).toBe("Budget fit");
    expect(formatMatchReason("slightly_over_budget")).toBe("Top of budget");
    expect(formatMatchReason("possession_fit")).toBe("Possession fit");
  });
});
