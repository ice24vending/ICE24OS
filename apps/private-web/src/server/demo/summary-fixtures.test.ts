import { expect, it } from "vitest";
import {
  maintenancePageSchema,
  machineOverviewSchema,
  notificationPageSchema,
  ticketDetailSchema,
  ticketPageSchema,
  workOrderDetailSchema,
  workOrderPageSchema,
} from "@ice24/contracts";
import { DemoRequest, demoApiResponse } from "./api";
import { defaultDemoState, normalizeDemoState, DEMO_MAINTENANCE_LABELS } from "./state";
import { DEMO_PERSONAS, ROLE_PERMISSIONS } from "./personas";
import {
  isOperationScenario,
  operationActivities,
  operationOrders,
  operationTickets,
} from "./summary-fixtures";
import {
  loadOperationalSummary,
  operationalCounts,
} from "../../features/summary/load-operational-summary";
const now = Date.parse("2026-10-20T16:00:00Z");
it("keeps alert acknowledgement independent of the ticket list's recent reports", async () => {
  const read = async (maintenance: "alert-announcement" | "normal") =>
    ticketPageSchema.parse(
      await (
        await demoApiResponse("tickets", {}, { ...defaultDemoState(), maintenance }, now)
      ).json(),
    ).items;
  const alertTickets = await read("alert-announcement");
  expect(alertTickets).toHaveLength(8);
  expect(operationalCounts([], alertTickets, [], [], now)).toMatchObject({
    today: [],
    openToday: 0,
  });
  expect(operationalCounts([], await read("normal"), [], [], now).openToday).toBe(1);
});
it("offers the named scenario through the existing Demo panel options", () => {
  expect(DEMO_MAINTENANCE_LABELS.operation).toBe("Operación con actividad");
  expect(normalizeDemoState({ maintenance: "operation" }, defaultDemoState()).maintenance).toBe(
    "operation",
  );
});
it.each([
  ["operation-single", "Operación con un registro", 1],
  ["operation-small", "Operación con pocos registros", 3],
] as const)(
  "%s is selectable and has matching scoped operational fixtures",
  (maintenance, label, count) => {
    const state = normalizeDemoState({ maintenance }, defaultDemoState());
    expect(state.maintenance).toBe(maintenance);
    expect(DEMO_MAINTENANCE_LABELS[maintenance]).toBe(label);
    expect(isOperationScenario(state)).toBe(true);
    const request = new DemoRequest(state, now);
    expect(request.machines).toHaveLength(count);
    const tickets = operationTickets(request);
    const activities = operationActivities(request);
    const orders = operationOrders(request);
    expect(tickets).toHaveLength(count);
    expect(activities).toHaveLength(count);
    expect(orders).toHaveLength(count);
    const counts = operationalCounts([], tickets, activities, orders, now);
    expect(counts.today).toHaveLength(count);
    expect(counts.activeOrders).toBe(count);
    for (const order of orders) {
      expect(request.machines.some((machine) => machine.id === order.machineId)).toBe(true);
      if (order.ticketId) expect(tickets.some((ticket) => ticket.id === order.ticketId)).toBe(true);
      if (order.activityId)
        expect(activities.some((activity) => activity.id === order.activityId)).toBe(true);
    }
  },
);

it("keeps the established activity dataset and default demo unchanged after selecting small datasets", () => {
  const base = defaultDemoState();
  expect(base.maintenance).toBeUndefined();
  expect(isOperationScenario(base)).toBe(false);
  const request = new DemoRequest({ ...base, maintenance: "operation" }, now);
  const before = {
    machines: request.machines,
    tickets: operationTickets(request),
    activities: operationActivities(request),
    orders: operationOrders(request),
  };
  expect(before.machines).toHaveLength(8);
  expect(before.tickets).toHaveLength(10);
  expect(before.activities).toHaveLength(14);
  expect(before.orders).toHaveLength(12);
  for (const maintenance of ["operation-single", "operation-small"] as const) {
    const small = new DemoRequest({ ...base, maintenance }, now);
    operationTickets(small);
    operationActivities(small);
    operationOrders(small);
  }
  expect({
    machines: request.machines,
    tickets: operationTickets(request),
    activities: operationActivities(request),
    orders: operationOrders(request),
  }).toEqual(before);
  expect(new DemoRequest(base, now).machines).toEqual(before.machines);
});

