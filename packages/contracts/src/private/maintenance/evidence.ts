import { z } from "zod";
import { guidedExecutionSchema } from "./execution-guide.js";

export const evidenceRequirementSchema = z
  .strictObject({
    code: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(160),
    type: z.enum(["before_photo", "after_photo", "part_photo", "reading", "lot", "signature"]),
    required: z.boolean(),
    minimum: z.number().int().min(1).max(20).default(1),
    unit: z.string().trim().min(1).max(40).optional(),
    minimumValue: z.number().finite().optional(),
    maximumValue: z.number().finite().optional(),
  })
  .refine((v) => v.type !== "reading" || !!v.unit, "Las lecturas requieren unidad.")
  .refine(
    (v) =>
      v.minimumValue === undefined ||
      v.maximumValue === undefined ||
      v.minimumValue <= v.maximumValue,
    "Rango inválido.",
  )
  .refine(
    (v) => v.type.endsWith("_photo") || v.minimum === 1,
    "Las lecturas, lotes y firmas usan un requisito distinto por captura.",
  );

export const executionEvidenceSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("photo"),
    requirementCode: z.string().min(1).max(80),
    fileId: z.uuid(),
    fileVersionId: z.uuid(),
  }),
  z.strictObject({
    type: z.literal("reading"),
    requirementCode: z.string().min(1).max(80),
    value: z.number().finite(),
    unit: z.string().trim().min(1).max(40),
  }),
  z.strictObject({
    type: z.literal("lot"),
    requirementCode: z.string().min(1).max(80),
    value: z.string().trim().min(1).max(160),
  }),
  z
    .strictObject({
      type: z.literal("signature"),
      requirementCode: z.string().min(1).max(80),
      name: z.string().trim().min(2).max(160),
      jobTitle: z.string().trim().min(1).max(160).optional(),
      fileId: z.uuid().optional(),
      fileVersionId: z.uuid().optional(),
      sha256: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
      confirmed: z.literal(true),
      confirmedAt: z.iso.datetime().optional(),
    })
    .refine(
      ({ fileId, fileVersionId, sha256, jobTitle }) =>
        (!fileId && !fileVersionId && !sha256) ||
        Boolean(fileId && fileVersionId && sha256 && jobTitle),
      "La firma dibujada requiere puesto, archivo, versión y sha256.",
    ),
]);

export const partCatalogSchema = z.array(
  z.strictObject({
    id: z.uuid(),
    code: z.string(),
    name: z.string(),
    scope: z.enum(["OFFICIAL", "ACCOUNT"]),
    onMachine: z.boolean().optional(),
  }),
);

export const workOrderExecutionSchema = z
  .strictObject({
    checklist: z.array(z.string().min(1).max(160)).max(100),
    fields: z.record(
      z.string().max(160),
      z.union([z.string().max(4000), z.number().finite(), z.boolean()]),
    ),
    diagnosis: z.string().trim().max(8000),
    activitiesPerformed: z.string().trim().max(8000),
    parts: z
      .array(
        z
          .strictObject({
            code: z.string().trim().min(1).max(80),
            name: z.string().trim().min(1).max(160),
            quantity: z.number().positive(),
            unit: z.string().trim().min(1).max(40),
            lot: z.string().trim().max(160),
            componentCatalogId: z.uuid().optional(),
            installed: z.boolean().optional(),
          })
          .refine((part) => !part.installed || !!part.componentCatalogId, {
            message: "Vincula la pieza instalada con un componente del catálogo.",
            path: ["componentCatalogId"],
          }),
      )
      .max(100),
    tests: z.string().trim().max(8000),
    recommendation: z.string().trim().max(8000),
    guided: guidedExecutionSchema.optional(),
    evidence: z.array(executionEvidenceSchema).max(100),
    result: z.enum(["conforming", "observations", "nonconforming"]),
    followup: z.string().trim().max(4000),
  })
  .refine((v) => new Set(v.checklist).size === v.checklist.length, "Checklist duplicado.");

export const workOrderReviewSchema = z
  .strictObject({
    action: z.enum(["review", "correct", "cancel", "reopen", "request_correction"]),
    reason: z.string().trim().min(5).max(1000),
    execution: workOrderExecutionSchema.optional(),
  })
  .refine(
    (v) => (v.action === "correct") === (v.execution !== undefined),
    "Solo la corrección incluye una ejecución nueva.",
  );

export const executionRevisionSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  kind: z.enum(["draft", "closure", "correction"]),
  actorId: z.uuid(),
  createdAt: z.iso.datetime(),
  reason: z.string(),
  execution: workOrderExecutionSchema,
});
export const workOrderExecutionDetailSchema = z.object({
  revisions: z.array(executionRevisionSchema),
  partCatalog: partCatalogSchema.optional(),
  reviews: z.array(
    z.object({
      id: z.uuid(),
      action: z.string(),
      reason: z.string(),
      actorId: z.uuid(),
      createdAt: z.iso.datetime(),
      revisionId: z.uuid().nullable(),
    }),
  ),
  missing: z.array(z.object({ field: z.string(), message: z.string() })),
  outOfRange: z.array(z.string()),
  canStart: z.boolean().optional(),
  canExecute: z.boolean(),
  canReview: z.boolean(),
  canRequestCorrection: z.boolean(),
  canReopen: z.boolean(),
});
export type WorkOrderExecution = z.infer<typeof workOrderExecutionSchema>;
export type ExecutionEvidence = z.infer<typeof executionEvidenceSchema>;
type EvidenceWithFile = Extract<ExecutionEvidence, { type: "photo" | "signature" }> & {
  fileId: string;
  fileVersionId: string;
};
export function hasEvidenceFile(item: ExecutionEvidence): item is EvidenceWithFile {
  return (
    (item.type === "photo" || item.type === "signature") && !!item.fileId && !!item.fileVersionId
  );
}
export type EvidenceRequirement = z.infer<typeof evidenceRequirementSchema>;
export type WorkOrderExecutionDetail = z.infer<typeof workOrderExecutionDetailSchema>;
export const usedPartsQuerySchema = z.strictObject({
  q: z.string().trim().max(160).optional(),
  machineId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  date: z.iso.date().optional(),
  installed: z.literal("true").optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
});
export const usedPartsPageSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      orderId: z.uuid(),
      folio: z.string(),
      machineId: z.uuid(),
      machineCode: z.string(),
      branchId: z.uuid(),
      branchName: z.string(),
      date: z.iso.date(),
      line: z.number().int().positive(),
      part: workOrderExecutionSchema.shape.parts.element,
      installed: z.boolean(),
    }),
  ),
  machines: z.array(z.strictObject({ id: z.uuid(), label: z.string() })),
  branches: z.array(z.strictObject({ id: z.uuid(), label: z.string() })),
  hasMore: z.boolean(),
});
export type UsedPartsPage = z.infer<typeof usedPartsPageSchema>;
export type UsedPartsQuery = z.infer<typeof usedPartsQuerySchema>;
export const executionOpenApi = Object.fromEntries(
  Object.entries({
    execution: workOrderExecutionSchema,
    review: workOrderReviewSchema,
    detail: workOrderExecutionDetailSchema,
    usedParts: usedPartsPageSchema,
  }).map(([key, schema]) => [key, z.toJSONSchema(schema, { target: "openapi-3.0" })]),
);
