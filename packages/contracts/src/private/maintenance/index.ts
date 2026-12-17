import { z } from "zod";
export * from "./tickets.js";
export * from "./work-orders.js";
export * from "./evidence.js";
export * from "./execution-guide.js";
export * from "./offline.js";

export const maintenanceStateSchema = z.enum([
  "scheduled",
  "upcoming",
  "overdue",
  "critical",
  "in_progress",
  "completed",
  "cancelled",
]);
export const scheduledActivitySchema = z.object({
  id: z.uuid(),
  machineId: z.uuid(),
  branchId: z.uuid(),
  machineCode: z.string(),
  machineName: z.string(),
  branchName: z.string(),
  activityCode: z.string(),
  name: z.string(),
  /** Component the activity was born from; absent for the activities of the machine template. */
  componentName: z.string().nullable().optional(),
  /** Only present for a linked order the caller can read. Absence reveals no order metadata. */
  workOrder: z.object({ id: z.uuid(), folio: z.string().min(1) }).optional(),
  state: maintenanceStateSchema,
  criticality: z.enum(["low", "normal", "medium", "high", "critical"]).optional(),
  dueAt: z.iso.datetime().nullable(),
  alertAt: z.iso.datetime().nullable(),
  timezone: z.string(),
  assigneeId: z.uuid().nullable(),
  assigneeName: z.string().nullable().optional(),
  rowVersion: z.number().int().positive(),
});
export const maintenancePeriodSchema = z.enum([
  "today",
  "next7days",
  "next30days",
  "month",
  "custom",
]);
export const maintenanceDueSchema = z.enum(["overdue", "upcoming", "unassigned"]);
export const maintenanceQuerySchema = z
  .object({
    state: maintenanceStateSchema.optional(),
    /**
     * Open work (pending or in progress) by due date, the set behind the per-machine counts:
     * `overdue` is already due; `upcoming` entered its configured notice and is not due yet;
     * `unassigned` has nobody responsible, whatever its date.
     */
    due: maintenanceDueSchema.optional(),
    machineId: z.uuid().optional(),
    branchId: z.uuid().optional(),
    assigneeId: z.union([z.uuid(), z.literal("unassigned")]).optional(),
    /** Exact activity name, e.g. «Cambio de lámpara UV»: the same work across machines. */
    activity: z.string().min(1).max(200).optional(),
    period: maintenancePeriodSchema.optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    cursor: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .superRefine((query, context) => {
    if (query.period === "custom") {
      if (!query.from)
        context.addIssue({ code: "custom", path: ["from"], message: "Elige la fecha inicial." });
      if (!query.to)
        context.addIssue({ code: "custom", path: ["to"], message: "Elige la fecha final." });
      if (query.from && query.to && query.from > query.to)
        context.addIssue({
          code: "custom",
          path: ["to"],
          message: "La fecha final debe ser igual o posterior a la inicial.",
        });
    } else if (query.from || query.to) {
      context.addIssue({
        code: "custom",
        path: ["period"],
        message: "Las fechas solo se aplican al rango personalizado.",
      });
    }
  });
export const maintenanceAssigneeSchema = z.object({ id: z.uuid(), name: z.string().nullable() });
export const maintenancePageSchema = z.object({
  items: z.array(scheduledActivitySchema),
  nextCursor: z.uuid().nullable(),
  /** All responsible people referenced in the authorized scope, independent of row filters/cursor. */
  assignees: z.array(maintenanceAssigneeSchema).default([]),
  /** Activity names in the authorized scope, independent of row filters/cursor. */
  activities: z.array(z.string()).default([]),
  /** Open work of the chosen branch and machine, independent of the other filters/cursor. */
  totals: z
    .object({
      overdue: z.number().int().nonnegative(),
      upcoming: z.number().int().nonnegative(),
      inProgress: z.number().int().nonnegative(),
      unassigned: z.number().int().nonnegative(),
    })
    .optional(),
});
export const maintenanceSummarySchema = z.object({
  upcoming: z.number().int().nonnegative(),
  asOf: z.iso.datetime(),
});
export type MaintenancePage = z.infer<typeof maintenancePageSchema>;
export type ScheduledActivity = z.infer<typeof scheduledActivitySchema>;
export type MaintenanceQuery = z.infer<typeof maintenanceQuerySchema>;
export type MaintenanceState = z.infer<typeof maintenanceStateSchema>;
export const maintenanceOpenApi = {
  page: z.toJSONSchema(maintenancePageSchema, { target: "openapi-3.0" }),
  summary: z.toJSONSchema(maintenanceSummarySchema, { target: "openapi-3.0" }),
};
export * from "./conflicts.js";
