import type { MachineAttention, MachineOverview, ScheduledActivity } from "@ice24/contracts";
import { isPendingMaintenance, maintenanceDueMatches } from "@ice24/domain";
import type { DemoRequest } from "./api";
import { at, type DemoMachine } from "./fixtures";
import { demoActivities } from "./scheduled-maintenance";
import { demoTickets, isOpenDemoTicket } from "./tickets";

const TIMEZONE = "America/Mexico_City";
const branchName = (request: DemoRequest, machine: DemoMachine) =>
  request.account.branches.find((branch) => branch.id === machine.branchId)!.name;
const earliest = (rows: readonly ScheduledActivity[]) =>
  rows
    .flatMap((row) => row.dueAt ?? [])
    .sort()
    .at(0) ?? null;
const openTickets = (request: DemoRequest, machine: DemoMachine) =>
  request.state.maintenance === "empty"
    ? []
    : demoTickets(request).filter(
        (ticket) => ticket.machineId === machine.id && isOpenDemoTicket(ticket),
      );

/** Dates and counts come from the same activities and tickets the linked lists show. */
export function machineOverview(request: DemoRequest): MachineOverview[] {
  if (request.state.scenario === "empty") return [];
  const lastDays = [-14, -32, -6, -61, null, -20, -2, -45];
  const activities = request.can("maintenance.read") ? demoActivities(request) : [];
  return request.machines.map((machine) => {
    // Use the account index, so changing role/scope never changes a machine's numbers.
    const last = lastDays[request.account.machines.indexOf(machine) % lastDays.length];
    return {
      id: machine.id,
      machine_code: machine.code,
      name: machine.name,
      serialNumber: `DEMO-${Number.parseInt(machine.id.slice(-12), 16).toString().padStart(4, "0")}`,
      branch_id: machine.branchId,
      branchName: branchName(request, machine),
      operational_status: machine.status,
      lastMaintenanceAt:
        !request.can("maintenance.orders-read") || last == null ? null : at(request.now, last),
      nextMaintenanceAt: earliest(
        activities.filter(
          (row) =>
            row.machineId === machine.id &&
            (isPendingMaintenance(row.state) || row.state === "in_progress"),
        ),
      ),
      openTickets: request.can("maintenance.tickets-read")
        ? openTickets(request, machine).length
        : null,
      timezone: TIMEZONE,
    };
  });
}

export function machineAttention(request: DemoRequest, machine: DemoMachine): MachineAttention {
  const maintenance = request.can("maintenance.read");
  const now = new Date(request.now);
  const due = (kind: "overdue" | "upcoming") =>
    maintenance
      ? demoActivities(request).filter(
          (row) => row.machineId === machine.id && maintenanceDueMatches(row, kind, now),
        )
      : [];
  const [overdue, upcoming] = [due("overdue"), due("upcoming")];
  const tickets = request.can("maintenance.tickets-read") ? openTickets(request, machine) : null;
  return {
    id: machine.id,
    machine_code: machine.code,
    name: machine.name,
    branch_id: machine.branchId,
    branchName: branchName(request, machine),
    timezone: TIMEZONE,
    overdue: maintenance ? overdue.length : null,
    upcoming: maintenance ? upcoming.length : null,
    overdueSince: earliest(overdue),
    nextDueAt: earliest(upcoming),
    openTickets: tickets?.length ?? null,
    urgentTickets:
      tickets?.filter((ticket) => ["high", "critical"].includes(ticket.priority)).length ?? null,
  };
}

/** Same order as the API: the oldest pending date first. */
export const machinesAttention = (request: DemoRequest): MachineAttention[] =>
  (request.state.scenario === "empty" ? [] : request.machines)
    .map((machine) => machineAttention(request, machine))
    .filter((row) => row.overdue || row.upcoming || row.urgentTickets)
    .sort(
      (a, b) =>
        (a.overdueSince ?? a.nextDueAt ?? "9").localeCompare(
          b.overdueSince ?? b.nextDueAt ?? "9",
        ) || a.machine_code.localeCompare(b.machine_code),
    );
