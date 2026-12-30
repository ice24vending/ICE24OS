import { cancelDemoTransfer, transferEvents, transferRows } from "./transfers";
import { demoAdministrationResponse } from "./administration";
import { demoCatalogResponse } from "./catalog";
import { authorize, canDelegateRole, type AuthorizationDecision } from "@ice24/authorization";
import {
  SYSTEM_ACTOR_ID,
  MACHINE_OVERVIEW_PAGE_SIZE,
  machineOverviewQuerySchema,
  accountCatalogQuerySchema,
  contextFocusSchema,
  notificationQuerySchema,
  auditQuerySchema,
  auditSearchCodes,
  auditCursorSchema,
  jobQuerySchema,
  jobStatusSchema,
  type ErrorCode,
} from "@ice24/contracts";

import {
  DEMO_ACCOUNTS,
  DEMO_MODELS,
  at,
  demoContextId,
  demoIds,
  demoMembershipId,
  demoUserId,
  type DemoAccount,
  type DemoAccountKey,
  type DemoMachine,
} from "./fixtures";
import {
  DEMO_PERSONAS,
  PERMISSION_CLASSIFICATION,
  demoSubject,
  grantsFor,
  type DemoPersonaKey,
  type PermissionCode,
} from "./personas";
import type { DemoState } from "./state";
import { demoMaintenanceResponse } from "./scheduled-maintenance";
import { demoTicketsResponse } from "./tickets";
import { demoWorkOrdersResponse } from "./work-orders";
import { demoOfflineResponse } from "./offline-orders";
import { demoBillingPeriod, demoBranchesResponse } from "./branches";
import { machineAttention, machineOverview, machinesAttention } from "./machines";
import { demoMachineDetailResponse } from "./machine-detail";
import { demoProfile, demoProfileResponse } from "./profile";
import { demoFieldExecution } from "./field-execution";
import { demoEvidenceResponse } from "./field-evidence";
import { demoFilesResponse } from "./files";
import { demoMemberDetail, demoMembers } from "./members";
import { demoPaymentsResponse } from "./subscription";
import { MONTHLY_BRANCH_PRICE } from "./branch-pricing";
import { operationRecordLimit } from "./summary-fixtures";
import {
  equipmentAccount,
  equipmentAccountCatalog,
  equipmentAccountFrequencies,
  equipmentCatalog,
  equipmentComponents,
  equipmentFrequencies,
  equipmentMachine,
  equipmentModelFrequencies,
  equipmentSchedules,
  equipmentModules,
} from "./equipment";

/**
 * In-process stand-in for the private API while the demo mode is on (F6-00). It answers the
 * paths the private web calls, with the fixtures of the selected persona and account, and
 * decides every access with the real `authorize()` — the same denials (403, ACCOUNT_READ_ONLY)
 * the API would return. Writes are authorized but never stored: the demo is a review tool.
 */
export const DEMO_SLOW_MS = 2_500;
const TIME_ZONE = "America/Mexico_City";

interface Scope {
  readonly account: DemoAccount;
  readonly branchIds: readonly string[];
  readonly machineIds: readonly string[];
}

/** Branch administrators reach one branch; technicians, the machines of that branch. */
function scopeFor(state: DemoState, accountKey: DemoAccountKey): Scope {
  const account = DEMO_ACCOUNTS[accountKey];
  const branch =
    accountKey === state.account ? state.branch : (account.branches[0]?.id ?? state.branch);
  const scope = DEMO_PERSONAS[state.persona].scope;
  return {
    account,
    branchIds: scope === "BRANCH" ? [branch] : [],
    machineIds:
      scope === "MACHINE"
        ? account.machines.filter((machine) => machine.branchId === branch).map((m) => m.id)
        : [],
  };
}

