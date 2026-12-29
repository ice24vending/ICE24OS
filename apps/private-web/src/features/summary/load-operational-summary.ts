import {
  apiErrorSchema,
  machineAttentionSchema,
  maintenancePageSchema,
  notificationPageSchema,
  ticketPageSchema,
  workOrderPageSchema,
  type MachineOverview,
  type MaintenancePage,
  type Notification,
  type Ticket,
  type ScheduledActivity,
  type WorkOrder,
} from "@ice24/contracts";
import { maintenanceDueMatches } from "@ice24/domain";
import { loadMachines, inMachineFocus } from "../machines/model";
import { filterOf } from "../notifications/filters";
import { maintenanceTasks } from "./maintenance-tasks";

export type SummaryCall = (path: string) => Promise<Response | null>;
export interface SummarySource<T> {
  data: T | null;
  denied: boolean;
  correlationId?: string | undefined;
}
const missing = <T>(): SummarySource<T> => ({ data: null, denied: false });

/** A complete list or no data. Never publish the first pages as an account total. */
export async function readSummaryList<T>(
  call: SummaryCall,
  path: string,
  parse: (body: unknown) => { items: T[]; nextCursor: string | null },
  filters = new URLSearchParams(),
): Promise<SummarySource<T[]>> {
  const params = new URLSearchParams(filters);
  params.set("limit", "100");
  const items: T[] = [];
  const cursors = new Set<string>();
  // shortcut: tope de 500 registros por lista; crear endpoint de agregados si una cuenta real lo alcanza
  try {
    for (let index = 0; index < 5; index++) {
      const response = await call(`${path}?${params}`);
      if (!response) return missing();
      if (!response.ok) {
        const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
        return {
          data: null,
          denied: response.status === 403,
          correlationId: error.success ? error.data.error.correlationId : undefined,
        };
      }
      const page = parse(await response.json());
      items.push(...page.items);
      if (items.length > 500) return missing();
      if (!page.nextCursor) return { data: items, denied: false };
      if (cursors.has(page.nextCursor)) return missing();
      cursors.add(page.nextCursor);
      params.set("cursor", page.nextCursor);
    }
  } catch {
    /* A failed page invalidates the entire list. */
  }
  return missing();
}

/** Individual aggregates and complete machine collections are independent of the chart page cap. */
async function readSource<T>(
  call: SummaryCall,
  load: (get: (path: string) => Promise<unknown>) => Promise<T>,
): Promise<SummarySource<T>> {
  let failure = missing<T>();
  try {
    const data = await load(async (path) => {
      const response = await call(path);
      if (!response?.ok) {
        const error = apiErrorSchema.safeParse(await response?.json().catch(() => null));
        failure = {
          data: null,
          denied: response?.status === 403,
          correlationId: error.success ? error.data.error.correlationId : undefined,
        };
        throw new Error("Consulta no disponible");
      }
      return response.json();
    });
    return { data, denied: false };
  } catch {
    return failure;
  }
}
const arrayPage = (body: unknown) => {
  if (
    !Array.isArray(body) ||
    !body.every((row) => row !== null && typeof row === "object" && typeof row.id === "string")
  )
    throw new Error("Invalid list");
  return { items: body as Record<string, unknown>[], nextCursor: null };
};
/** Count the exact inbox filter across the cursor. Only the three pinned cards reach the client. */
export function loadUrgentAlerts(call: SummaryCall, path = "notifications") {
  return readSource(call, async (get) => {
    const params = new URLSearchParams(filterOf("urgentes-sin-enterado").query);
    params.set("limit", "100");
    const cursors = new Set<string>();
    const pinned: Notification[] = [];
    let total = 0;
    let pinnedCount = 0;
    for (;;) {
      const { items, page } = notificationPageSchema.parse(await get(path + "?" + params));
      total += items.length;
      for (const item of items) {
        if (!item.pinned) continue;
        pinnedCount++;
        if (pinned.length < 3) pinned.push(item);
      }
      if (!page.hasMore && !page.nextCursor) return { total, pinned, pinnedCount };
      if (!page.nextCursor || cursors.has(page.nextCursor))
        throw new Error("Cursor de avisos no válido.");
      cursors.add(page.nextCursor);
      params.set("cursor", page.nextCursor);
    }
  });
}
const DEFAULT_ZONE = "America/Mexico_City";
export const summaryDay = (value: string | number, timeZone = DEFAULT_ZONE) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
export const activeOrder = (order: WorkOrder) =>
  !["completed", "cancelled", "corrected"].includes(order.state);

