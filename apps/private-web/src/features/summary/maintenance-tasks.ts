import { orderPriority, type ScheduledActivity, type WorkOrder } from "@ice24/contracts";
export interface MaintenanceTask {
  id: string;
  kind: "order" | "activity";
  /** Null means nobody is assigned yet. */
  assignee: string | null;
  label: string;
  machine: string;
  branch: string;
  priority: string | undefined;
  href: string;
  state: string;
  dueAt: string | null;
}
const urgency: Record<string, number> = {
  critical: 0,
  overdue: 1,
  nonconforming: 2,
  with_observations: 3,
  in_progress: 4,
  upcoming: 5,
  scheduled: 6,
};
export function maintenanceTasks(
  orders: readonly WorkOrder[],
  activities: readonly ScheduledActivity[],
  technicianId?: string,
  branches: readonly Record<string, unknown>[] = [],
): MaintenanceTask[] {
  const tasks: MaintenanceTask[] = orders
    .filter(
      (order) => order.state in urgency && (!technicianId || order.assigneeId === technicianId),
    )
    .map((order) => ({
      id: order.id,
      kind: "order" as const,
      assignee: order.assigneeName,
      label: order.folio + " · " + order.definition.name,
      machine: order.machineCode,
      branch: String(branches.find((b) => b.id === order.branchId)?.name ?? "Sin sucursal"),
      priority: orderPriority(order),
      href: `/maintenance/work-orders/${order.id}`,
      state: order.state,
      dueAt: order.dueAt,
    }));
  const linked = new Set(orders.map((order) => order.activityId).filter(Boolean));
  if (!technicianId)
    tasks.push(
      ...activities
        .filter((item) => item.state in urgency && !linked.has(item.id))
        .map((item) => ({
          id: item.id,
          kind: "activity" as const,
          assignee: item.assigneeId ? (item.assigneeName ?? "Responsable no disponible") : null,
          label: item.name,
          machine: item.machineCode,
          branch: item.branchName,
          priority: item.criticality,
          href: `/maintenance?view=list&machineId=${item.machineId}&state=${item.state}`,
          state: item.state,
          dueAt: item.dueAt,
        })),
    );
  return tasks
    .sort(
      (a, b) =>
        urgency[a.state]! - urgency[b.state]! ||
        (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 5);
}
