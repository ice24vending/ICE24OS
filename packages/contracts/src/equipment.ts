import { z } from "zod";
import { evidenceRequirementSchema } from "./private/maintenance/evidence.js";
import { executionGuideSchema } from "./private/maintenance/execution-guide.js";
import { createCursorPageSchema, cursorPageRequestSchema } from "./pagination.js";

const name = z.string().trim().min(1).max(200);
const reason = z.string().trim().min(10).max(2000);
const id = z.uuid();
const zone = z
  .string()
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Invalid IANA timezone");
export const accountDetailsSchema = z.strictObject({
  displayName: name,
  legalName: name,
  timezone: zone,
  currency: z.literal("MXN"),
  contact: z.strictObject({ email: z.email(), phone: z.string().max(40) }),
  taxProfile: z.strictObject({ taxId: z.string().max(30), fiscalAddress: z.string().max(1000) }),
  moduleConfiguration: z.strictObject({
    maintenance: z.boolean(),
    sanitation: z.boolean(),
    inventory: z.boolean(),
    commercial: z.boolean(),
  }),
});
const branchFields = z.strictObject({
  name,
  code: z
    .string()
    .trim()
    .max(40)
    .regex(/^(?:[A-Za-z0-9][A-Za-z0-9_-]{1,39})?$/)
    .toUpperCase()
    .optional(),
  city: z.string().trim().max(200).optional(),
  state: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(2000).optional(),
  address: z.string().trim().min(1).max(1000),
  postalCode: z
    .string()
    .regex(/^(?:[0-9]{5})?$/, "Escribe cinco dígitos o deja el campo vacío.")
    .optional(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  timezone: zone,
  schedule: z.string().max(1000),
  publicPhone: z.string().max(40),
  ownerPhonePublic: z.boolean(),
  referenceTemperature: z.number().min(-80).max(100).nullable(),
});
// Only a complete record (creation, merged PATCH or directory row) can decide the pair.
export const branchInputSchema = branchFields
  .extend({
    latitude: branchFields.shape.latitude.default(null),
    longitude: branchFields.shape.longitude.default(null),
  })
  .superRefine(({ latitude, longitude }, ctx) => {
    if ((latitude === null) !== (longitude === null))
      ctx.addIssue({
        code: "custom",
        path: [latitude === null ? "latitude" : "longitude"],
        message: "Escribe la latitud y la longitud o deja ambos campos vacíos.",
      });
  });
/** PATCH preserves omitted JSON keys. Apply neither defaults nor pair validation before merging. */
export const branchUpdateSchema = branchFields
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Indica al menos un campo para actualizar.");
export type BranchInput = z.infer<typeof branchInputSchema>;
/** The directory keeps its array response. A full page continues after its last branch ID. */
export const BRANCH_OVERVIEW_PAGE_SIZE = 200;
export const branchOverviewQuerySchema = z.strictObject({ cursor: id.optional() });
export const branchOverviewPageSchema = z
  .array(
    z.object({
      id,
      account_id: id,
      row_version: z.number().int().positive(),
      status: z.enum(["active", "archived"]),
      data: branchInputSchema.strip(),
      machineCounts: z.record(z.string(), z.number().int().nonnegative()),
      responsible: z.string(),
    }),
  )
  .max(BRANCH_OVERVIEW_PAGE_SIZE);
export const branchOverviewOpenApi = z.toJSONSchema(branchOverviewPageSchema, { io: "input" });
export type BranchOverview = z.infer<typeof branchOverviewPageSchema>[number];
export interface BranchMachine {
  id: string;
  machine_code: string;
  internal_name: string;
  operational_status: string;
}
export interface BranchDetail {
  branch: BranchOverview;
  machines: BranchMachine[];
}
/** Read-only machine list; dates are actual closures and the earliest outstanding due date. */
export const machineOverviewSchema = z.strictObject({
  id,
  machine_code: z.string(),
  name: z.string(),
  serialNumber: z.string(),
  branch_id: id,
  branchName: z.string(),
  operational_status: z.enum([
    "available",
    "off",
    "maintenance",
    "out_of_service",
    "suspended",
    "retired",
  ]),
  lastMaintenanceAt: z.iso.datetime().nullable(),
  nextMaintenanceAt: z.iso.datetime().nullable(),
  /** Null when the reader cannot consult tickets. */
  openTickets: z.number().int().nonnegative().nullable(),
  timezone: z.string(),
});
export const MACHINE_OVERVIEW_PAGE_SIZE = 200;
export const machineOverviewQuerySchema = z.strictObject({ cursor: id.optional() });
export const machineOverviewPageSchema = machineOverviewSchema
  .array()
  .max(MACHINE_OVERVIEW_PAGE_SIZE);
export const machineOverviewOpenApi = z.toJSONSchema(machineOverviewPageSchema);
export type MachineOverview = z.infer<typeof machineOverviewSchema>;
/**
 * Complete per-machine totals (UXD-22). Each one equals its destination list: activities with
 * `due`, tickets with `metric`. `null` means the reader may not consult that source, never zero.
 */
export const machineAttentionSchema = z.strictObject({
  id,
  machine_code: z.string(),
  name: z.string(),
  branch_id: id,
  branchName: z.string(),
  timezone: z.string(),
  overdue: z.number().int().nonnegative().nullable(),
  upcoming: z.number().int().nonnegative().nullable(),
  /** Earliest due date among the overdue and among the upcoming activities. */
  overdueSince: z.iso.datetime().nullable(),
  nextDueAt: z.iso.datetime().nullable(),
  openTickets: z.number().int().nonnegative().nullable(),
  /** Open tickets of high or critical priority. */
  urgentTickets: z.number().int().nonnegative().nullable(),
});
export type MachineAttention = z.infer<typeof machineAttentionSchema>;
export const machineAttentionOpenApi = z.toJSONSchema(machineAttentionSchema);
/** UXD-27: a spare part is a reusable component, never a stock or consumption record. */
export const componentIconSchema = z.enum([
  "generic",
  "filter",
  "lamp",
  "condenser",
  "pump",
  "valve",
  "compressor",
  "tank",
]);
export type ComponentIcon = z.infer<typeof componentIconSchema>;
export const componentMetadataSchema = z.strictObject({
  iconKey: componentIconSchema.optional(),
  isSparePart: z.boolean().optional(),
  compatibleModelIds: z
    .array(id)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate compatible model")
    .optional(),
  partNumber: z.string().trim().min(1).max(100).optional(),
  supplier: z.string().trim().min(1).max(200).optional(),
});
const sparePartHasDefinition = (value: {
  isSparePart?: boolean | undefined;
  description?: string | null | undefined;
  compatibleModelIds?: string[] | undefined;
}) => !value.isSparePart || (!!value.description?.trim() && !!value.compatibleModelIds?.length);
const componentMetadataOnly = (value: {
  kind: string;
  isSparePart?: boolean | undefined;
  compatibleModelIds?: string[] | undefined;
  partNumber?: string | undefined;
  supplier?: string | undefined;
}) =>
  value.kind === "component" ||
  (!value.isSparePart && !value.compatibleModelIds?.length && !value.partNumber && !value.supplier);
export const catalogInputSchema = z
  .strictObject({
    code: z.string().regex(/^[A-Z0-9_-]{2,40}$/),
    name,
    kind: z.enum(["manufacturer", "system", "component", "characteristic"]),
    unit: z.string().max(40).optional(),
    description: z.string().trim().min(1).max(1000).optional(),
    ...componentMetadataSchema.shape,
  })
  .refine(componentMetadataOnly, "Only components have spare part metadata")
  .refine(sparePartHasDefinition, "Spare parts require description and compatible models");
export const updateOfficialCatalogEntrySchema = z
  .strictObject({
    name,
    description: z.string().trim().min(1).max(1000).optional(),
    unit: z.string().trim().min(1).max(40).optional(),
    ...componentMetadataSchema.shape,
  })
  .refine(sparePartHasDefinition, "Spare parts require description and compatible models");
export const modelInputSchema = z.strictObject({
  code: z.string().regex(/^[A-Z0-9_-]{2,40}$/),
  name,
  manufacturerId: id,
  equipmentType: z.enum([
    "ice_450",
    "ice_water_450",
    "ice_900",
    "water_vending",
    "external_validated",
    "private_label",
  ]),
  nominalCapacity: z.number().positive(),
  characteristics: z.record(
    z.string().max(80),
    z.union([z.string().max(200), z.number(), z.boolean()]),
  ),
});
const activityCode = z.string().regex(/^[A-Z0-9_-]{2,40}$/);
const checklistSchema = z
  .array(z.strictObject({ code: name, label: name, required: z.boolean() }))
  .min(1)
  .max(100);
export const evidenceRulesSchema = z.strictObject({
  required: z.boolean(),
  minimumFiles: z.number().int().min(0).max(20),
  requirements: z
    .array(evidenceRequirementSchema)
    .max(100)
    .refine(
      (items) => new Set(items.map((item) => item.code)).size === items.length,
      "Códigos de evidencia duplicados.",
    )
    .optional(),
});
const requiredEvidenceHasMinimum = (v: { required: boolean; minimumFiles: number }) =>
  !v.required || v.minimumFiles > 0;
export const activityInputSchema = z
  .strictObject({
    code: activityCode,
    name,
    category: z.enum(["maintenance", "sanitation", "inspection"]),
    triggerType: z.enum(["time", "usage", "condition", "event"]),
    frequencyDays: z.number().int().min(1).max(3650).nullable(),
    triggerDescription: z.string().max(1000),
    responsibleRole: name,
    checklist: checklistSchema,
    executionGuide: executionGuideSchema.optional(),
    procedure: z.string().trim().max(8000).optional(),
    plannedParts: z
      .array(z.strictObject({ code: name, name, quantity: z.number().positive(), unit: name }))
      .max(100)
      .optional(),
    fields: z
      .array(
        z.strictObject({
          code: name,
          label: name,
          type: z.enum(["text", "number", "boolean", "date"]),
          required: z.boolean(),
        }),
      )
      .max(100),
    evidenceRules: evidenceRulesSchema,
    escalationRules: z.strictObject({ afterHours: z.number().int().positive(), notifyRole: name }),
    criticality: z.enum(["low", "medium", "high", "critical"]),
  })
  .refine(
    (v) => v.triggerType !== "time" || v.frequencyDays !== null,
    "Time activity requires frequency",
  )
  .refine(
    (v) => v.triggerType === "time" || v.triggerDescription.trim().length > 0,
    "Describe the trigger",
  )
  .refine((v) => requiredEvidenceHasMinimum(v.evidenceRules), "Required evidence needs a minimum");
export const templateInputSchema = z
  .strictObject({
    changeSummary: reason,
    systems: z.array(id).min(1).max(100),
    components: z.array(id).min(1).max(100),
    activities: z.array(activityInputSchema).min(1).max(200),
  })
  .refine(
    (v) => new Set(v.activities.map((a) => a.code)).size === v.activities.length,
    "Duplicate activity code",
  );
export const equipmentRequestInputSchema = z.strictObject({
  branchId: id,
  manufacturerId: id.optional(),
  modelName: z.string().max(200).default(""),
  serialNumber: z.string().max(200).default(""),
  capacity: z.number().positive().optional(),
  characteristics: z
    .record(z.string().max(80), z.union([z.string().max(200), z.number(), z.boolean()]))
    .default({}),
  fileIds: z.array(id).max(20).default([]),
});
export const approvalInputSchema = z.strictObject({
  installedAt: z.iso.datetime({ offset: true }).optional(),
  technicalModelId: id,
  templateVersionId: id,
  validationMethod: z.enum(["documents", "extra_photos", "video_call", "site_visit"]),
  validatedFileIds: z.array(id).min(1).max(20),
  reviewNotes: reason,
  initialOperationalStatus: z.enum(["available", "off", "maintenance", "out_of_service"]),
  confirmation: z.literal(true),
});
export const transitionInputSchema = z.strictObject({ reason, confirmation: z.literal(true) });
export const moveInputSchema = transitionInputSchema.extend({ toBranchId: id });
export const operationalInputSchema = transitionInputSchema.extend({
  status: z.enum(["available", "off", "maintenance", "out_of_service", "suspended"]),
});
/** UXD-22: one all-or-nothing edit. Only the fields that change are sent. */
export const machineMetadataSchema = z
  .strictObject({
    internalName: name.optional(),
    commercialBrand: z.string().max(200).optional(),
    status: operationalInputSchema.shape.status.optional(),
    toBranchId: id.optional(),
    reason: reason.optional(),
    confirmation: z.literal(true).optional(),
  })
  .refine(
    (v) => [v.internalName, v.commercialBrand, v.status, v.toBranchId].some((x) => x !== undefined),
    "Nothing to change",
  )
  .refine(
    (v) => (!v.status && !v.toBranchId) || (v.reason && v.confirmation),
    "Status and branch changes need a reason and confirmation",
  );
export type MachineMetadata = z.infer<typeof machineMetadataSchema>;
export const transferInputSchema = transitionInputSchema.extend({
  machineId: id,
  toAccountId: id,
  toBranchId: id,
  commercialDataTransfer: z.strictObject({
    sales: z.boolean(),
    customers: z.boolean(),
    recharges: z.boolean(),
    orders: z.boolean(),
  }),
  authorizationFileIds: z.array(id).max(20),
});
export const assignTemplateSchema = transitionInputSchema.extend({ templateVersionId: id });
export const uploadInputSchema = z.strictObject({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[^/\\]+$/),
  contentType: z.enum(["image/jpeg", "image/png", "application/pdf"]),
  contentBase64: z.string().min(4).max(7_000_000),
});
export type ActivityDefinition = z.infer<typeof activityInputSchema>;
/** Roles an account can invite or assign (UXD-09: the screens show only the delegable ones). */
export const assignableRoleCodeSchema = z.enum(["OW", "TC", "OP", "SA", "AU"]);
export const accountInvitationSchema = z.strictObject({
  email: z.email(),
  displayName: name,
  roleCodes: z.array(assignableRoleCodeSchema).min(1).max(5),
  branchIds: z.array(id).max(100),
  machineIds: z.array(id).max(100),
  // UXD-09: stored only when the invitation creates the identity; never overwrites an existing one.
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{7,32}$/)
    .optional(),
  jobTitle: z.string().trim().min(1).max(120).optional(),
});
export const membershipPermissionsSchema = accountInvitationSchema
  .omit({ email: true, displayName: true, phone: true, jobTitle: true })
  .extend({
    reason,
    overrides: z
      .array(
        z.strictObject({
          permission: z.string().regex(/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/),
          effect: z.enum(["ALLOW", "DENY"]),
        }),
      )
      .max(100),
  });