class DemoRequest {
  readonly persona;
  readonly scope;
  readonly subject;
  constructor(
    readonly state: DemoState,
    readonly now: number,
  ) {
    this.persona = DEMO_PERSONAS[state.persona];
    this.scope = scopeFor(state, state.account);
    this.subject = demoSubject({
      persona: this.persona,
      userId: demoUserId(state.persona),
      membershipId: demoMembershipId(state.persona, state.account),
      accountId: this.scope.account.id,
      mode: state.mode,
      branchIds: this.scope.branchIds,
      machineIds: this.scope.machineIds,
    });
  }
  get account() {
    return this.scope.account;
  }
  authorize(
    permission: PermissionCode,
    operation: "READ" | "WRITE",
    target: { branchId?: string; machineId?: string } = {},
  ): AuthorizationDecision {
    if (
      this.state.maintenance === "deactivated" ||
      (permission.startsWith("maintenance.") &&
        (this.state.maintenance === "disabled" ||
          (this.state.persona === "technician" && this.state.maintenance === "revoked")))
    )
      return { allowed: false, reason: "action_not_granted" };
    return authorize(this.subject, {
      accountId: this.account.id,
      permission,
      classification: PERMISSION_CLASSIFICATION[permission],
      operation,
      ...target,
    });
  }
  can(permission: PermissionCode, target: { branchId?: string; machineId?: string } = {}) {
    return this.authorize(permission, "READ", target).allowed;
  }
  /** Machines the persona reaches: all for account roles, by branch or by assignment otherwise. */
  get machines(): readonly DemoMachine[] {
    if (this.state.maintenance === "operation-empty") return [];
    const machines = this.account.machines.slice(0, operationRecordLimit(this.state));
    return machines.filter(
      (machine) =>
        this.subject.accountWide ||
        this.scope.branchIds.includes(machine.branchId) ||
        this.scope.machineIds.includes(machine.id),
    );
  }
  get branches() {
    return this.account.branches.filter(
      (branch) =>
        this.subject.accountWide ||
        this.scope.branchIds.includes(branch.id) ||
        this.machines.some((machine) => machine.branchId === branch.id),
    );
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const failure = (status: number, code: ErrorCode, message: string, now: number) =>
  json(
    {
      error: {
        code,
        message,
        correlationId: demoIds.correlation(999),
        timestamp: new Date(now).toISOString(),
      },
    },
    status,
  );

/** The API's answer to a denial: read-only has its own code so screens explain the cause. */
const denied = (decision: AuthorizationDecision, now: number) =>
  decision.allowed
    ? null
    : decision.reason === "account_read_only"
      ? failure(403, "ACCOUNT_READ_ONLY", "The account is read-only", now)
      : failure(403, "FORBIDDEN", "Forbidden", now);

const localTime = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(new Date(iso));

// ---------------------------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------------------------

export function accessContext(state: DemoState, accountKey: DemoAccountKey, now: number) {
  const scope = scopeFor(state, accountKey);
  return {
    id: demoContextId(state.persona, accountKey),
    accountId: scope.account.id,
    accountName: scope.account.name,
    membershipId: demoMembershipId(state.persona, accountKey),
    membershipStatus: "ACTIVE" as const,
    accessMode: accountKey === state.account ? state.mode : ("ACTIVE" as const),
    roleCodes: [DEMO_PERSONAS[state.persona].role],
    branchIds: [...scope.branchIds],
    machineIds: [...scope.machineIds],
    issuedAt: at(now, 0, -1),
    expiresAt: at(now, 0, 11),
  };
}

/** Same rule as the API's `contextCapabilities`: codes the context may read with. */
export const capabilities = (request: DemoRequest) => ({
  permissions: request.subject.permissions
    .map((grant) => grant.code as PermissionCode)
    .filter((code) => request.can(code)),
  mfaVerified: request.subject.assuranceLevel === "aal2",
  accountWide: request.subject.accountWide,
});

export function subscriptionView(request: DemoRequest) {
  const { account, state, now } = request;
  const owner = demoUserId("owner");
  const period = account.isDemo ? null : demoBillingPeriod(request);
  const common = {
    id: demoIds.subscription(account.key === "polar" ? 1 : 2),
    accountId: account.id,
    provider: "stripe" as const,
    planCode: "ICE24_MENSUAL",
    price: { amountMinor: MONTHLY_BRANCH_PRICE, currency: "MXN" as const },
    cancelAtPeriodEnd: false,
    version: 3,
    createdAt: at(now, -90),
    updatedAt: at(now, -12),
    audit: {
      createdAt: at(now, -90),
      createdBy: owner,
      updatedAt: at(now, -12),
      updatedBy: null,
      version: 3,
    },
    accessMode: state.mode,
  };
  return account.isDemo
    ? {
        ...common,
        providerCustomerId: null,
        providerSubscriptionId: null,
        status: state.mode === "READ_ONLY" ? ("read_only" as const) : ("demo" as const),
        currentPeriodStart: null,
        currentPeriodEnd: null,
        isDemo: true,
        demoExpiresAt: state.mode === "READ_ONLY" ? at(now, -1) : at(now, 14),
      }
    : {
        ...common,
        providerCustomerId: `cus_demo_${account.key}`,
        providerSubscriptionId: `sub_demo_${account.key}`,
        status: state.mode === "READ_ONLY" ? ("payment_failed" as const) : ("active" as const),
        currentPeriodStart: period!.start,
        currentPeriodEnd: period!.end,
        isDemo: false,
        demoExpiresAt: null,
      };
}

function placeOf(request: DemoRequest, resource?: { type: string; id: string }) {
  const machine = request.machines.find((item) => item.id === resource?.id);
  return machine ? `${machine.code} · ${machine.name}` : null;
}

type NotificationStatus = "unread" | "read" | "acknowledged" | "in_progress" | "resolved";

function notification(
  request: DemoRequest,
  n: number,
  input: {
    type: string;
    priority: "info" | "warning" | "high" | "critical";
    title: string;
    message: string;
    status: NotificationStatus;
    days: number;
    resource?: { type: string; id: string };
    action?: { href: string; label: string };
    conditionOpen?: boolean;
  },
) {
  const occurredAt = at(request.now, input.days);
  const reached = (status: NotificationStatus) =>
    ["read", "acknowledged", "in_progress", "resolved"].indexOf(input.status) >=
    ["read", "acknowledged", "in_progress", "resolved"].indexOf(status)
      ? at(request.now, input.days, 1)
      : null;
  return {
    id: demoIds.notification(n),
    type: input.type,
    priority: input.priority,
    title: input.title,
    message: input.message,
    recipientUserId: request.subject.userId,
    ...(input.resource ? { relatedResource: input.resource } : {}),
    place: placeOf(request, input.resource),
    status: input.status,
    pinned:
      input.priority === "critical" && input.status !== "resolved" && !reached("acknowledged"),
    sentChannels: ["in_app" as const],
    escalationLevel: 0,
    ...(input.action ? { action: input.action } : {}),
    occurredAt,
    readAt: input.status === "unread" ? null : reached("read"),
    acknowledgedAt: reached("acknowledged"),
    inProgressAt: reached("in_progress"),
    resolvedAt: input.status === "resolved" ? at(request.now, input.days, 1) : null,
    attentionResource: null,
    resolutionResource: null,
    conditionOpen: input.conditionOpen ?? false,
    emailDelivery: null,
    audit: {
      createdAt: occurredAt,
      createdBy: SYSTEM_ACTOR_ID,
      updatedAt: occurredAt,
      updatedBy: SYSTEM_ACTOR_ID,
      version: 1,
    },
  };
}

export function notifications(request: DemoRequest) {
  if (request.state.maintenance === "operation-empty") return [];
  const { account, state } = request;
  const items = [];
  if (state.mode === "READ_ONLY" && !account.isDemo && request.can("notifications.billing-alerts"))
    items.push(
      notification(request, 1, {
        type: "subscription.payment_failed",
        priority: "critical",
        title: "Stripe rechazó el pago de la suscripción",
        message: "La cuenta quedó en modo lectura hasta que se regularice el pago.",
        status: "unread",
        days: 0,
        action: { href: "/subscription", label: "Ver suscripción" },
        conditionOpen: true,
      }),
    );
  if (state.maintenance === "operation" && request.machines[0]) {
    items.push(
      notification(request, 20, {
        type: "machine.failure",
        priority: "critical",
        title: "Revisar temperatura de salida",
        message: "La temperatura requiere revisión del técnico asignado.",
        status: "read",
        days: 0,
        resource: { type: "machine", id: request.machines[0].id },
        action: { href: "/maintenance/tickets", label: "Ver tickets" },
        conditionOpen: true,
      }),
    );
    items.push(
      notification(request, 21, {
        type: "maintenance.review",
        priority: "high",
        title: "Revisión de mantenimiento registrada",
        message: "La revisión del filtro ya tiene enterado.",
        status: "acknowledged",
        days: -1,
      }),
    );
  }
  const down = request.machines.find((machine) => machine.status === "out_of_service");
  if (down)
    items.push(
      notification(request, 2, {
        type: "machine.out_of_service",
        priority: state.maintenance === "alert-announcement" ? "critical" : "high",
        title: `${down.name} está fuera de servicio`,
        message: "El técnico reportó una falla en el compresor. Revisa la orden abierta.",
        status: "unread",
        days: 0,
        resource: { type: "machine", id: down.id },
        action: { href: "/machines", label: "Ver máquina" },
        conditionOpen: true,
      }),
    );
  const first = request.machines[0];
  if (first)
    items.push(
      notification(request, 3, {
        type: "maintenance.due_soon",
        priority: "warning",
        title: `Mantenimiento próximo: ${first.name}`,
        message: "La limpieza del condensador vence en 3 días.",
        status: "read",
        days: -1,
        resource: { type: "machine", id: first.id },
      }),
    );
  items.push(
    notification(request, 4, {
      type: "file.scan_clean",
      priority: "info",
      title: "Evidencia revisada",
      message: "La foto de la sanitización pasó la revisión antimalware.",
      status: "resolved",
      days: -2,
    }),
  );
  return items;
}

export function notificationSummary(items: ReturnType<typeof notifications>) {
  const count = (status: NotificationStatus) => items.filter((n) => n.status === status).length;
  return {
    badge: count("unread"),
    unread: count("unread"),
    pinned: items.filter((n) => n.pinned).length,
    acknowledged: count("acknowledged"),
    inProgress: count("in_progress"),
    resolved: count("resolved"),
  };
}

const JOB_SPECS = [
  {
    type: "SCHEDULE_RECALC",
    status: "SUCCEEDED",
    eventType: "MachineFrequenciesChanged",
    attempts: 1,
    errorCode: null,
    errorDetail: null,
  },
  {
    type: "FILE_SCAN",
    status: "RUNNING",
    eventType: "FileUploaded",
    attempts: 1,
    errorCode: null,
    errorDetail: null,
  },
  {
    type: "EMAIL_DELIVERY",
    status: "DEAD_LETTER",
    eventType: "NotificationCreated",
    attempts: 5,
    errorCode: "PROVIDER_UNAVAILABLE",
    errorDetail: "El proveedor de correo no respondió después de 5 intentos.",
  },
  {
    type: "SUBSCRIPTION_RECONCILE",
    status: "RETRY_WAIT",
    eventType: null,
    attempts: 2,
    errorCode: "DEPENDENCY_TIMEOUT",
    errorDetail: "Stripe tardó más de lo permitido; se reintentará.",
  },
  {
    type: "DOMAIN_EVENT",
    status: "QUEUED",
    eventType: "MachineRegistered",
    attempts: 0,
    errorCode: null,
    errorDetail: null,
  },
  {
    type: "SCHEDULED_TASK",
    status: "FAILED",
    eventType: "CloseReportPeriod",
    attempts: 3,
    errorCode: "DEPENDENCY_TIMEOUT",
    errorDetail:
      "El cierre del periodo no pudo completarse. Revisa la disponibilidad del servicio.",
  },
] as const;

export function jobs(request: DemoRequest) {
  if (request.state.scenario === "empty") return [];
  const { account, now } = request;
  return JOB_SPECS.map((spec, index) => {
    const n = (account.key === "polar" ? 0 : 10) + index + 1;
    const finished = spec.status === "SUCCEEDED" || spec.status === "DEAD_LETTER";
    return {
      id: demoIds.job(n),
      type: spec.type,
      status: spec.status,
      queue:
        spec.type === "FILE_SCAN"
          ? "file_scans"
          : spec.type === "EMAIL_DELIVERY"
            ? "email_delivery"
            : spec.type === "SCHEDULED_TASK"
              ? "scheduled_tasks"
              : "domain_events",
      accountId: account.id,
      sourceType: spec.type === "FILE_SCAN" ? "FileObject" : "Machine",
      sourceId: account.machines[index % account.machines.length]!.id,
      eventType: spec.eventType,
      attemptCount: spec.attempts,
      maxAttempts: 5,
      manualRetryCount: 0,
      nextAttemptAt: spec.status === "RETRY_WAIT" ? at(now, 0, 1) : null,
      startedAt: spec.status === "QUEUED" ? null : at(now, 0, -2 - index),
      finishedAt: finished ? at(now, 0, -1 - index) : null,
      errorCode: spec.errorCode,
      errorDetail: spec.errorDetail,
      correlationId: demoIds.correlation(n),
      rowVersion: Math.max(1, spec.attempts),
      createdAt: at(now, 0, -3 - index),
      updatedAt: at(now, 0, -1 - index),
    };
  });
}

export function jobDetail(job: ReturnType<typeof jobs>[number]) {
  const transitions = [
    { from: null, to: "QUEUED" },
    ...(job.status === "QUEUED" ? [] : [{ from: "QUEUED", to: "RUNNING" } as const]),
    ...(["QUEUED", "RUNNING"].includes(job.status)
      ? []
      : [{ from: "RUNNING", to: job.status } as const]),
  ] as const;
  return {
    ...job,
    transitions: transitions.map((transition, index) => ({
      id: demoIds.job(1000 + Number.parseInt(job.id.slice(-12), 16) * 10 + index),
      fromStatus: transition.from,
      toStatus: transition.to,
      attempt: Math.min(index, job.attemptCount),
      errorCode: transition.to === job.status ? job.errorCode : null,
      actorType: "SYSTEM" as const,
      actorUserId: null,
      reason: null,
      correlationId: job.correlationId,
      occurredAt: job.createdAt,
    })),
  };
}

export function auditEvents(request: DemoRequest) {
  if (request.state.scenario === "empty") return [];
  const { account, now } = request;
  // Both demo accounts have at least four machines.
  const [machine, second, third, fourth] = [0, 1, 2, 3].map((i) => account.machines[i]!) as [
    DemoMachine,
    DemoMachine,
    DemoMachine,
    DemoMachine,
  ];
  const last = account.machines.at(-1)!;
  const branch = account.branches.at(-1)!;
  const event = (
    n: number,
    hours: number,
    input: {
      occurredAt?: string;
      actor: DemoPersonaKey | "SYSTEM" | "STRIPE";
      entityType: string;
      operation: string;
      previousValues?: Record<string, string | boolean | number | null>;
      newValues?: Record<string, string | boolean | number | null>;
      reason?: string;
      origin: "WEB" | "WORKER" | "WEBHOOK";
      result?: "SUCCESS" | "DENIED" | "FAILED";
      machineId?: string;
      branchId?: string;
      entityId?: string;
    },
  ) => {
    const occurredAt = input.occurredAt ?? at(now, 0, hours);
    const user = input.actor !== "SYSTEM" && input.actor !== "STRIPE";
    return {
      id: demoIds.audit((account.key === "polar" ? 0 : 100) + n),
      eventVersion: 1 as const,
      occurredAt,
      occurredAtLocal: localTime(occurredAt),
      timeZone: TIME_ZONE,
      actorUserId: user ? demoUserId(input.actor as DemoPersonaKey) : null,
      actorName: user ? DEMO_PERSONAS[input.actor as DemoPersonaKey].displayName : null,
      actorType: user ? ("USER" as const) : (input.actor as "SYSTEM" | "STRIPE"),
      contextSessionId: user ? demoContextId(input.actor as DemoPersonaKey, account.key) : null,
      accountId: account.id,
      branchId: input.branchId ?? null,
      machineId: input.machineId ?? null,
      entityType: input.entityType,
      entityId:
        input.entityId ?? input.machineId ?? demoIds.subscription(account.key === "polar" ? 1 : 2),
      operation: input.operation,
      previousValues: input.previousValues ?? null,
      newValues: input.newValues ?? null,
      reason: input.reason ?? null,
      origin: input.origin,
      ipAddress: user ? "203.0.113.24" : null,
      deviceSummary: user ? { browser: "Chrome", platform: "Windows" } : null,
      result: input.result ?? ("SUCCESS" as const),
      correlationId: demoIds.correlation(
        (account.key === "polar" ? 0 : 100) + (n === 2 ? 1 : n === 13 ? 12 : n),
      ),
      createdAt: occurredAt,
    };
  };
  return [
    event(1, -1, {
      actor: "owner",
      entityType: "MaintenanceFrequencyOverride",
      operation: "FREQUENCY_OVERRIDE_CREATED",
      previousValues: { frequency: "30 días", source: "TEMPLATE" },
      newValues: { frequency: "15 días", source: "MACHINE", warrantyWarningAcknowledged: true },
      reason: "Zona con mucho polvo; se limpia el condensador con mayor frecuencia.",
      origin: "WEB",
      machineId: machine.id,
      branchId: machine.branchId,
    }),
    event(2, -1, {
      actor: "SYSTEM",
      entityType: "ScheduledActivity",
      operation: "SCHEDULE_RECALCULATED",
      newValues: { cancelled: 2, created: 2 },
      origin: "WORKER",
      machineId: machine.id,
      branchId: machine.branchId,
    }),
    event(3, -3, {
      actor: "technician",
      entityType: "FileObject",
      operation: "FILE_UPLOAD_CONFIRMED",
      newValues: { kind: "Evidencia de sanitización", verdict: "CLEAN" },
      origin: "WEB",
      machineId: machine.id,
      branchId: machine.branchId,
    }),
    event(4, -5, {
      actor: "readonly",
      entityType: "Machine",
      operation: "MACHINE_UPDATE",
      reason: "Intento de edición sin permiso.",
      origin: "WEB",
      result: "DENIED",
      machineId: machine.id,
      branchId: machine.branchId,
    }),
    event(5, -26, {
      actor: "STRIPE",
      entityType: "Subscription",
      operation: "SUBSCRIPTION_RENEWED",
      previousValues: { status: "active" },
      newValues: { status: "active" },
      origin: "WEBHOOK",
    }),
    // Older history, so the audit table reads like an account in use for weeks.
    event(6, -30, {
      actor: "admin",
      entityType: "Machine",
      operation: "MACHINE_STATUS_CHANGED",
      previousValues: { status: "available" },
      newValues: { status: "maintenance" },
      reason: "Mantenimiento preventivo del compresor.",
      origin: "WEB",
      machineId: second.id,
      branchId: second.branchId,
    }),
    event(7, -44, {
      actor: "technician",
      entityType: "MaintenanceActivity",
      operation: "ACTIVITY_COMPLETED",
      newValues: { activity: "Limpieza de condensador", minutes: 40 },
      origin: "WEB",
      machineId: second.id,
      branchId: second.branchId,
    }),
    event(8, -52, {
      actor: "owner",
      entityType: "Branch",
      operation: "BRANCH_UPDATED",
      previousValues: { address: "Sin dirección" },
      newValues: { address: branch.address },
      origin: "WEB",
      branchId: branch.id,
      entityId: branch.id,
    }),
    event(9, -60, {
      actor: "SYSTEM",
      entityType: "Notification",
      operation: "NOTIFICATION_CREATED",
      newValues: { kind: "Máquina fuera de servicio", severity: "critical" },
      origin: "WORKER",
      machineId: fourth.id,
      branchId: fourth.branchId,
    }),
    event(10, -63, {
      actor: "technician",
      entityType: "FileObject",
      operation: "FILE_UPLOAD_CONFIRMED",
      newValues: { kind: "Foto de la falla", verdict: "CLEAN" },
      origin: "WEB",
      machineId: fourth.id,
      branchId: fourth.branchId,
    }),
    event(11, -80, {
      actor: "owner",
      entityType: "Membership",
      operation: "MEMBERSHIP_INVITED",
      newValues: { role: "Administrador de sucursal" },
      origin: "WEB",
      entityId: demoMembershipId("admin", account.key),
    }),
    event(12, -100, {
      actor: "admin",
      entityType: "Machine",
      operation: "MACHINE_UPDATE",
      previousValues: { name: "Despachadora 3" },
      newValues: { name: third.name },
      origin: "WEB",
      machineId: third.id,
      branchId: third.branchId,
    }),
    event(13, -120, {
      actor: "SYSTEM",
      entityType: "ScheduledActivity",
      operation: "SCHEDULE_RECALCULATED",
      newValues: { cancelled: 0, created: 4 },
      origin: "WORKER",
      machineId: third.id,
      branchId: third.branchId,
    }),
    event(14, -170, {
      actor: "technician",
      entityType: "FileObject",
      operation: "FILE_UPLOAD_REJECTED",
      newValues: { kind: "Evidencia de sanitización", verdict: "INFECTED" },
      reason: "El análisis detectó un archivo no permitido; se descartó.",
      origin: "WORKER",
      result: "FAILED",
      machineId: third.id,
      branchId: third.branchId,
    }),
    event(15, -240, {
      actor: "owner",
      entityType: "MaintenanceFrequencyOverride",
      operation: "FREQUENCY_OVERRIDE_REMOVED",
      previousValues: { frequency: "10 días", source: "MACHINE" },
      newValues: { frequency: "30 días", source: "TEMPLATE" },
      reason: "Se regresa a la frecuencia de fábrica.",
      origin: "WEB",
      machineId: third.id,
      branchId: third.branchId,
    }),
    event(16, -336, {
      actor: "owner",
      entityType: "Machine",
      operation: "MACHINE_CREATED",
      newValues: { code: last.code, name: last.name },
      origin: "WEB",
      machineId: last.id,
      branchId: last.branchId,
    }),
    ...transferEvents(request).map(({ n, ...change }) =>
      event(n, 0, { ...change, entityType: "EquipmentResource", origin: "WEB" }),
    ),
    event(17, -720, {
      actor: "STRIPE",
      entityType: "Subscription",
      operation: "SUBSCRIPTION_RENEWED",
      previousValues: { status: "active" },
      newValues: { status: "active" },
      origin: "WEBHOOK",
    }),
  ];
}

/** Same permission and scope for list and detail. Correlation only narrows that scope. */
function auditRead(
  request: DemoRequest,
  query: URLSearchParams,
  id?: string,
  global = false,
): Response {
  const refused = denied(
    request.authorize(global ? "audit.global-read" : "audit.read", "READ"),
    request.now,
  );
  if (refused) return refused;
  if (global && (!request.subject.accountWide || request.subject.assuranceLevel !== "aal2"))
    return failure(403, "FORBIDDEN", "Forbidden", request.now);
  const parsed = auditQuerySchema.safeParse(Object.fromEntries(query));
  if (!parsed.success) return failure(400, "VALIDATION_FAILED", "Invalid query", request.now);
  const filters = parsed.data;
  if (!global && filters.accountId && filters.accountId !== request.account.id)
    return failure(403, "FORBIDDEN", "Forbidden", request.now);
  const events = global
    ? (Object.keys(DEMO_ACCOUNTS) as DemoAccountKey[]).flatMap((account) =>
        auditEvents(new DemoRequest({ ...request.state, account }, request.now)),
      )
    : auditEvents(request);
  const scoped = events.filter(
    (event) =>
      global ||
      request.subject.accountWide ||
      (event.branchId !== null && request.subject.branchIds.has(event.branchId)) ||
      (event.machineId !== null && request.subject.machineIds.has(event.machineId)),
  );
  if (id) {
    const event = scoped.find((item) => item.id === id);
    return event ? json(event) : failure(404, "NOT_FOUND", "Not found", request.now);
  }
  // Like the API: account scope reads civil days in the account's zone; global keeps UTC.
  const timeZone = global
    ? (filters.timeZone ?? "UTC")
    : equipmentAccount(request).details.timezone;
  const civilDay = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let cursor: [string, string] | undefined;
  if (filters.cursor) {
    try {
      cursor = auditCursorSchema.parse(
        JSON.parse(Buffer.from(filters.cursor, "base64url").toString("utf8")),
      );
    } catch {
      return failure(400, "VALIDATION_FAILED", "Invalid cursor", request.now);
    }
  }
  const search = filters.search?.toLowerCase();
  const codes = search && auditSearchCodes(search);
  const rows = scoped
    .filter((event) => {
      if (
        search &&
        codes &&
        !event.operation.toLowerCase().includes(search) &&
        !event.entityType.toLowerCase().includes(search) &&
        !codes.operations.includes(event.operation) &&
        !codes.entities.includes(event.entityType)
      )
        return false;
      for (const key of [
        "accountId",
        "branchId",
        "machineId",
        "actorUserId",
        "entityId",
        "entityType",
        "operation",
        "result",
        "correlationId",
      ] as const)
        if (filters[key] && event[key] !== filters[key]) return false;
      const time = Date.parse(event.occurredAt);
      const day = civilDay.format(time);
      return (
        (!filters.fromDate || day >= filters.fromDate) &&
        (!filters.toDate || day <= filters.toDate) &&
        (!filters.from || time >= Date.parse(filters.from)) &&
        (!filters.to || time <= Date.parse(filters.to)) &&
        (!cursor ||
          time < Date.parse(cursor[0]) ||
          (time === Date.parse(cursor[0]) && event.id < cursor[1]))
      );
    })
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id));
  const items = rows.slice(0, filters.limit);
  const last = items.at(-1);
  const hasMore = rows.length > items.length;
  return json({
    timeZone,
    items,
    page: {
      hasMore,
      nextCursor:
        hasMore && last
          ? Buffer.from(
              JSON.stringify([last.occurredAt.replace(/\.(\d{3})Z$/, ".$1000Z"), last.id]),
            ).toString("base64url")
          : null,
    },
  });
}

