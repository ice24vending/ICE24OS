import {
  usedPartsQuerySchema,
  usedPartsPageSchema,
  workOrderDetailSchema,
  workOrderOptionsSchema,
  workOrderPageSchema,
  workOrderQuerySchema,
  workOrderSchema,
  workOrderExecutionDetailSchema,
  type WorkOrder,
} from "@ice24/contracts";
import { evaluateWorkOrderTransition, workOrderTransitions } from "@ice24/domain";
import { demoPartCatalog } from "./machine-detail";
import { isOperationScenario, operationOrders } from "./summary-fixtures";
import type { DemoRequest } from "./api";
import { demoIds, demoUserId } from "./fixtures";
import {
  demoOrderDefinition,
  demoExecutionDefinition,
  demoGuidedExecutionDefinition,
  sanitation,
} from "./work-order-fixtures";
import {
  demoFieldOrders,
  demoOfflinePackages,
  demoOfflineKey,
  demoReleasedLeases,
} from "./offline-state";
export function demoWorkOrders(request: DemoRequest): WorkOrder[] {
  if (isOperationScenario(request.state)) return operationOrders(request);
  const states = [
    "scheduled",
    "upcoming",
    "overdue",
    "in_progress",
    "completed",
    "with_observations",
    "nonconforming",
    "corrected",
    "cancelled",
  ] as const;
  return request.machines
    .flatMap((machine) =>
      states.map((state, index) =>
        workOrderSchema.parse({
          id: demoIds.job(
            2000 +
              request.account.machines.indexOf(machine) * 10 +
              index +
              (request.state.account === "bajio" ? 1000 : 0),
          ),
          folio: `OT-${String(request.account.machines.indexOf(machine) * 10 + index + 1).padStart(6, "0")}`,
          machineId: machine.id,
          machineCode: machine.code,
          branchId: machine.branchId,
          sourceType: "ticket",
          sourceId: demoIds.request(
            900 +
              request.account.machines.indexOf(machine) +
              (request.state.account === "bajio" ? 100 : 0),
          ),
          ticketId: demoIds.request(
            900 +
              request.account.machines.indexOf(machine) +
              (request.state.account === "bajio" ? 100 : 0),
          ),
          activityId: null,
          assigneeId: demoUserId("technician"),
          assigneeName: "Ana Torres",
          templateId: demoIds.catalog(10),
          templateVersion: 1,
          definition: {
            ...(machine.id === sanitation.machineId && state === "completed"
              ? sanitation.definition
              : request.state.maintenance === "guided" && index === 3
                ? demoGuidedExecutionDefinition
                : index === 3 || index === 4
                  ? demoExecutionDefinition
                  : demoOrderDefinition),
            // Varied criticality fills the board; ids, states and dates stay fixed for other suites.
            criticality: (["critical", "medium", "low", "high"] as const)[
              (request.account.machines.indexOf(machine) + index) % 4
            ]!,
          },
          state,
          // One medium-activity order keeps the critical priority of its source ticket.
          ticketPriority:
            request.account.machines.indexOf(machine) === 0 && index === 1 ? "critical" : undefined,
          dueAt: "2026-11-10T18:00:00.000Z",
          alertAt: "2026-11-03T18:00:00.000Z",
          rowVersion: 1,
          createdAt: "2026-11-03T16:00:00.000Z",
        }),
      ),
    )
    .map(
      (order) =>
        demoOfflinePackages.get(demoOfflineKey(request, order.id))?.order ??
        demoFieldOrders.get(demoOfflineKey(request, order.id))?.order ??
        order,
    );
}
function demoUsedParts(request: DemoRequest, order: WorkOrder) {
  if (request.state.maintenance === "empty") return [];
  if (order.folio === "OT-000005" && order.state === "completed")
    return [
      {
        code: "UV_40W",
        name: "Lámpara ultravioleta de 40 W",
        quantity: 1,
        unit: "pieza",
        lot: "UV-26-04",
        componentCatalogId: demoIds.catalog(request.account.key === "polar" ? 102 : 202),
        installed: true,
      },
      { code: "CINTA", name: "Cinta de sellado", quantity: 2, unit: "m", lot: "C-240" },
    ];
  if (["OT-000006", "OT-000026"].includes(order.folio) && order.state === "with_observations")
    return [
      {
        code: "FILTRO_AGUA",
        name: "Filtro de agua",
        quantity: 1,
        unit: "pieza",
        lot: "FA-2605",
        componentCatalogId: demoIds.catalog(4),
        installed: true,
      },
    ];
  return [];
}
export function demoWorkOrdersResponse(
  request: DemoRequest,
  route: string,
  params: URLSearchParams,
): Response {
  const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "cache-control": "no-store" } });
  if (!request.can("maintenance.orders-read")) return json({}, 403);
  const orders = demoWorkOrders(request);
  if (route === "work-orders/parts") {
    const q = usedPartsQuerySchema.parse(Object.fromEntries(params));
    const rows = orders.flatMap((order) =>
      demoUsedParts(request, order).map((part, i) => ({
        orderId: order.id,
        folio: order.folio,
        machineId: order.machineId,
        machineCode: order.machineCode,
        branchId: order.branchId,
        branchName:
          request.account.branches.find((branch) => branch.id === order.branchId)?.name ??
          "Sucursal",
        date: order.createdAt.slice(0, 10),
        line: i + 1,
        part,
        installed: order.state === "completed" && !!part.installed,
      })),
    );
    const items = rows.filter(
      (item) =>
        (!q.q ||
          [item.part.name, item.part.code, item.folio].some((v) =>
            v.toLowerCase().includes(q.q!.toLowerCase()),
          )) &&
        (!q.date || item.date === q.date) &&
        (!q.machineId || item.machineId === q.machineId) &&
        (!q.branchId || item.branchId === q.branchId) &&
        (!q.installed || item.installed),
    );
    return json(
      usedPartsPageSchema.parse({
        items: items.slice((q.page - 1) * 50, q.page * 50),
        hasMore: items.length > q.page * 50,
        machines: [
          ...new Map(
            rows.map((r) => [r.machineId, { id: r.machineId, label: r.machineCode }]),
          ).values(),
        ],
        branches: [
          ...new Map(
            rows.map((r) => [r.branchId, { id: r.branchId, label: r.branchName }]),
          ).values(),
        ],
      }),
    );
  }
  if (route.startsWith("work-orders/options/")) {
    if (!request.can("maintenance.orders-assign")) return json({}, 403);
    const [, , sourceType, sourceId] = route.split("/");
    const machine =
      sourceType === "ticket"
        ? request.machines.find(
            (m) =>
              demoIds.request(
                900 +
                  request.account.machines.indexOf(m) +
                  (request.state.account === "bajio" ? 100 : 0),
              ) === sourceId,
          )
        : request.machines.find((_, index) =>
            Array.from({ length: 6 }, (_, n) => demoIds.job(500 + index * 10 + n)).includes(
              sourceId ?? "",
            ),
          );
    if (!machine) return json({}, 404);
    return json(
      workOrderOptionsSchema.parse({
        sourceType,
        sourceId,
        rowVersion: sourceType === "ticket" ? 2 : 1,
        machineId: machine.id,
        machineCode: machine.code,
        existingOrderId: null,
        technicians:
          request.state.maintenance === "empty"
            ? []
            : [{ id: demoUserId("technician"), name: "Ana Torres" }],
        activities: [demoOrderDefinition],
      }),
    );
  }
  if (route === "work-orders") {
    const query = workOrderQuerySchema.safeParse(Object.fromEntries(params));
    if (!query.success) return json({}, 400);
    const q = query.data;
    const rows =
      request.state.maintenance === "empty" || q.view === "downloaded"
        ? []
        : orders
            .filter(
              (o) =>
                (!q.folio || o.folio.toLowerCase().includes(q.folio.toLowerCase())) &&
                (!q.state || q.state === o.state) &&
                (!q.machineId || q.machineId === o.machineId) &&
                (!q.assigneeId || q.assigneeId === o.assigneeId) &&
                (!q.cursor || o.id > q.cursor) &&
                (q.view !== "pending" || ["scheduled", "upcoming", "overdue"].includes(o.state)),
            )
            .sort((a, b) => a.id.localeCompare(b.id));
    const items = rows.slice(0, q.limit);
    return json(
      workOrderPageSchema.parse({
        items,
        nextCursor: rows.length > q.limit ? items.at(-1)!.id : null,
      }),
    );
  }
  const order = orders.find((o) => o.id === route.split("/")[1]);
  if (!order) return json({}, 404);
  const sanitary = order.id === sanitation.orderId;
  // A review records evidence without necessarily changing the completed state. Keep one
  // reviewed order in both demo collections so «revisable» can never stand for «pending».
  const reviewedNonconforming =
    order.state === "nonconforming" && ["OT-000007", "OT-000010"].includes(order.folio);
  const reviewed =
    request.state.maintenance !== "empty" &&
    ((order.folio === "OT-000005" && order.state === "completed") || reviewedNonconforming);
  const reopened = order.folio === "OT-000004" && order.state === "in_progress";
  const result =
    order.state === "with_observations"
      ? "observations"
      : order.state === "nonconforming" || order.state === "corrected"
        ? "nonconforming"
        : "conforming";
  const review = {
    id: demoIds.audit(2001),
    action: "review",
    reason: reviewedNonconforming
      ? "Revisión de demostración: resultado no conforme. Requiere seguimiento de la incidencia."
      : "Ejecución revisada: evidencia y resultado conformes. No requiere corrección.",
    actorId: demoUserId("owner"),
    createdAt: new Date(Date.parse(order.createdAt) + 3 * 60 * 60 * 1000).toISOString(),
    revisionId: demoIds.job(9000),
  };
  if (route.endsWith("/execution")) {
    const synchronized = demoOfflinePackages.get(demoOfflineKey(request, order.id))?.execution;
    const drafts = !synchronized && demoFieldOrders.get(demoOfflineKey(request, order.id));
    const captured =
      ["completed", "with_observations", "nonconforming", "corrected"].includes(order.state) ||
      request.state.maintenance === "downloaded";
    const closed = ["completed", "with_observations", "nonconforming", "corrected"].includes(
      order.state,
    );
    return json(
      workOrderExecutionDetailSchema.parse({
        partCatalog: demoPartCatalog(request, order.machineId),
        revisions: drafts
          ? drafts.revisions
          : !synchronized &&
              (request.state.maintenance === "empty" ||
                (request.state.maintenance === "guided" && order.state === "in_progress"))
            ? []
            : [
                {
                  id: demoIds.job(9000),
                  version: 1,
                  kind: closed ? "closure" : "draft",
                  actorId: order.assigneeId,
                  createdAt: new Date(
                    Date.parse(order.createdAt) + 2 * 60 * 60 * 1000,
                  ).toISOString(),
                  reason: synchronized
                    ? "Captura sincronizada en la demostración"
                    : "Registro de demostración",
                  execution: synchronized ?? {
                    checklist: captured ? order.definition.checklist.map((item) => item.code) : [],
                    fields: {},
                    diagnosis: sanitary ? "Limpieza programada" : "Filtro obstruido",
                    activitiesPerformed: sanitary
                      ? sanitation.definition.name
                      : "Se reemplazó el filtro",
                    parts: demoUsedParts(request, order),
                    tests: sanitary
                      ? "Inspección visual final"
                      : "Caudal y temperatura verificados",
                    recommendation: sanitary
                      ? "Consultar la bitácora sanitaria"
                      : "Revisar en 30 días",
                    result,
                    followup:
                      result === "conforming"
                        ? ""
                        : "Seguimiento de demostración: verificar la incidencia antes de darla por resuelta.",
                    evidence: captured
                      ? [
                          ...[1, 2].map((n) => ({
                            type: "photo",
                            requirementCode: order.definition.evidenceRules.requirements
                              ? n === 1
                                ? "before"
                                : "after"
                              : "legacy",
                            fileId: demoIds.job(9100 + n),
                            fileVersionId: demoIds.job(9200 + n),
                          })),
                          ...(order.definition.evidenceRules.requirements
                            ? [
                                {
                                  type: "reading",
                                  requirementCode: "temperature",
                                  value: 2,
                                  unit: "°C",
                                },
                                { type: "lot", requirementCode: "lot", value: "LOT-26-04" },
                                {
                                  type: "signature",
                                  requirementCode: "signature",
                                  name: "Luz Prado",
                                  ...(order.state === "in_progress"
                                    ? { jobTitle: "Encargada" }
                                    : {}),
                                  confirmed: true,
                                },
                              ]
                            : []),
                        ]
                      : [],
                  },
                },
              ],
        reviews: reviewed ? [review] : [],
        missing: [],
        outOfRange: [],
        canStart:
          request.authorize("maintenance.orders-execute", "WRITE").allowed &&
          request.subject.userId === order.assigneeId &&
          workOrderTransitions.some((t) => t.from === order.state && t.action === "start"),
        canExecute:
          request.authorize("maintenance.orders-execute", "WRITE").allowed &&
          request.subject.userId === order.assigneeId &&
          order.state === "in_progress",
        canReview: request.authorize("maintenance.orders-review", "WRITE").allowed && closed,
        canRequestCorrection:
          request.authorize("maintenance.orders-execute", "WRITE").allowed &&
          request.subject.userId === order.assigneeId &&
          closed,
        canReopen: request.authorize("maintenance.orders-review", "WRITE").allowed && closed,
      }),
    );
  }
  const actions = workOrderTransitions
    .filter((t) => t.from === order.state)
    .map((t) => {
      const permission = ["correct", "cancel", "reopen"].includes(t.action)
        ? "maintenance.orders-review"
        : ["notify", "expire"].includes(t.action)
          ? "maintenance.orders-assign"
          : "maintenance.orders-execute";
      const result = evaluateWorkOrderTransition(t.action, {
        state: order.state,
        version: 1,
        expectedVersion: 1,
        permitted: request.authorize(permission, "WRITE").allowed,
        assignedToActor: request.subject.userId === order.assigneeId,
        assigneeActive: true,
        now: request.now,
        alertAt: Date.parse(order.alertAt!),
        dueAt: Date.parse(order.dueAt!),
        reason: "Motivo de demostración",
        executionComplete: false,
        evidenceComplete: false,
        result: null,
        followupRecorded: false,
        correctionRecorded: false,
        cancellationRecorded: false,
        reopeningRecorded: false,
      });
      return {
        action: t.action,
        allowed: result.allowed,
        message: result.allowed ? "" : result.message,
      };
    });
  return json(
    workOrderDetailSchema.parse({
      installationPending:
        !reviewed && demoUsedParts(request, order).some((part) => part.installed),
      order,
      actions,
      offlineLease: demoOfflinePackages.get(demoOfflineKey(request, order.id))?.lease ?? null,
      canReleaseOffline:
        request.authorize("maintenance.orders-assign", "WRITE").allowed &&
        !!demoOfflinePackages.get(demoOfflineKey(request, order.id)) &&
        !demoReleasedLeases.has(
          demoOfflinePackages.get(demoOfflineKey(request, order.id))!.lease.id,
        ),
      canReassign:
        request.authorize("maintenance.orders-assign", "WRITE").allowed &&
        ["scheduled", "upcoming", "overdue"].includes(order.state),
      events: [
        {
          id: demoIds.audit(2000),
          operation: "WorkOrderCreated",
          reason: "Asignación de demostración — sin cambios reales",
          state: reopened ? "scheduled" : order.state,
          occurredAt: order.createdAt,
        },
        ...(reopened
          ? [
              {
                id: demoIds.audit(2002),
                operation: "WorkOrderClosed",
                reason: "Cierre ficticio no conforme: persiste la incidencia del equipo.",
                state: "nonconforming",
                occurredAt: new Date(Date.parse(order.createdAt) + 60 * 60 * 1000).toISOString(),
              },
              {
                id: demoIds.audit(2003),
                operation: "WorkOrderReopened",
                reason: "Reapertura autorizada de demostración para continuar la atención.",
                state: "in_progress",
                occurredAt: new Date(
                  Date.parse(order.createdAt) + 2 * 60 * 60 * 1000,
                ).toISOString(),
              },
            ]
          : []),
        ...(reviewed
          ? [
              {
                id: review.id,
                operation: "WorkOrderReviewed",
                reason: review.reason,
                state: order.state,
                occurredAt: review.createdAt,
              },
            ]
          : []),
      ],
    }),
  );
}
