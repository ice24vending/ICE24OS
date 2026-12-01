import {
  maintenanceQuerySchema,
  maintenancePageSchema,
  maintenanceSummarySchema,
  type ScheduledActivity,
} from "@ice24/contracts";
import { maintenancePeriodMatches, isUpcomingMaintenance } from "@ice24/domain";
import { isOperationScenario, operationActivities } from "./summary-fixtures";
import type { DemoRequest } from "./api";
import { demoIds, demoUserId } from "./fixtures";
import { DEMO_PERSONAS } from "./personas";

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
  const states = [
    "upcoming",
    "overdue",
    "critical",
    "completed",
    "scheduled",
    "in_progress",
  ] as const;
  let rows: ScheduledActivity[] = request.machines
    .filter((m) =>
      request.can(
        "maintenance.read",
        request.subject.machineIds.has(m.id) ? { machineId: m.id } : { branchId: m.branchId },
      ),
    )
    .flatMap((m, index) =>
      states.map((state, n) => ({
        id: demoIds.job(500 + index * 10 + n),
        machineId: m.id,
        branchId: m.branchId,
        machineCode: m.code,
        machineName: m.name,
        branchName: request.account.branches.find((b) => b.id === m.branchId)!.name,
        activityCode: `MNT-${n + 1}`,
        name: n % 2 ? "Limpiar condensador" : "Revisar filtro de agua",
        state,
        dueAt: new Date(request.now + [2, -2, -8, -1, 20, 0][n]! * 86400000).toISOString(),
        alertAt: new Date(request.now + ([2, -2, -8, -1, 20, 0][n]! - 7) * 86400000).toISOString(),
        timezone: "America/Mexico_City",
        assigneeId: n === 5 ? demoUserId("technician") : null,
        assigneeName: n === 5 ? DEMO_PERSONAS.technician.displayName : null,
        rowVersion: 1,
      })),
    );
  if (isOperationScenario(request.state)) rows = operationActivities(request);
  if (request.state.maintenance === "empty") rows = [];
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
          : row.assigneeId === query.assigneeId)),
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
        maintenancePeriodMatches(row, query, new Date(request.now)) &&
        (!query.cursor || row.id > query.cursor),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const items = rows.slice(0, query.limit);
  return json(
    maintenancePageSchema.parse({
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
      assignees,
    }),
  );
}