it.each([
  ["operation-single", 1, "polar"],
  ["operation-small", 3, "polar"],
  ["operation-single", 1, "bajio"],
  ["operation-small", 3, "bajio"],
] as const)(
  "%s in %s/%s serves identical records in the dashboard, lists and details",
  async (maintenance, count, account) => {
    const state = { ...defaultDemoState(), maintenance, account };
    const call = (path: string) => demoApiResponse(path, {}, state, now);
    const read = async (path: string) => {
      const response = await call(path);
      expect(response.status).toBe(200);
      return response.json();
    };
    const data = await loadOperationalSummary(call, { permissions: ROLE_PERMISSIONS.OW });
    const tickets = ticketPageSchema.parse(await read("tickets?limit=100"));
    const activities = maintenancePageSchema.parse(await read("maintenance/activities?limit=100"));
    const orders = workOrderPageSchema.parse(await read("work-orders?limit=100"));
    const machines = machineOverviewSchema.array().parse(await read("machines/overview"));
    expect(data.machines).toHaveLength(count);
    expect(tickets.items).toHaveLength(count);
    expect(activities.items).toHaveLength(count);
    expect(orders.items).toHaveLength(count);
    expect(data.tickets.data).toEqual(tickets.items);
    expect(data.activities.data).toEqual(activities.items);
    expect(data.orders.data).toEqual(orders.items);
    const counts = operationalCounts(
      data.machines,
      data.tickets.data,
      data.activities.data,
      data.orders.data,
      now,
    );
    expect(counts.today).toHaveLength(count);
    expect(counts.activeOrders).toBe(count);
    for (const ticket of tickets.items) {
      expect(ticketDetailSchema.parse(await read(`tickets/${ticket.id}`)).ticket).toEqual(ticket);
      if (ticket.workOrderId)
        expect(ticket.workOrderFolio).toBe(
          orders.items.find((order) => order.id === ticket.workOrderId)?.folio,
        );
    }
    for (const order of orders.items)
      expect(workOrderDetailSchema.parse(await read(`work-orders/${order.id}`)).order).toEqual(
        order,
      );
    for (const machine of machines)
      expect(machine.openTickets).toBe(
        tickets.items.filter(
          (ticket) =>
            ticket.machineId === machine.id &&
            ["pending_assignment", "in_progress"].includes(ticket.state),
        ).length,
      );
  },
);
it.each(["owner", "technician", "readonly", "admin"] as const)(
  "%s sees identical scoped records in lists and dashboard",
  async (persona) => {
    const state = { ...defaultDemoState(), persona, maintenance: "operation" as const };
    const call = (path: string) => demoApiResponse(path, {}, state, now);
    const data = await loadOperationalSummary(call, {
      permissions: ROLE_PERMISSIONS[DEMO_PERSONAS[persona].role],
    });
    const r = new DemoRequest(state, now);
    expect(data.tickets.data).toEqual(
      ticketPageSchema.parse(
        await (await call("tickets?from=2026-10-20&to=2026-10-20&limit=100")).json(),
      ).items,
    );
    expect(data.activities.data).toEqual(
      maintenancePageSchema.parse(await (await call("maintenance/activities?limit=100")).json())
        .items,
    );
    expect(data.orders.data).toEqual(
      workOrderPageSchema.parse(await (await call("work-orders?limit=100")).json()).items,
    );
    const alerts = notificationPageSchema.parse(
      await (await call("notifications?urgent=true&unacknowledged=true&limit=100")).json(),
    ).items;
    expect(data.alerts.data).toEqual({
      total: alerts.length,
      pinnedCount: alerts.filter((row) => row.pinned).length,
      pinned: alerts.filter((row) => row.pinned).slice(0, 3),
    });
    expect(data.machines?.map((m) => m.id)).toEqual(r.machines.map((m) => m.id));
    for (const item of [...operationTickets(r), ...operationActivities(r), ...operationOrders(r)])
      expect(r.machines.some((m) => m.id === item.machineId)).toBe(true);
    expect(new Set(operationTickets(r).map((t) => t.priority)).size).toBeGreaterThan(1);
  },
);
it("retains empty, disabled, error with support reference and offline states", async () => {
  const state = defaultDemoState();
  expect(
    ticketPageSchema.parse(
      await (await demoApiResponse("tickets", {}, { ...state, maintenance: "empty" }, now)).json(),
    ).items,
  ).toEqual([]);
  expect(
    (
      await demoApiResponse(
        "maintenance/activities",
        {},
        { ...state, maintenance: "disabled" },
        now,
      )
    ).status,
  ).toBe(403);
  const error = await demoApiResponse("tickets", {}, { ...state, network: "error" }, now);
  expect((await error.json()).error.correlationId).toBeTruthy();
  await expect(
    demoApiResponse("tickets", {}, { ...state, network: "offline" }, now),
  ).rejects.toThrow();
});

it("notification filters and pagination use the same operational records", async () => {
  const state = { ...defaultDemoState(), maintenance: "operation" as const };
  const get = async (path: string) =>
    notificationPageSchema.parse(await (await demoApiResponse(path, {}, state, now)).json());
  const first = await get("notifications?limit=2");
  const second = await get("notifications?limit=2&cursor=" + first.page.nextCursor);
  expect(first.page.hasMore).toBe(true);
  expect(second.items.every((n) => !first.items.some((other) => other.id === n.id))).toBe(true);
  const pending = await get("notifications?unacknowledged=true");
  expect(pending.items.every((n) => n.acknowledgedAt === null && n.status !== "resolved")).toBe(
    true,
  );
  const high = await get("notifications?priority=high");
  expect(high.items.every((n) => n.priority === "high")).toBe(true);
});
