import { describe, expect, it } from "vitest";
import { accountMaintenanceActivitySchema, activityInputSchema } from "../../equipment.js";
import { workOrderDefinitionSchema } from "./work-orders.js";
import { executionGuideSchema, guidedExecutionSchema } from "./execution-guide.js";
import { workOrderExecutionSchema } from "./evidence.js";

const guide = {
  version: 1,
  diagnosis: [{ code: "INSPECT", label: "Condición observada ficticia" }],
  activitiesPerformed: [],
  tests: [{ code: "ANOMALY", label: "Anomalía ficticia", anomaly: true }],
  recommendation: [],
  allowNoRecommendation: true,
};
describe("UXD-25 versioned execution guide contracts", () => {
  it("preserves optional guide definitions for official and account activities and frozen reads", () => {
    expect(activityInputSchema.shape.executionGuide.parse(guide)).toEqual(guide);
    const activity = {
      code: "FILTER",
      name: "Actividad ficticia",
      category: "maintenance",
      defaultFrequency: { value: 1, unit: "months" },
      checklist: [{ code: "SAFE", label: "Paso ficticio", required: true }],
      evidenceRules: { required: false, minimumFiles: 0 },
      executionGuide: guide,
    };
    expect(accountMaintenanceActivitySchema.parse(activity)).toEqual(activity);
    expect(
      workOrderDefinitionSchema.parse({
        ...activity,
        componentCatalogId: "10000000-0000-4000-8000-000000000001",
      }).executionGuide,
    ).toEqual(guide);
    const { executionGuide: _guide, ...legacy } = activity;
    expect(accountMaintenanceActivitySchema.parse(legacy)).not.toHaveProperty("executionGuide");
  });
  it("rejects duplicate, reserved, unknown-version and unbounded definition options", () => {
    expect(executionGuideSchema.safeParse({ ...guide, version: 2 }).success).toBe(false);
    expect(
      executionGuideSchema.safeParse({
        ...guide,
        diagnosis: [guide.diagnosis[0], guide.diagnosis[0]],
      }).success,
    ).toBe(false);
    expect(
      executionGuideSchema.safeParse({ ...guide, diagnosis: [{ code: "__other__", label: "No" }] })
        .success,
    ).toBe(false);
    expect(
      executionGuideSchema.safeParse({ ...guide, tests: [{ code: "OK", label: "x".repeat(201) }] })
        .success,
    ).toBe(false);
  });
  it("distinguishes absent legacy sections from unanswered guided sections without defaults", () => {
    expect(guidedExecutionSchema.parse({ version: 1, diagnosis: [] })).toEqual({
      version: 1,
      diagnosis: [],
    });
    expect(workOrderExecutionSchema.shape.guided.parse(undefined)).toBeUndefined();
    expect(guidedExecutionSchema.safeParse({ version: 1, tests: ["CHECK", "CHECK"] }).success).toBe(
      false,
    );
    expect(guidedExecutionSchema.safeParse({ version: 2, tests: [] }).success).toBe(false);
  });
});
