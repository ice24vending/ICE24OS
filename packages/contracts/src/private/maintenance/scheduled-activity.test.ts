import { expect, it } from "vitest";
import { scheduledActivitySchema, maintenanceQuerySchema } from "./index.js";
it("keeps criticality optional and only accepts real domain priorities", () => {
  const field = scheduledActivitySchema.shape.criticality;
  expect(field.parse(undefined)).toBeUndefined();
  for (const value of ["low", "medium", "high", "critical"]) expect(field.parse(value)).toBe(value);
  expect(field.safeParse("overdue").success).toBe(false);
});
it("validates dates, ordered custom ranges and their required period in the shared API contract", () => {
  expect(
    maintenanceQuerySchema.parse({ period: "custom", from: "2026-10-20", to: "2026-10-20" }),
  ).toMatchObject({ limit: 50 });
  for (const query of [
    { period: "custom" },
    { period: "custom", from: "2026-02-30", to: "2026-03-01" },
    { period: "custom", from: "2026-11-01", to: "2026-10-01" },
    { period: "today", from: "2026-10-20", to: "2026-10-21" },
    { from: "2026-10-20" },
    { period: "nextYear" },
  ])
    expect(maintenanceQuerySchema.safeParse(query).success).toBe(false);
});
