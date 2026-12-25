import { z } from "zod";

export const dashboardQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((v) => v === 7 || v === 30 || v === 90, "Days must be 7, 30, or 90")
    .default(30),
});

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().min(1, "Enter a search query").max(120),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const markNotificationReadSchema = z
  .object({
    id: z.string().uuid().optional(),
    markAll: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.id) || v.markAll === true, {
    message: "Provide a notification id or markAll: true",
  });

export function computePercentChange(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 100);
}