export function profile(request: DemoRequest) {
  return demoProfile(request);
}

const row = (id: string, fields: Record<string, unknown>) => ({ id, row_version: 1, ...fields });

/** Same flags as `AccountsStore.workspace` and `configurationAccess` of the API. */
export function equipmentWorkspace(request: DemoRequest) {
  const { account, state, subject } = request;
  const machine = (branchId?: string) =>
    request.can("equipment.machine-components-manage", branchId ? { branchId } : {}) &&
    request.can("equipment.machine-frequencies-manage", branchId ? { branchId } : {});
  const accountFrequencies =
    subject.accountWide && request.can("equipment.account-frequencies-manage");
  return {
    demo: account.isDemo
      ? { isDemo: true, demoExpiresAt: subscriptionView(request).demoExpiresAt }
      : { isDemo: false, demoExpiresAt: null },
    accountId: account.id,
    contextId: demoContextId(state.persona, account.key),
    canAdmin: request.can("equipment.admin"),
    canManage: state.mode === "ACTIVE" && request.can("equipment.manage"),
    hasMfa: subject.assuranceLevel === "aal2",
    accessMode: state.mode,
    accountWide: subject.accountWide,
    // Same rule as the API (UXD-09); the demo has no SA role, so it is never offered.
    assignableRoles:
      subject.accountWide && request.can("identity.membership-manage")
        ? (["OW", "TC", "OP", "AU"] as const).filter((role) =>
            canDelegateRole(subject, account.id, grantsFor(role)),
          )
        : [],
    configuration: {
      accountCatalog: subject.accountWide && request.can("equipment.catalog-manage"),
      accountFrequencies: accountFrequencies
        ? "edit"
        : subject.accountWide && !request.can("equipment.machine-frequencies-manage")
          ? "read"
          : "hidden",
      machineBranches:
        subject.accountWide && machine()
          ? "ALL"
          : [...subject.branchIds].filter((branchId) => machine(branchId)).sort(),
    },
  };
}