/** One membership of the account as «Usuarios» lists it (UXD-09). */
export const accountMemberSchema = z.object({
  id: z.string(),
  row_version: z.number().int().positive(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "ENDED"]),
  display_name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  job_title: z.string().nullable(),
  roles: z.array(z.string()),
  is_primary_owner: z.boolean(),
  account_wide: z.boolean(),
  branch_ids: z.array(z.string()),
  machine_ids: z.array(z.string()),
  denies_equipment_changes: z.boolean(),
  last_access_at: z.string().nullable(),
});
export type AccountMember = z.infer<typeof accountMemberSchema>;
/** Rolling windows of 1, 7 and 30 days ending today in the account's time zone. */
export const MEMBER_ACTIVITY_DAYS = { day: 1, week: 7, month: 30 } as const;
export const memberActivityPeriodSchema = z.enum(["day", "week", "month"]);
export type MemberActivityPeriod = z.infer<typeof memberActivityPeriodSchema>;
const memberRecentItem = z.object({
  id: z.string(),
  folio: z.string(),
  machine_code: z.string(),
  state: z.string(),
  at: z.string(),
});
export const accountMemberDetailSchema = z.object({
  member: accountMemberSchema,
  /** True while this is the account's only active Owner: it cannot lose the role nor access. */
  lastActiveOwner: z.boolean(),
  /** The viewer's own membership: the API refuses to change it from here. */
  self: z.boolean(),
  activity: z.object({
    period: memberActivityPeriodSchema,
    from: z.string(),
    timeZone: z.string(),
    maintenanceCompleted: z.number().int().nonnegative(),
    ticketsCreated: z.number().int().nonnegative(),
    ticketsAttended: z.number().int().nonnegative(),
    ordersAssigned: z.number().int().nonnegative(),
    recentWorkOrders: z.array(memberRecentItem),
    recentTickets: z.array(memberRecentItem),
  }),
});
export type AccountMemberDetail = z.infer<typeof accountMemberDetailSchema>;
export type TemplateDefinition = z.infer<typeof templateInputSchema>;

