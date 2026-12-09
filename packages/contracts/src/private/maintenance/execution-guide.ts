import { z } from "zod";

/** Codes belong to the frozen activity definition; reserved answers are never catalog entries. */
export const executionGuideOptionSchema = z.strictObject({
  code: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),
  label: z.string().trim().min(1).max(200),
  requiresExplanation: z.boolean().optional(),
  anomaly: z.boolean().optional(),
});
const options = z
  .array(executionGuideOptionSchema)
  .max(100)
  .refine(
    (items) => new Set(items.map((item) => item.code)).size === items.length,
    "Códigos de opción duplicados.",
  );

/** Optional on old published definitions. Never backfilled from a newer template. */
export const executionGuideSchema = z.strictObject({
  version: z.literal(1),
  diagnosis: options,
  activitiesPerformed: options,
  tests: options,
  recommendation: options,
  allowNoRecommendation: z.boolean().optional(),
});
const selections = z
  .array(
    z.union([executionGuideOptionSchema.shape.code, z.literal("__other__"), z.literal("__none__")]),
  )
  .max(102)
  .refine((items) => new Set(items).size === items.length, "Respuestas duplicadas.");

/** Missing section means legacy text; an empty array means an unanswered guided section. */
export const guidedExecutionSchema = z.strictObject({
  version: z.literal(1),
  diagnosis: selections.optional(),
  activitiesPerformed: selections.optional(),
  tests: selections.optional(),
  recommendation: selections.optional(),
});
export type ExecutionGuide = z.infer<typeof executionGuideSchema>;
export type ExecutionGuideOption = z.infer<typeof executionGuideOptionSchema>;
export type GuidedExecution = z.infer<typeof guidedExecutionSchema>;