const branchRows = (request: DemoRequest) =>
  request.branches.map((branch) =>
    row(branch.id, {
      status: "active",
      name: branch.name,
      account_id: request.account.id,
      data: { name: branch.name, address: branch.address, timezone: TIME_ZONE },
    }),
  );

const machineRows = (request: DemoRequest) =>
  request.machines.map((machine) => equipmentMachine(request, machine));

/** Same shape and reach as `IdentityStore.contextFocusOptions` of the API (F6-08). */
const focusOptions = (request: DemoRequest) => ({
  branches: request.branches.map(({ id, name }) => ({ id, name })),
  machines: request.machines.map(({ id, name, code, branchId }) => ({ id, name, code, branchId })),
});

/** The API validates the focus against the persona's reach and audits it; the demo only checks. */
function setFocus(request: DemoRequest, body: unknown): Response {
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof body === "string" ? body : "");
  } catch {
    parsed = undefined;
  }
  const focus = contextFocusSchema.safeParse(parsed);
  if (!focus.success) return failure(400, "VALIDATION_FAILED", "Invalid focus", request.now);
  const { branchId, machineId } = focus.data;
  if (branchId === null && machineId === null) return json(focus.data);
  const refused = denied(request.authorize("equipment.read", "READ"), request.now);
  if (refused) return refused;
  const options = focusOptions(request);
  const machine = options.machines.find((item) => item.id === machineId);
  const reachable =
    (branchId === null || options.branches.some((item) => item.id === branchId)) &&
    (machineId === null ||
      (machine !== undefined && (branchId === null || machine.branchId === branchId)));
  return reachable ? json(focus.data) : failure(404, "NOT_FOUND", "Not found", request.now);
}