// TASK-F4-18 (RA-01, RF-TPL-013): account-owned catalog entries. Additive to /v1; the
// persisted `data` carries ACCOUNT_CATALOG_DATA_VERSION so future shapes stay readable.
// Version 2 adds optional metadata. Reads still accept version 1 and pre-versioned rows.
export const ACCOUNT_CATALOG_DATA_VERSION = 2 as const;
export const catalogScopeSchema = z.enum(["OFFICIAL", "ACCOUNT"]);
export const accountCatalogKindSchema = z.enum(["component", "characteristic"]);
export const accountCatalogStatusSchema = z.enum(["active", "retired"]);
const frequencyLimit = { days: 3650, weeks: 520, months: 120 } as const;
export const maintenanceFrequencySchema = z
  .strictObject({
    value: z.number().int().min(1),
    unit: z.enum(["days", "weeks", "months"]),
  })
  .refine((v) => v.value <= frequencyLimit[v.unit], "Frequency cannot exceed ten years");
// RA-01-D3: same checklist and evidence shape as template activities; time based only.
export const accountMaintenanceActivitySchema = z
  .strictObject({
    code: activityCode,
    name,
    category: z.enum(["maintenance", "sanitation", "inspection"]),
    defaultFrequency: maintenanceFrequencySchema,
    checklist: checklistSchema,
    executionGuide: executionGuideSchema.optional(),
    evidenceRules: evidenceRulesSchema,
  })
  .refine((v) => requiredEvidenceHasMinimum(v.evidenceRules), "Required evidence needs a minimum");
