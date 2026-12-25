import { describe, expect, it } from "vitest";
import { buildSafeCsv, buildSafeExcelXml, sanitizeSpreadsheetCell } from "@/lib/export";
import { updateSettingsSchema } from "@/lib/validators/phase9";

describe("Phase 9 export sanitization and settings validation", () => {
  it("prefixes cells starting with =, +, -, @, tab, or CR", () => {
    expect(sanitizeSpreadsheetCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("+1234")).toBe("'+1234");
    expect(sanitizeSpreadsheetCell("-50")).toBe("'-50");
    expect(sanitizeSpreadsheetCell("@cmd")).toBe("'@cmd");
    expect(sanitizeSpreadsheetCell("SLV Properties")).toBe("SLV Properties");
    expect(sanitizeSpreadsheetCell(null)).toBe("");
  });

  it("builds safe CSV and Excel XML outputs", () => {
    const csv = buildSafeCsv(["Name", "Formula"], [["Alice", "=1+1"]]);
    expect(csv).toContain("'=1+1");

    const xml = buildSafeExcelXml("Overview", ["Name", "Formula"], [["Bob", "@evil"]]);
    expect(xml).toContain("&apos;@evil");
    expect(xml).toContain("<Workbook");
  });

  it("validates allowed settings keys and rejects unknown keys", () => {
    expect(
      updateSettingsSchema.safeParse({
        "public.company_name": "SLV Properties",
        "notify.new_lead": false,
        "public.phone": "+919876543210",
      }).success,
    ).toBe(true);

    expect(
      updateSettingsSchema.safeParse({
        unknown_secret: "abc",
      }).success,
    ).toBe(false);

    expect(
      updateSettingsSchema.safeParse({
        "public.phone": "9876543210",
      }).success,
    ).toBe(false);

    expect(
      updateSettingsSchema.safeParse({
        "public.logo_path": "branding/logo-123.png",
      }).success,
    ).toBe(true);

    expect(
      updateSettingsSchema.safeParse({
        "public.logo_path": "../secret/key.png",
      }).success,
    ).toBe(false);
  });
});
