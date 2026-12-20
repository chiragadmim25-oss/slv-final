import { describe, expect, it } from "vitest";
import { getDateRangeLabel, parseDateRange } from "@/lib/date-range";

describe("date-range helpers", () => {
  it("parses valid ranges 7, 30, and 90", () => {
    expect(parseDateRange("7")).toBe(7);
    expect(parseDateRange("30")).toBe(30);
    expect(parseDateRange("90")).toBe(90);
  });

  it("falls back to 30 for missing or invalid values", () => {
    expect(parseDateRange(null)).toBe(30);
    expect(parseDateRange(undefined)).toBe(30);
    expect(parseDateRange("")).toBe(30);
    expect(parseDateRange("14")).toBe(30);
    expect(parseDateRange("abc")).toBe(30);
    expect(parseDateRange("-7")).toBe(30);
  });

  it("returns readable labels", () => {
    expect(getDateRangeLabel(7)).toBe("Last 7 days");
    expect(getDateRangeLabel(30)).toBe("Last 30 days");
    expect(getDateRangeLabel(90)).toBe("Last 90 days");
  });
});