const accountCatalogDefinition = {
  name,
  description: z.string().trim().min(1).max(1000).optional(),
  unit: z.string().trim().min(1).max(40).optional(),
  maintenanceActivity: accountMaintenanceActivitySchema.optional(),
  ...componentMetadataSchema.shape,
};
const onlyComponentsHaveActivity = (v: { kind: string; maintenanceActivity?: unknown }) =>
  v.kind === "component" || v.maintenanceActivity === undefined;
export const createAccountCatalogEntrySchema = z
  .strictObject({
    code: z.string().regex(/^[A-Z0-9_-]{2,40}$/),
    kind: accountCatalogKindSchema,
    ...accountCatalogDefinition,
  })
  .refine(onlyComponentsHaveActivity, "Only components define a maintenance activity")
  .refine(componentMetadataOnly, "Only components have spare part metadata")
  .refine(sparePartHasDefinition, "Spare parts require description and compatible models");
/** Replaces the editable definition; code and kind are immutable. */
export const updateAccountCatalogEntrySchema = z
  .strictObject(accountCatalogDefinition)
  .refine(sparePartHasDefinition, "Spare parts require description and compatible models");
export const retireAccountCatalogEntrySchema = z.strictObject({
  reason,
  confirmation: z.literal(true),
});
export const accountCatalogQuerySchema = cursorPageRequestSchema
  .extend({ status: accountCatalogStatusSchema.optional() })
  .strict();