// ---------------------------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------------------------

type Handler = (request: DemoRequest, match: RegExpMatchArray, query: URLSearchParams) => Response;

const read =
  (permission: PermissionCode, body: (request: DemoRequest, match: RegExpMatchArray) => unknown) =>
  (request: DemoRequest, match: RegExpMatchArray) =>
    denied(request.authorize(permission, "READ"), request.now) ?? json(body(request, match));

/** EquipmentDatabase first checks equipment.read; its stores then apply resource scope. */
const accountRead =
  (body: (request: DemoRequest) => unknown): Handler =>
  (r) =>
    denied(r.authorize("equipment.read", "READ"), r.now) ??
    (r.subject.accountWide ? json(body(r)) : failure(404, "NOT_FOUND", "Not found", r.now));

const machineRead =
  (body: (request: DemoRequest, machine: DemoMachine) => unknown): Handler =>
  (r, match) => {
    const refused = denied(r.authorize("equipment.read", "READ"), r.now);
    if (refused) return refused;
    const machine = r.machines.find((item) => item.id === match[1]);
    return machine ? json(body(r, machine)) : failure(404, "NOT_FOUND", "Not found", r.now);
  };

const page = <T>(items: readonly T[]) => ({
  items,
  page: { nextCursor: null, hasMore: false },
});

