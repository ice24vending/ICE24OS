import {
  maintenanceQuerySchema,
  maintenancePageSchema,
  maintenanceSummarySchema,
  type ScheduledActivity,
} from "@ice24/contracts";
import {
  isUpcomingMaintenance,
  maintenanceDueMatches,
  maintenancePeriodMatches,
} from "@ice24/domain";
import { isOperationScenario, operationActivities, operationOrders } from "./summary-fixtures";
import type { DemoRequest } from "./api";
import { demoIds, demoUserId } from "./fixtures";
import { DEMO_PERSONAS } from "./personas";

/** Which of the six activities each machine has, so the machines differ from one another. */
const plans = [
  [0, 1, 2, 3, 4, 5],
  [3, 4],
  [0, 3, 4],
  [1, 3, 4, 5],
  [],
  [3, 4],
  [0, 3, 4],
  [1, 3, 4],
];
/** One dataset for the lists, the machine totals, the machine list and the frequencies. */
export function demoActivities(request: DemoRequest): ScheduledActivity[] {
  if (request.state.maintenance === "empty") return [];
  if (isOperationScenario(request.state)) {
    const orders = new Map(
      operationOrders(request)
        .filter((order) => order.activityId)
        .map((order) => [order.activityId, order]),
    );
    return operationActivities(request).map((row) => {
      const order = orders.get(row.id);
      if (!order || order.machineId !== row.machineId) return row;
      const assigned = { ...row, assigneeId: order.assigneeId, assigneeName: order.assigneeName };
      const scope = request.subject.machineIds.has(order.machineId)
        ? { machineId: order.machineId }
        : { branchId: order.branchId };
      if (!request.can("maintenance.orders-read", scope)) return assigned;
      return { ...assigned, workOrder: { id: order.id, folio: order.folio } };
    });
  }
  const states = [
    "upcoming",
    "overdue",
    "critical",
    "completed",
    "scheduled",
    "in_progress",
  ] as const;
  return request.machines
    .filter((m) =>
      request.can(
        "maintenance.read",
        request.subject.machineIds.has(m.id) ? { machineId: m.id } : { branchId: m.branchId },
      ),
    )
    .flatMap((m) => {
      const index = request.account.machines.indexOf(m);
      return plans[index % plans.length]!.map((n) => ({
        id: demoIds.job(500 + index * 10 + n),
        machineId: m.id,
        branchId: m.branchId,
        machineCode: m.code,
        machineName: m.name,
        branchName: request.account.branches.find((b) => b.id === m.branchId)!.name,
        activityCode: `MNT-${n + 1}`,
        name: n % 2 ? "Limpiar condensador" : "Revisar filtro de agua",
        componentName: n % 2 ? null : "Filtro de agua",
        state: states[n]!,
        dueAt: new Date(request.now + [2, -2, -8, -1, 20, 0][n]! * 86400000).toISOString(),
        alertAt: new Date(request.now + ([2, -2, -8, -1, 20, 0][n]! - 7) * 86400000).toISOString(),
        timezone: "America/Mexico_City",
        assigneeId: n === 5 ? demoUserId("technician") : null,
        assigneeName: n === 5 ? DEMO_PERSONAS.technician.displayName : null,
        rowVersion: 1,
      }));
    });
}

const closed = (row: ScheduledActivity) => row.state === "completed" || row.state === "cancelled";

export function demoMaintenanceResponse(
  request: DemoRequest,
  route: string,
  params: URLSearchParams,
): Response {
  const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "cache-control": "no-store" } });
  if (
    !request.can("maintenance.read") ||
    (request.state.persona === "technician" && request.state.maintenance === "revoked")
  )
    return json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Sin permiso",
          correlationId: demoIds.correlation(999),
          timestamp: new Date(request.now).toISOString(),
        },
      },
      403,
    );
  const parsed = maintenanceQuerySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return json({ message: "Filtros inválidos" }, 400);
  const query = parsed.data;
  const scoped = demoActivities(request);
  let rows = scoped;
  const activities = [
    ...new Set(rows.flatMap((row) => [row.name, row.componentName ?? []].flat())),
  ].sort((a, b) => a.localeCompare(b, "es-MX"));
  const assignees = [
    ...new Map(
      rows.flatMap((row) =>
        row.assigneeId
          ? [[row.assigneeId, { id: row.assigneeId, name: row.assigneeName ?? null }] as const]
          : [],
      ),
    ).values(),
  ].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "es-MX") || a.id.localeCompare(b.id));
  rows = rows.filter(
    (row) =>
      (!query.machineId || row.machineId === query.machineId) &&
      (!query.branchId || row.branchId === query.branchId) &&
      (!request.state.focus?.machineId || row.machineId === request.state.focus.machineId) &&
      (!request.state.focus?.branchId || row.branchId === request.state.focus.branchId) &&
      (!query.assigneeId ||
        (query.assigneeId === "unassigned"
          ? !row.assigneeId
          : row.assigneeId === query.assigneeId)) &&
      (!query.activity || [row.name, row.componentName].includes(query.activity)),
  );
  if (route === "maintenance/summary")
    return json(
      maintenanceSummarySchema.parse({
        upcoming: rows.filter((row) => isUpcomingMaintenance(row, new Date(request.now))).length,
        asOf: new Date(request.now).toISOString(),
      }),
    );
  rows = rows
    .filter(
      (row) =>
        (!query.state || row.state === query.state) &&
        maintenanceDueMatches(row, query.due, new Date(request.now)) &&
        maintenancePeriodMatches(row, query, new Date(request.now)),
    )
    .sort(
      (a, b) =>
        Number(closed(a)) - Number(closed(b)) ||
        (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
        a.id.localeCompare(b.id),
    );
  if (query.cursor) rows = rows.slice(rows.findIndex((row) => row.id === query.cursor) + 1);
  const place = scoped.filter(
    (row) =>
      (!query.machineId || row.machineId === query.machineId) &&
      (!query.branchId || row.branchId === query.branchId) &&
      (!request.state.focus?.machineId || row.machineId === request.state.focus.machineId) &&
      (!request.state.focus?.branchId || row.branchId === request.state.focus.branchId),
  );
  const count = (due: "overdue" | "upcoming" | "unassigned") =>
    place.filter((row) => maintenanceDueMatches(row, due, new Date(request.now))).length;
  const items = rows.slice(0, query.limit);
  return json(
    maintenancePageSchema.parse({
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
      assignees,
      activities,
      totals: {
        overdue: count("overdue"),
        upcoming: count("upcoming"),
        inProgress: place.filter((row) => row.state === "in_progress").length,
        unassigned: count("unassigned"),
      },
    }),
  );
}