export const accountCatalogEntrySchema = z.strictObject({
  id,
  scope: z.literal("ACCOUNT"),
  kind: accountCatalogKindSchema,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  ...componentMetadataSchema.shape,
  unit: z.string().nullable(),
  maintenanceActivity: accountMaintenanceActivitySchema.nullable(),
  status: accountCatalogStatusSchema,
  version: z.number().int().positive(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export const accountCatalogPageSchema = createCursorPageSchema(accountCatalogEntrySchema);
export const accountCatalogOpenApi = {
  entry: z.toJSONSchema(accountCatalogEntrySchema),
  page: z.toJSONSchema(accountCatalogPageSchema),
  query: z.toJSONSchema(accountCatalogQuerySchema, { io: "input" }),
  create: z.toJSONSchema(createAccountCatalogEntrySchema),
  update: z.toJSONSchema(updateAccountCatalogEntrySchema),
  retire: z.toJSONSchema(retireAccountCatalogEntrySchema),
};
export type CatalogScope = z.infer<typeof catalogScopeSchema>;
export type AccountMaintenanceActivity = z.infer<typeof accountMaintenanceActivitySchema>;
export type CreateAccountCatalogEntry = z.infer<typeof createAccountCatalogEntrySchema>;
export type UpdateAccountCatalogEntry = z.infer<typeof updateAccountCatalogEntrySchema>;
export type AccountCatalogQuery = z.infer<typeof accountCatalogQuerySchema>;
export type AccountCatalogEntry = z.infer<typeof accountCatalogEntrySchema>;
export type AccountCatalogPage = z.infer<typeof accountCatalogPageSchema>;

/** Validated projection of the existing /catalogs resource; excludes account ownership data. */
export const catalogEntrySchema = z.strictObject({
  id,
  kind: z.enum(["manufacturer", "system", "component", "characteristic"]),
  code: z.string(),
  scope: catalogScopeSchema,
  status: accountCatalogStatusSchema,
  row_version: z.number().int().positive(),
  data: z.strictObject({
    schemaVersion: z.union([z.literal(1), z.literal(2)]).optional(),
    code: z.string().optional(),
    kind: z.string().optional(),
    name: z.string(),
    description: z.string().nullable().optional(),
    unit: z.string().nullable().optional(),
    maintenanceActivity: accountMaintenanceActivitySchema.optional(),
    ...componentMetadataSchema.shape,
  }),
});
export type CatalogEntry = z.infer<typeof catalogEntrySchema>;
export const catalogOpenApi = {
  list: z.toJSONSchema(catalogEntrySchema.array()),
  entry: z.toJSONSchema(catalogEntrySchema),
  create: z.toJSONSchema(catalogInputSchema),
  update: z.toJSONSchema(updateOfficialCatalogEntrySchema),
  retire: z.toJSONSchema(retireAccountCatalogEntrySchema),
};

// TASK-F4-19 (RA-01, RF-TPL-014): components configured on each machine. Origin is derived by
// the server from the template and the catalog scope; clients never send it.
export const machineComponentOriginSchema = z.enum([
  "TEMPLATE_DEFAULT",
  "TEMPLATE_OPTIONAL",
  "ACCOUNT_CUSTOM",
]);
export const machineComponentStatusSchema = z.enum(["active", "inactive"]);
export const addMachineComponentSchema = z.strictObject({
  componentCatalogId: id,
  reason,
  confirmation: z.literal(true),
});
export const machineComponentTransitionSchema = z.strictObject({
  reason,
  confirmation: z.literal(true),
});
/** Installation facts are independent from the configuration's validity period. */
export const updateMachineComponentSchema = z
  .strictObject({
    model: z.string().trim().min(1).max(200).nullable(),
    installedOn: z.iso.date().nullable(),
    warrantyUntil: z.iso.date().nullable(),
    reason,
    confirmation: z.literal(true),
  })
  .refine(
    (value) =>
      !value.installedOn || !value.warrantyUntil || value.warrantyUntil >= value.installedOn,
    { message: "Warranty cannot end before installation", path: ["warrantyUntil"] },
  );
export const machineComponentConfigSchema = z.strictObject({
  id,
  machineId: id,
  componentCatalogId: id,
  /** Null when the component belongs to another account (history kept after a transfer). */
  component: z
    .strictObject({
      code: z.string(),
      name: z.string(),
      scope: catalogScopeSchema,
      status: accountCatalogStatusSchema,
      description: z.string().nullable().optional(),
      ...componentMetadataSchema.shape,
    })
    .nullable(),
  origin: machineComponentOriginSchema,
  status: machineComponentStatusSchema,
  validFrom: z.iso.datetime({ offset: true }),
  validTo: z.iso.datetime({ offset: true }).nullable(),
  /** Null for versions recorded before the active account owned the machine. */
  actorId: id.nullable(),
  reason: z.string().nullable(),
  version: z.number().int().positive(),
  model: z.string().nullable().optional(),
  installedOn: z.iso.date().nullable().optional(),
  warrantyUntil: z.iso.date().nullable().optional(),
});
export const machineComponentsSchema = z.strictObject({
  installations: z
    .array(
      z.strictObject({
        id: z.uuid(),
        componentCatalogId: z.uuid(),
        orderId: z.uuid(),
        folio: z.string(),
        lot: z.string(),
        installedOn: z.iso.date(),
        createdAt: z.iso.datetime(),
        action: z.enum(["review", "correct", "cancel", "reopen"]),
      }),
    )
    .optional(),
  machineId: id,
  current: z.array(machineComponentConfigSchema),
  history: z.array(machineComponentConfigSchema),
});
export const machineComponentsOpenApi = {
  config: z.toJSONSchema(machineComponentConfigSchema),
  components: z.toJSONSchema(machineComponentsSchema),
  add: z.toJSONSchema(addMachineComponentSchema),
  transition: z.toJSONSchema(machineComponentTransitionSchema),
  update: z.toJSONSchema(updateMachineComponentSchema),
};
export type MachineComponentOrigin = z.infer<typeof machineComponentOriginSchema>;
export type MachineComponentConfig = z.infer<typeof machineComponentConfigSchema>;
export type MachineComponents = z.infer<typeof machineComponentsSchema>;

const conditionStamp = z.object({
  changedAt: z.iso.datetime({ offset: true }).nullable(),
  reason: z.string().nullable(),
});
export const machineConditionDatesSchema = z.object({
  operational: conditionStamp,
  technical: conditionStamp,
  sanitary: conditionStamp,
  publication: conditionStamp,
});
export type MachineConditionDates = z.infer<typeof machineConditionDatesSchema>;
export const machineConditionDatesOpenApi = z.toJSONSchema(machineConditionDatesSchema);

// TASK-F4-20 (RA-01, RF-TPL-015): client frequencies. The template keeps the factory value;
// overrides apply per account or per machine and resolve machine → account → template.
export const frequencyScopeSchema = z.enum(["ACCOUNT", "MACHINE"]);
export const frequencySourceSchema = z.enum(["TEMPLATE", "ACCOUNT", "MACHINE"]);
export const frequencyActivityTypeSchema = z.enum(["MAINTENANCE", "SANITATION"]);
/** Template activity: componentCatalogId null. Component activity (RA-01-D3): its catalog id. */
const frequencyTarget = {
  activityCode,
  componentCatalogId: id.nullable(),
};
export const setFrequencyOverrideSchema = z.strictObject({
  ...frequencyTarget,
  frequency: maintenanceFrequencySchema,
  alertLead: maintenanceFrequencySchema.nullable(),
  /** RA-01-D1: required when the frequency differs from the ICE24 factory value. */
  warrantyWarningAcknowledged: z.literal(true).optional(),
  reason,
  confirmation: z.literal(true),
});
/**
 * "Restore factory values": by component, by activity, or (without filters) every override of
 * the machine or the account. Filters combine: component and activity narrow to one target.
 */
export const resetFrequencyOverridesSchema = z.strictObject({
  componentCatalogId: id.optional(),
  activityCode: activityCode.optional(),
  reason,
  confirmation: z.literal(true),
});
const frequencyValue = z.strictObject({
  value: z.number().int().positive(),
  unit: z.enum(["days", "weeks", "months"]),
});
export const frequencyOverrideSchema = z.strictObject({
  id,
  scope: frequencyScopeSchema,
  machineId: id.nullable(),
  componentCatalogId: id.nullable(),
  activityCode: z.string(),
  activityType: frequencyActivityTypeSchema,
  frequency: frequencyValue,
  alertLead: frequencyValue.nullable(),
  /** Factory values in force when the override was recorded (one per template in use). */
  factoryFrequencies: z.array(frequencyValue),
  warrantyWarningAcknowledgedAt: z.iso.datetime({ offset: true }).nullable(),
  validFrom: z.iso.datetime({ offset: true }),
  validTo: z.iso.datetime({ offset: true }).nullable(),
  actorId: id,
  reason: z.string(),
  version: z.number().int().positive(),
});
export const frequencyOverridesSchema = z.strictObject({
  current: z.array(frequencyOverrideSchema),
});
export const resetFrequencyOverridesResultSchema = z.strictObject({
  closed: z.array(frequencyOverrideSchema),
});
export const effectiveFrequencySchema = z.strictObject({
  ...frequencyTarget,
  activityName: z.string(),
  activityType: frequencyActivityTypeSchema,
  frequency: frequencyValue,
  alertLead: frequencyValue.nullable(),
  source: frequencySourceSchema,
  alertSource: frequencySourceSchema.nullable(),
  factory: z.strictObject({ frequency: frequencyValue, alertLead: frequencyValue.nullable() }),
  /** True when the effective value differs from the factory value (warranty warning). */
  differsFromFactory: z.boolean(),
  /** True when the factory value comes from an ICE24 template (warranty applies). */
  warrantyApplies: z.boolean(),
  accountOverride: frequencyOverrideSchema.nullable(),
  machineOverride: frequencyOverrideSchema.nullable(),
});
export const machineFrequenciesSchema = z.strictObject({
  machineId: id,
  items: z.array(effectiveFrequencySchema),
});
export const frequencyOverridesOpenApi = {
  set: z.toJSONSchema(setFrequencyOverrideSchema),
  reset: z.toJSONSchema(resetFrequencyOverridesSchema),
  override: z.toJSONSchema(frequencyOverrideSchema),
  overrides: z.toJSONSchema(frequencyOverridesSchema),
  resetResult: z.toJSONSchema(resetFrequencyOverridesResultSchema),
  machineFrequencies: z.toJSONSchema(machineFrequenciesSchema),
};
export type FrequencyScope = z.infer<typeof frequencyScopeSchema>;
export type FrequencyActivityType = z.infer<typeof frequencyActivityTypeSchema>;
export type SetFrequencyOverride = z.infer<typeof setFrequencyOverrideSchema>;
export type FrequencyOverride = z.infer<typeof frequencyOverrideSchema>;
export type FrequencyOverrides = z.infer<typeof frequencyOverridesSchema>;
export type ResetFrequencyOverridesResult = z.infer<typeof resetFrequencyOverridesResultSchema>;
export type EffectiveFrequency = z.infer<typeof effectiveFrequencySchema>;
export type MachineFrequencies = z.infer<typeof machineFrequenciesSchema>;

// TASK-F4-22 (RA-01): account configuration "apply to all my machines of a model". The values
// are machine overrides written on every non-retired machine of the model in one transaction, so
// the resolution order machine → account → template (F4-20) and the recalculation (F4-21) hold.
export const applyModelFrequencySchema = z.strictObject({
  activityCode,
  frequency: maintenanceFrequencySchema,
  alertLead: maintenanceFrequencySchema.nullable(),
  /** RA-01-D1: required when the frequency differs from the ICE24 factory value. */
  warrantyWarningAcknowledged: z.literal(true).optional(),
  reason,
  confirmation: z.literal(true),
});
/** Restore factory values on the machines of a model: one activity or every activity. */
export const resetModelFrequenciesSchema = z.strictObject({
  activityCode: activityCode.optional(),
  reason,
  confirmation: z.literal(true),
});
export const applyModelFrequencyResultSchema = z.strictObject({
  applied: z.array(frequencyOverrideSchema),
  /** Machines of the model whose template does not have the activity. */
  skippedMachineIds: z.array(id),
});
export const modelFrequencyMachineSchema = z.strictObject({
  machineId: id,
  machineCode: z.string(),
  frequency: frequencyValue,
  alertLead: frequencyValue.nullable(),
  source: frequencySourceSchema,
  differsFromFactory: z.boolean(),
  machineOverride: frequencyOverrideSchema.nullable(),
});
export const modelFrequencySchema = z.strictObject({
  activityCode: z.string(),
  activityName: z.string(),
  activityType: frequencyActivityTypeSchema,
  /** ICE24 factory values of the templates in use by the model's machines. */
  factoryFrequencies: z.array(frequencyValue),
  accountOverride: frequencyOverrideSchema.nullable(),
  machines: z.array(modelFrequencyMachineSchema),
});
export const modelFrequenciesSchema = z.strictObject({
  modelId: id,
  machineCount: z.number().int().nonnegative(),
  items: z.array(modelFrequencySchema),
});
/**
 * What the viewer may change in components and frequencies (RA-01-D2), for the UI only: the API
 * re-checks every write. `machineBranches` is "ALL" for the account-wide owner, the branches of
 * an Operator, or [] for read-only roles. Independent of the account access mode.
 */
export const equipmentConfigurationAccessSchema = z.strictObject({
  accountCatalog: z.boolean(),
  accountFrequencies: z.enum(["edit", "read", "hidden"]),
  machineBranches: z.union([z.literal("ALL"), z.array(id)]),
});
export const modelFrequenciesOpenApi = {
  apply: z.toJSONSchema(applyModelFrequencySchema),
  reset: z.toJSONSchema(resetModelFrequenciesSchema),
  applyResult: z.toJSONSchema(applyModelFrequencyResultSchema),
  model: z.toJSONSchema(modelFrequenciesSchema),
};
export type ApplyModelFrequency = z.infer<typeof applyModelFrequencySchema>;
export type ApplyModelFrequencyResult = z.infer<typeof applyModelFrequencyResultSchema>;
export type ModelFrequencies = z.infer<typeof modelFrequenciesSchema>;
export type ModelFrequency = z.infer<typeof modelFrequencySchema>;
export type EquipmentConfigurationAccess = z.infer<typeof equipmentConfigurationAccessSchema>;

// UXD-04: validated reads for the machine detail.
export const machineDetailSchema = z.object({
  model_id: z.uuid().nullish(),
  id: z.string().uuid(),
  machine_code: z.string(),
  branch_id: z.string().uuid(),
  row_version: z.number().int().positive(),
  data: z.object({
    internalName: z.string().optional(),
    commercialBrand: z.string().optional(),
    serialNumber: z.string().optional(),
  }),
  operational_status: z
    .enum(["available", "off", "maintenance", "out_of_service", "suspended", "retired"])
    .nullable(),
  technical_status: z
    .enum(["optimal", "preventive_attention", "attention_required", "critical"])
    .nullish(),
  sanitary_status: z
    .enum(["up_to_date", "expiring_soon", "attention_required", "corrective_action", "restricted"])
    .nullish(),
  publication_status: z.enum(["private", "pending", "published", "withdrawn"]).nullish(),
  branchName: z.string().nullish(),
  modelName: z.string().nullish(),
  timezone: z.string().nullish(),
  installed_at: z.string().nullish(),
  conditionDates: machineConditionDatesSchema.optional(),
});
export type MachineDetail = z.infer<typeof machineDetailSchema>;
export const machineAccessSchema = z.object({
  canManage: z.boolean(),
  hasMfa: z.boolean(),
  accessMode: z.string(),
  configuration: equipmentConfigurationAccessSchema.optional(),
  accountWide: z.boolean().default(false),
  /** UXD-09: roles this context may invite or assign; empty without membership management. */
  assignableRoles: z.array(assignableRoleCodeSchema).default([]),
});
export type MachineAccess = z.infer<typeof machineAccessSchema>;
export const machineBranchSchema = z.object({
  id: z.string(),
  status: z.string(),
  data: z.object({ name: z.string() }),
});
export const machineTransferSchema = z.object({
  id: z.string(),
  machine_id: z.string(),
  status: z.string(),
  folio: z.string(),
});
export type MachineBranch = z.infer<typeof machineBranchSchema>;
export type MachineTransfer = z.infer<typeof machineTransferSchema>;
export const machineHistoryRowSchema = z.object({
  id: z.string().optional(),
  status: z.string().optional(),
  due_at: z.string().nullish(),
  occurred_at: z.string().optional(),
  valid_from: z.string().optional(),
  valid_to: z.string().nullish(),
  event_type: z.string().optional(),
  reason: z.string().optional(),
  kind: z.string().optional(),
  component_catalog_id: z.string().optional(),
  definition: z
    .object({
      name: z.string().optional(),
      schedule: z
        .object({
          frequency: frequencyValue,
          source: z.enum(["TEMPLATE", "ACCOUNT", "MACHINE"]),
        })
        .optional(),
    })
    .optional(),
});