/** Filters and pages the demo alerts like the API, in every scenario (UXD-05 KPIs filter). */
function operationNotificationPage(request: DemoRequest, params: URLSearchParams) {
  const parsed = notificationQuerySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return failure(400, "VALIDATION_FAILED", "Invalid query", request.now);
  const query = parsed.data;
  const rows = notifications(request)
    .filter(
      (n) =>
        (!query.status || n.status === query.status) &&
        (!query.priority || n.priority === query.priority) &&
        (!query.type || n.type === query.type) &&
        (query.pinned === undefined || n.pinned === query.pinned) &&
        (query.urgent === undefined ||
          ["high", "critical"].includes(n.priority) === query.urgent) &&
        (query.unacknowledged === undefined ||
          (n.acknowledgedAt === null && n.status !== "resolved") === query.unacknowledged),
    )
    .sort((a, b) => {
      const rank = (n: typeof a) => ["info", "warning", "high", "critical"].indexOf(n.priority);
      const recent = b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id);
      if (query.sort === "oldest") return -recent;
      if (query.sort === "priority") return rank(b) - rank(a) || recent;
      if (query.sort === "priority-asc") return rank(a) - rank(b) || recent;
      return recent;
    });
  if (query.cursor) rows.splice(0, rows.findIndex((n) => n.id === query.cursor) + 1);
  const items = rows.slice(0, query.limit);
  const hasMore = rows.length > query.limit;
  return json({ items, page: { hasMore, nextCursor: hasMore ? items.at(-1)!.id : null } });
}

const GET_ROUTES: readonly [RegExp, Handler][] = [
  [/^session-contexts\/current$/, (r) => json(accessContext(r.state, r.state.account, r.now))],
  [/^session-contexts\/current\/capabilities$/, (r) => json(capabilities(r))],
  [/^session-contexts\/current\/focus-options$/, read("equipment.read", focusOptions)],
  [
    /^me\/contexts$/,
    (r) => json(Object.keys(DEMO_ACCOUNTS).map((k) => accessContext(r.state, k as never, r.now))),
  ],
  [/^me$/, read("identity.profile-read", profile)],
  [
    /^me\/sessions$/,
    read("identity.profile-read", (r) => [
      {
        id: demoIds.session(1),
        accountId: r.account.id,
        accountName: r.account.name,
        issuedAt: at(r.now, 0, -1),
        expiresAt: at(r.now, 0, 11),
        revokedAt: null,
        current: true,
        deviceSummary: "Navegador de revisión (modo demo)",
      },
    ]),
  ],
  [/^subscription$/, read("subscriptions.read", subscriptionView)],
  [/^audit-events$/, (r, _match, query) => auditRead(r, query)],
  [/^audit-events\/([0-9a-f-]{36})$/, (r, match, query) => auditRead(r, query, match[1])],
  [/^admin\/audit-events$/, (r, _match, query) => auditRead(r, query, undefined, true)],
  [
    /^admin\/audit-events\/([0-9a-f-]{36})$/,
    (r, match, query) => auditRead(r, query, match[1], true),
  ],
  [
    /^admin\/jobs$/,
    (r, _match, query) => {
      const refusal = denied(r.authorize("jobs.admin-read", "READ"), r.now);
      if (refusal) return refusal;
      const parsed = jobQuerySchema.safeParse(Object.fromEntries(query));
      if (!parsed.success) return failure(400, "VALIDATION_FAILED", "Invalid query", r.now);
      const { status, type, queue, limit, cursor, accountId, from, to } = parsed.data;
      const rows = jobs(r).filter(
        (job) =>
          (!status || job.status === status) &&
          (!type || job.type === type) &&
          (!queue || job.queue === queue) &&
          (!accountId || job.accountId === accountId) &&
          (!from || job.createdAt >= from) &&
          (!to || job.createdAt <= to),
      );
      const offset = cursor ? rows.findIndex((job) => job.id === cursor) + 1 : 0;
      const items = rows.slice(offset, offset + limit);
      const hasMore = offset + limit < rows.length;
      return json({ items, page: { hasMore, nextCursor: hasMore ? items.at(-1)!.id : null } });
    },
  ],
  [
    /^admin\/jobs\/([0-9a-f-]{36})$/,
    (r, match) => {
      const decision = denied(r.authorize("jobs.admin-read", "READ"), r.now);
      if (decision) return decision;
      const job = jobs(r).find((candidate) => candidate.id === match[1]);
      return job ? json(jobDetail(job)) : failure(404, "NOT_FOUND", "Not found", r.now);
    },
  ],
  [
    /^admin\/job-queues$/,
    read("jobs.admin-read", (r) => {
      const rows = jobs(r);
      return {
        queues: ["domain_events", "file_scans", "email_delivery", "scheduled_tasks"].map(
          (queue) => ({
            queue,
            deadLetterQueue: queue + "_dlq",
            maxAttempts: 5,
            depth: rows.filter(
              (job) => job.queue === queue && ["QUEUED", "RETRY_WAIT"].includes(job.status),
            ).length,
            oldestSeconds: rows.some(
              (job) => job.queue === queue && ["QUEUED", "RETRY_WAIT"].includes(job.status),
            )
              ? 120
              : null,
            deadLetters: rows.filter((job) => job.queue === queue && job.status === "DEAD_LETTER")
              .length,
            oldestDeadLetterSeconds: null,
          }),
        ),
        jobs: Object.fromEntries(
          jobStatusSchema.options.map((status) => [
            status,
            rows.filter((job) => job.status === status).length,
          ]),
        ),
        outbox: {
          pending: r.state.scenario === "empty" ? 0 : 2,
          failing: 0,
          oldestPendingSeconds: r.state.scenario === "empty" ? null : 180,
        },
      };
    }),
  ],
  [/^admin\/integration-logs$/, read("integration-logs.read", () => page([]))],
  [
    /^notifications\/summary$/,
    read("notifications.read", (r) => ({
      ...notificationSummary(notifications(r)),
      timeZone: equipmentAccount(r).details.timezone,
    })),
  ],
  [
    /^notifications$/,
    (r, _match, query) =>
      denied(r.authorize("notifications.read", "READ"), r.now) ??
      operationNotificationPage(r, query),
  ],
  [
    /^notifications\/([0-9a-f-]{36})$/,
    (r, match) => {
      const item = notifications(r).find((n) => n.id === match[1]);
      return (
        denied(r.authorize("notifications.read", "READ"), r.now) ??
        (item ? json(item) : failure(404, "NOT_FOUND", "Not found", r.now))
      );
    },
  ],
  [/^equipment-workspace$/, read("equipment.read", equipmentWorkspace)],
  [/^branches$/, read("equipment.read", branchRows)],
  [/^machines$/, read("equipment.read", machineRows)],
  [
    /^machines\/overview$/,
    (request, _match, params) => {
      const refused = denied(request.authorize("equipment.read", "READ"), request.now);
      if (refused) return refused;
      const query = machineOverviewQuerySchema.safeParse(Object.fromEntries(params));
      if (!query.success) return failure(400, "VALIDATION_FAILED", "Invalid cursor", request.now);
      const rows = machineOverview(request);
      const start = query.data.cursor
        ? rows.findIndex((row) => row.id === query.data.cursor) + 1
        : 0;
      if (query.data.cursor && !start) return failure(404, "NOT_FOUND", "Not found", request.now);
      return json(rows.slice(start, start + MACHINE_OVERVIEW_PAGE_SIZE));
    },
  ],
  [/^machines\/attention$/, read("equipment.read", machinesAttention)],
  [/^machines\/([0-9a-f-]{36})\/attention$/, machineRead(machineAttention)],
  [/^machines\/([0-9a-f-]{36})$/, machineRead(equipmentMachine)],
  [/^machines\/([0-9a-f-]{36})\/components$/, machineRead(equipmentComponents)],
  [/^machines\/([0-9a-f-]{36})\/frequencies$/, machineRead(equipmentFrequencies)],
  [/^machines\/([0-9a-f-]{36})\/schedules$/, machineRead(equipmentSchedules)],
  [/^account-frequency-overrides$/, read("equipment.read", equipmentAccountFrequencies)],
  [
    /^account-catalog-entries$/,
    (r, _match, query) => {
      const refused = denied(r.authorize("equipment.read", "READ"), r.now);
      if (refused) return refused;
      const parsed = accountCatalogQuerySchema.safeParse(Object.fromEntries(query));
      if (!parsed.success) return failure(400, "VALIDATION_FAILED", "Invalid query", r.now);
      const { status, limit, cursor } = parsed.data;
      const after = cursor === undefined ? null : Buffer.from(cursor, "base64url").toString("utf8");
      if (after !== null && !/^[A-Z0-9_-]{2,40}$/.test(after))
        return failure(400, "VALIDATION_FAILED", "Invalid cursor", r.now);
      const rows = equipmentAccountCatalog(r)
        .filter(
          (entry) => (!status || entry.status === status) && (after === null || entry.code > after),
        )
        .sort((a, b) => a.code.localeCompare(b.code));
      const items = rows.slice(0, limit);
      const hasMore = rows.length > limit;
      return json({
        items,
        page: {
          hasMore,
          nextCursor: hasMore ? Buffer.from(items.at(-1)!.code).toString("base64url") : null,
        },
      });
    },
  ],
  [
    /^technical-models\/([0-9a-f-]{36})\/frequencies$/,
    (r, match) => {
      const refused = denied(r.authorize("equipment.read", "READ"), r.now);
      if (refused) return refused;
      if (!r.subject.accountWide) return failure(403, "FORBIDDEN", "Forbidden", r.now);
      return DEMO_MODELS.some((model) => model.id === match[1])
        ? json(equipmentModelFrequencies(r, match[1]!))
        : failure(404, "NOT_FOUND", "Not found", r.now);
    },
  ],
  [
    /^technical-models$/,
    read("equipment.read", (r) =>
      (r.can("equipment.admin") && r.state.scenario === "empty" ? [] : DEMO_MODELS).map((model) =>
        row(model.id, { status: "active", code: model.code, name: model.name }),
      ),
    ),
  ],
  [/^catalogs$/, read("equipment.read", equipmentCatalog)],
  [/^equipment-requests$/, read("equipment.read", () => [])],
  [/^machine-transfers$/, accountRead(transferRows)],
  [
    /^account-modules$/,
    (r) =>
      denied(r.authorize("equipment.read", "READ"), r.now) ??
      (r.subject.accountWide
        ? json(equipmentModules(r))
        : failure(403, "FORBIDDEN", "Forbidden", r.now)),
  ],
  [/^account-users$/, accountRead(demoMembers)],
  [
    /^account-users\/([0-9a-f-]{36})$/,
    (r, match, query) => {
      const refused =
        denied(r.authorize("equipment.read", "READ"), r.now) ??
        denied(r.authorize("identity.membership-manage", "READ"), r.now);
      if (refused) return refused;
      const detail = r.subject.accountWide
        ? demoMemberDetail(r, match[1]!, query.get("period"))
        : null;
      return detail ? json(detail) : failure(404, "NOT_FOUND", "Not found", r.now);
    },
  ],
  [
    /^accounts\/([0-9a-f-]{36})$/,
    (r, match) => {
      const refused = denied(r.authorize("equipment.read", "READ"), r.now);
      if (refused) return refused;
      return match[1] === r.account.id && r.subject.accountWide
        ? json(equipmentAccount(r))
        : failure(404, "NOT_FOUND", "Not found", r.now);
    },
  ],
];

