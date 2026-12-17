import { z } from "zod";
import { createCursorPageSchema, cursorPageRequestSchema } from "./pagination.js";
import { ianaTimeZoneSchema } from "./scheduler.js";

export { AUDIT_OPERATIONS, AUDIT_ENTITIES, auditSearchCodes } from "./audit-labels.js";

/** Calendar day (YYYY-MM-DD) that really exists, e.g. rejects 2026-02-30. */
const civilDate = z.iso.date();

const uuid = z.string().uuid();
const timestamp = z.iso.datetime({ offset: true });
export const auditCursorSchema = z.tuple([z.iso.datetime({ precision: 6 }), uuid]);
const summary = z.record(
  z.string(),
  z.union([
    z.string().max(1000),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(z.string().max(200)).max(1000),
  ]),
);

// Producers supply explicitly selected summaries, never raw requests or credentials.
export const auditEventInputSchema = z
  .object({
    eventVersion: z.literal(1),
    occurredAt: timestamp,
    timeZone: z
      .string()
      .min(1)
      .max(64)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }, "Invalid time zone"),
    actorUserId: uuid.nullable(),
    actorType: z.enum(["USER", "SYSTEM", "STRIPE"]),
    contextSessionId: uuid.nullable(),
    accountId: uuid.nullable(),
    branchId: uuid.nullable(),
    machineId: uuid.nullable(),
    entityType: z.string().min(1).max(80),
    entityId: uuid,
    operation: z.string().min(1).max(80),
    previousValues: summary.nullable(),
    newValues: summary.nullable(),
    reason: z.string().max(2000).nullable(),
    origin: z.enum(["WEB", "API", "WORKER", "OFFLINE_SYNC", "WEBHOOK", "ADMIN"]),
    ipAddress: z.union([z.ipv4(), z.ipv6()]).nullable(),
    deviceSummary: summary.nullable(),
    result: z.enum(["SUCCESS", "DENIED", "FAILED"]),
    correlationId: uuid,
  })
  .strict()
  .refine(
    (value) =>
      value.actorType === "USER"
        ? value.actorUserId !== null
        : value.actorUserId === null && value.contextSessionId === null,
    "Invalid actor",
  );

export const auditEventSchema = auditEventInputSchema.safeExtend({
  id: uuid,
  // Read-time join with identity.users; null for SYSTEM/STRIPE or a user that no longer exists.
  actorName: z.string().nullable(),
  occurredAtLocal: z.string(),
  createdAt: timestamp,
});
export const auditQuerySchema = cursorPageRequestSchema
  .extend({
    search: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .refine((value) => !value.includes("\0"))
      .describe(
        "Literal operation or entity type code or Spanish label, within the authorized scope",
      )
      .optional(),
    accountId: uuid.optional(),
    branchId: uuid.optional(),
    machineId: uuid.optional(),
    actorUserId: uuid.optional(),
    entityId: uuid.optional(),
    entityType: z.string().min(1).max(80).optional(),
    operation: z.string().min(1).max(80).optional(),
    result: z.enum(["SUCCESS", "DENIED", "FAILED"]).optional(),
    correlationId: uuid.optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
    /**
     * Inclusive civil days. The API converts them to [start, next day's start) in the reading zone:
     * the account's zone for the account scope; `timeZone` (default UTC) for the global scope.
     */
    fromDate: civilDate.optional(),
    toDate: civilDate.optional(),
    timeZone: ianaTimeZoneSchema.optional(),
  })
  .strict()
  .refine(
    (value) => !value.from || !value.to || Date.parse(value.from) <= Date.parse(value.to),
    "Invalid date range",
  )
  .refine(
    (value) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate,
    "Invalid date range",
  );
/** `timeZone`: zone used to read and filter civil days in this page (absent in older APIs). */
export const auditPageSchema = createCursorPageSchema(auditEventSchema).extend({
  timeZone: ianaTimeZoneSchema.optional(),
});
export const auditOpenApi = {
  event: z.toJSONSchema(auditEventSchema),
  page: z.toJSONSchema(auditPageSchema),
  query: z.toJSONSchema(auditQuerySchema),
};
export type AuditEventInput = z.infer<typeof auditEventInputSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type AuditQuery = z.infer<typeof auditQuerySchema>;
export type AuditPage = z.infer<typeof auditPageSchema>;