export function operationalCounts(
  machines: readonly MachineOverview[] | null,
  tickets: readonly Ticket[] | null,
  activities: readonly ScheduledActivity[] | null,
  orders: readonly WorkOrder[] | null,
  now: number,
  timeZone = DEFAULT_ZONE,
) {
  const today =
    tickets?.filter((t) => summaryDay(t.createdAt, timeZone) === summaryDay(now, timeZone)) ?? null;
  const next =
    activities?.filter(
      (a) =>
        ["upcoming", "scheduled"].includes(a.state) &&
        a.dueAt &&
        Date.parse(a.dueAt) > now &&
        Date.parse(a.dueAt) <= now + 7 * 86400000,
    ) ?? null;
  // «Próximas» follow each activity's configured notice, never a fixed window (decision 5e.7).
  const upcoming =
    activities?.filter((a) => maintenanceDueMatches(a, "upcoming", new Date(now))) ?? null;
  // Includes work already in progress past its date, as the totals per machine do (UXD-22).
  const overdue =
    activities?.filter((a) => maintenanceDueMatches(a, "overdue", new Date(now))) ?? null;
  const assignees = new Map<string, { label: string; value: number }>();
  orders?.filter(activeOrder).forEach((order) => {
    const row = assignees.get(order.assigneeId) ?? { label: order.assigneeName, value: 0 };
    row.value++;
    assignees.set(order.assigneeId, row);
  });
  return {
    available: machines?.filter((m) => m.operational_status === "available").length ?? null,
    today,
    openToday:
      today?.filter((t) =>
        ["pending_assignment", "in_progress"].includes(t.displayState ?? t.state),
      ).length ?? null,
    next,
    upcoming,
    overdue,
    assignees: orders
      ? [...assignees.values()]
          .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "es-MX"))
          .slice(0, 5)
      : null,
    activeOrders: orders?.filter(activeOrder).length ?? null,
  };
}

/** Filter the KPI at the source, in the account day, even if the chart exceeds five pages. */
async function loadDailyTickets(call: SummaryCall, location: URLSearchParams) {
  const clock = await readSource(call, async (get) => {
    const { summary } = ticketPageSchema.parse(await get("tickets?limit=1"));
    if (!summary?.timeZone) throw new Error("Falta la zona de la cuenta.");
    return { timeZone: summary.timeZone, day: summaryDay(summary.asOf, summary.timeZone) };
  });
  if (!clock.data)
    return { ...clock, data: null, day: null, timeZone: DEFAULT_ZONE, openToday: null };
  const { timeZone, day } = clock.data;
  const filter = new URLSearchParams({ from: day, to: day });
  location.forEach((value, key) => filter.set(key, value));
  const [chart, total] = await Promise.all([
    readSummaryList(call, "tickets", (v) => ticketPageSchema.parse(v), filter),
    readSource(
      call,
      async (get) =>
        ticketPageSchema.parse(await get("tickets?metric=open&" + filter + "&limit=1")).total ??
        null,
    ),
  ]);
  return {
    ...chart,
    day,
    timeZone,
    openToday: total.data,
    denied: chart.denied || total.denied,
    correlationId: total.correlationId ?? chart.correlationId,
  };
}

export async function loadOperationalSummary(
  call: SummaryCall,
  options: {
    permissions: readonly string[] | null;
    branchId?: string | null | undefined;
    machineId?: string | null | undefined;
    technicianId?: string | undefined;
  },
) {
  const now = Date.now();
  let activityTotals: MaintenancePage["totals"];

  const can = (permission: string) => options.permissions?.includes(permission) ?? false;
  const filters = new URLSearchParams();
  if (options.machineId) filters.set("machineId", options.machineId);
  const activityFilters = new URLSearchParams(filters);
  if (options.branchId) activityFilters.set("branchId", options.branchId);
  const orderFilters = new URLSearchParams(filters);
  if (options.technicianId) orderFilters.set("assigneeId", options.technicianId);
  const skipped = (): SummarySource<never> => ({
    data: null,
    denied: options.permissions !== null,
  });
  const [machineRows, branches, alerts, tickets, activities, orders, attention] = await Promise.all(
    [
      readSource(call, (get) => loadMachines(get, options)),
      readSummaryList(call, "branches", arrayPage),
      can("notifications.read") ? loadUrgentAlerts(call) : skipped(),
      can("maintenance.tickets-read")
        ? loadDailyTickets(call, activityFilters)
        : { ...skipped(), day: null, timeZone: DEFAULT_ZONE, openToday: null },
      can("maintenance.read")
        ? readSummaryList(
            call,
            "maintenance/activities",
            (v) => {
              const page = maintenancePageSchema.parse(v);
              activityTotals ??= page.totals;
              return page;
            },
            activityFilters,
          )
        : skipped(),
      can("maintenance.orders-read")
        ? readSummaryList(call, "work-orders", (v) => workOrderPageSchema.parse(v), orderFilters)
        : skipped(),
      can("maintenance.read") || can("maintenance.tickets-read")
        ? readSource(call, async (get) =>
            machineAttentionSchema.array().parse(await get("machines/attention")),
          )
        : skipped(),
    ],
  );
  if (attention.data) attention.data = attention.data.filter((row) => inMachineFocus(row, options));
  if (orders.data && options.branchId)
    orders.data = orders.data.filter((o) => o.branchId === options.branchId);
  const machines = machineRows.data;
  const tasks =
    activities.data !== null && (orders.data !== null || orders.denied)
      ? maintenanceTasks(
          orders.data ?? [],
          activities.data,
          options.technicianId,
          branches.data ?? [],
        )
      : null;
  return {
    now,
    timeZone: tickets.timeZone,
    activityTotals,
    locationQuery: activityFilters.toString(),
    machines,
    machineSource: machineRows,
    branchSource: branches,
    alerts,
    tickets,
    activities,
    orders,
    attention,
    tasks,
  };
}