/** Permission the API checks for each write; unknown writes are denied like the API would. */
const WRITE_PERMISSIONS: readonly [RegExp, PermissionCode][] = [
  [/^tickets$/, "maintenance.tickets-create"],
  [/^work-orders$/, "maintenance.orders-assign"],
  [/^work-orders\/[^/]+\/assignment$/, "maintenance.orders-assign"],
  [/^work-orders\/[^/]+\/transitions$/, "maintenance.orders-execute"],
  [/^work-orders\/[^/]+\/execution$/, "maintenance.orders-execute"],
  [/^work-orders\/[^/]+\/reviews$/, "maintenance.orders-review"],
  [/^tickets\/[^/]+\/diagnosis$/, "maintenance.tickets-edit"],
  [/^notifications\//, "notifications.attend"],
  [/^admin\/jobs\/[^/]+\/retry$/, "jobs.retry"],
  [/^files(\/|$)/, "files.upload"],
  [/^me\/sessions\/revoke-all$/, "identity.session-revoke"],
  [/^subscription\//, "subscriptions.read"],
  [/^account-catalog-entries/, "equipment.catalog-manage"],
  [/^account-frequency-overrides/, "equipment.account-frequencies-manage"],
  [/^machines\/[^/]+\/components/, "equipment.machine-components-manage"],
  [/^machines\/[^/]+\/frequenc/, "equipment.machine-frequencies-manage"],
  [/^(admin\/|technical-models)/, "equipment.admin"],
  [
    /^(account-invitations|account-users\/[^/]+\/permissions|user-associations\/)/,
    "identity.membership-manage",
  ],
  [/^(branches|machines|accounts|account-users|equipment-|machine-transfers)/, "equipment.manage"],
];

function write(request: DemoRequest, path: string, body: unknown): Response {
  if (path === "session-contexts")
    return json({ id: demoContextId(request.state.persona, request.state.account) }, 201);
  // Denials of the shell (F6-07) are accepted but, like every demo write, not stored.
  if (path === "session-contexts/current/navigation-denials")
    return new Response(null, { status: 204 });
  if (path === "session-contexts/current/focus") return setFocus(request, body);
  const permission = WRITE_PERMISSIONS.find(([pattern]) => pattern.test(path))?.[1];
  if (!permission) return failure(403, "FORBIDDEN", "Forbidden", request.now);
  const machineId = /^machines\/([0-9a-f-]{36})/.exec(path)?.[1];
  const machine = request.account.machines.find((candidate) => candidate.id === machineId);
  return (
    denied(
      request.authorize(permission, "WRITE", machine ? { branchId: machine.branchId } : {}),
      request.now,
    ) ??
    // Allowed, but the demo never stores anything: the screen shows its "unavailable" state.
    failure(503, "DEPENDENCY_UNAVAILABLE", "The demo mode does not store changes", request.now)
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reads of the account shell (context, capabilities, profile and `limit=1` probes). "Slow"
 * simulates a slow data service: these stay fast so each screen shows its own loading state;
 * the shell layout waits for them before streaming any page (see the F6-00 report).
 */
const isShellRead = (route: string, query: URLSearchParams) =>
  route.startsWith("session-contexts/current") ||
  route === "me" ||
  route === "me/contexts" ||
  query.get("limit") === "1";

export async function demoApiResponse(
  path: string,
  init: RequestInit,
  state: DemoState,
  now = Date.now(),
): Promise<Response> {
  if (state.network === "offline") throw new TypeError("fetch failed (demo: sin conexión)");
  const url = new URL(path.replace(/^\//, ""), "http://demo.invalid/");
  const route = url.pathname.slice(1);
  if (state.network === "slow" && !isShellRead(route, url.searchParams))
    await sleep(process.env.ICE24_DEMO_CAPTURE_LOADING === "1" ? 15_000 : DEMO_SLOW_MS);
  if (state.network === "error")
    return failure(503, "DEPENDENCY_UNAVAILABLE", "Simulated failure", now);
  if (state.maintenance === "route-downloading" && route.endsWith("/download")) await sleep(1500);
  const request = new DemoRequest(state, now);
  const method = (init.method ?? "GET").toUpperCase();
  if (route.startsWith("files/")) {
    const evidence = demoEvidenceResponse(request, route, init);
    if (evidence) return evidence;
  }
  const catalogResponse = demoCatalogResponse(request, route, init);
  if (catalogResponse) return catalogResponse;
  if (method === "GET" && (route === "files" || /^files\/[0-9a-f-]{36}$/.test(route)))
    return demoFilesResponse(request, route, url.searchParams);
  if (method === "GET" && route === "subscription/payments") return demoPaymentsResponse(request);
  const machineDetail = demoMachineDetailResponse(request, route, init);
  if (machineDetail) return machineDetail;
  if (
    route === "me" ||
    route === "me/activity" ||
    route === "me/mfa" ||
    route === "me/sessions" ||
    route.startsWith("me/sessions/")
  )
    return demoProfileResponse(request, route, init);
  if (
    route === "branches/overview" ||
    /^branches\/[0-9a-f-]{36}(?:\/overview)?$/.test(route) ||
    (route === "branches" && method !== "GET")
  )
    return demoBranchesResponse(request, route, init, url.searchParams);
  if (route.startsWith("synchronization/"))
    return demoOfflineResponse(request, route, init, url.searchParams);
  if (method === "POST" && /^tickets\/[0-9a-f-]{36}\/diagnosis$/.test(route))
    return demoTicketsResponse(request, route, url.searchParams, init);
  // Reading also works in the default demo used by the review gallery. Acknowledgement stays
  // in its explicit review scenario. Both return fictional results without storing changes.
  const transition = /^notifications\/([0-9a-f-]{36})\/(read|acknowledge)$/.exec(route);
  if (
    method === "POST" &&
    transition &&
    (transition[2] === "read" || state.maintenance === "alert-announcement")
  ) {
    const forbidden = denied(request.authorize("notifications.attend", "WRITE"), now);
    if (forbidden) return forbidden;
    const item = notifications(request).find((candidate) => candidate.id === transition[1]);
    if (!item) return failure(404, "NOT_FOUND", "Not found", now);
    const headers = new Headers(init.headers);
    if (!headers.get("idempotency-key"))
      return failure(400, "VALIDATION_FAILED", "Missing key", now);
    const version = headers.get("if-match")?.replace(/^W\//, "").replaceAll('"', "");
    const reading = transition[2] === "read";
    // The stateless demo can acknowledge either the original fixture or its just-confirmed
    // read projection. Other versions still conflict; there is no process-wide mutable state.
    const afterRead =
      !reading && item.status === "unread" && version === String(item.audit.version + 1);
    if (version !== String(item.audit.version) && !afterRead)
      return failure(412, "PRECONDITION_FAILED", "Version changed", now);
    if (reading && item.status !== "unread") return json(item);
    if (!reading && item.status === "acknowledged") return json(item);
    if (!reading && item.status !== "unread" && item.status !== "read")
      return failure(409, "CONFLICT", "The alert has already been acknowledged or resolved", now);
    return json({
      ...item,
      status: reading ? "read" : "acknowledged",
      pinned: reading ? item.pinned : false,
      readAt: item.readAt ?? new Date(now).toISOString(),
      acknowledgedAt: reading ? item.acknowledgedAt : new Date(now).toISOString(),
      audit: {
        ...item.audit,
        version: item.audit.version + (afterRead ? 2 : 1),
        updatedAt: new Date(now).toISOString(),
      },
    });
  }
  if (
    method === "POST" &&
    /^work-orders\/[0-9a-f-]{36}\/(execution|transitions|reviews)$/.test(route)
  ) {
    const result = demoFieldExecution(request, route, init);
    if (result) return result;
  }
  const cancellation = /^machine-transfers\/([0-9a-f-]{36})\/cancel$/.exec(route);
  if (method === "POST" && cancellation) {
    const refused = denied(request.authorize("equipment.manage", "WRITE"), now);
    if (refused) return refused;
    if (!request.subject.accountWide || request.subject.assuranceLevel !== "aal2")
      return failure(403, "FORBIDDEN", "Forbidden", now);
    const result = cancelDemoTransfer(request, cancellation[1]!, init);
    if (result === "missing") return failure(404, "NOT_FOUND", "Not found", now);
    if (result === "invalid") return failure(400, "VALIDATION_FAILED", "Invalid cancellation", now);
    if (result === "version") return failure(412, "PRECONDITION_FAILED", "Version changed", now);
    if (result === "conflict") return failure(409, "CONFLICT", "Invalid transfer state", now);
    return json(result);
  }
  if (method !== "GET") return write(request, route, init.body);
  if (route === "tickets" || route.startsWith("tickets/"))
    return demoTicketsResponse(request, route, url.searchParams);
  if (route === "work-orders" || route.startsWith("work-orders/"))
    return demoWorkOrdersResponse(request, route, url.searchParams);
  if (route.startsWith("maintenance/"))
    return demoMaintenanceResponse(request, route, url.searchParams);
  const administration = demoAdministrationResponse(request, route);
  if (administration) return administration;
  for (const [pattern, handler] of GET_ROUTES) {
    const match = pattern.exec(route);
    if (match) return handler(request, match, url.searchParams);
  }
  return failure(404, "NOT_FOUND", "Not found", now);
}

export { DemoRequest };
