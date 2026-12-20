import { z } from "zod";

export const DATE_RANGES = [7, 30, 90] as const;

export type DateRangeDays = (typeof DATE_RANGES)[number];

export const DEFAULT_DATE_RANGE: DateRangeDays = 30;

export const dateRangeSchema = z.union([z.literal(7), z.literal(30), z.literal(90)]);

export const DATE_RANGE_OPTIONS: ReadonlyArray<{
  value: DateRangeDays;
  label: string;
}> = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
];

export function parseDateRange(raw: string | null | undefined): DateRangeDays {
  if (!raw) return DEFAULT_DATE_RANGE;
  const parsedNumber = Number(raw);
  const result = dateRangeSchema.safeParse(parsedNumber);
  return result.success ? result.data : DEFAULT_DATE_RANGE;
}

export function getDateRangeLabel(days: DateRangeDays): string {
  const match = DATE_RANGE_OPTIONS.find((option) => option.value === days);
  return match ? match.label : `Last ${DEFAULT_DATE_RANGE} days`;
}
