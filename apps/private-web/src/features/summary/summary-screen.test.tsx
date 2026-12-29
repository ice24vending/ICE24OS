// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../account-shell/access-provider", () => ({
  useAccountAccess: () => ({ online: true, canWrite: true }),
}));
vi.mock("../notifications/center", () => ({
  AlertCard: () => null,
  useAlertActions: () => ({
    act: vi.fn(),
    pending: null,
    busy: false,
    actionFailure: null,
    setActionFailure: vi.fn(),
  }),
}));
import { filterOf, parseFilter } from "../notifications/filters";
import { SummaryScreen } from "./summary-screen";
import { maintenanceDueMatches } from "@ice24/domain";
import { loadOperationalSummary } from "./load-operational-summary";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { DEMO_ACCOUNTS } from "../../server/demo/fixtures";
import { DEMO_PERSONAS, ROLE_PERMISSIONS } from "../../server/demo/personas";
afterEach(cleanup);
const now = Date.parse("2026-10-20T16:00:00Z");
const data = () =>
  loadOperationalSummary(
    (p) => demoApiResponse(p, {}, { ...defaultDemoState(), maintenance: "operation" }, now),
    { permissions: ROLE_PERMISSIONS.OW },
  );
it("preserves the shell contract, one h1, five links, machine states and three equivalent tables", async () => {
  const props = { data: await data(), now, contextId: "ctx", csrfToken: "csrf" };
  expect(renderToString(<SummaryScreen {...props} />)).toContain('data-page-ready="false"');
  render(<SummaryScreen {...props} />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true");
  expect(
    within(screen.getByRole("region", { name: "Indicadores" })).getAllByRole("link"),
  ).toHaveLength(5);
  expect(
    screen
      .getByRole("region", { name: "Tablero operativo" })
      .querySelectorAll(".ids-operational-chart table"),
  ).toHaveLength(3);
  expect(screen.getByRole("link", { name: /Disponible$/ }).getAttribute("href")).toBe(
    "/machines?estado=available",
  );
});
it("does not invent priority when an activity lacks criticality", async () => {
  const result = await data();
  result.tasks = [
    {
      id: "task",
      kind: "activity",
      assignee: null,
      label: "Inspeccionar conexiones",
      machine: "MTY-01",
      branch: "Centro",
      priority: undefined,
      href: "/maintenance?view=list",
      state: "upcoming",
      dueAt: null,
    },
  ];
  render(<SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" />);
  expect(screen.getAllByText("Sin prioridad").length).toBeGreaterThan(0);
});

it.each([0, 1, 7])(
  "shows %i tickets with a shared daily denominator and equivalent table",
  async (total) => {
    const result = await data();
    result.tickets.data = result.tickets.data!.slice(0, total);
    if (total === 0) result.orders.data = [];
    render(<SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" />);
    screen.getByText("Más detalle").click();
    const tickets = screen.getByRole("region", { name: "Tickets de hoy por estado y prioridad" });
    const table = within(tickets).getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      const cells = within(row).getAllByRole("cell");
      expect(cells[1]?.textContent).toBe(String(total));
    }
    if (total === 0) {
      expect(within(tickets).getByText("Sin tickets reportados hoy")).toBeTruthy();
      expect(tickets.querySelector("svg")).toBeNull();
      const orders = screen.getByRole("region", { name: "Órdenes por responsable" });
      expect(within(orders).getByText("Sin órdenes activas")).toBeTruthy();
      expect(orders.querySelector("svg")).toBeNull();
    } else {
      expect(within(tickets).getByRole("heading", { name: "Por estado" })).toBeTruthy();
      expect(within(tickets).getByRole("heading", { name: "Por prioridad" })).toBeTruthy();
      const marks = tickets.querySelectorAll(".ids-operational-chart__mark");
      expect(tickets.querySelectorAll(".ids-operational-chart__track")).toHaveLength(8);
      rows.forEach((row, index) => {
        const quantity = Number(within(row).getAllByRole("cell")[0]?.textContent);
        expect(Number(marks[index]?.getAttribute("width"))).toBeCloseTo((quantity / total) * 600);
      });
    }
  },
);

const branchId = DEMO_ACCOUNTS.polar.branches[1]!.id;
const machineId = DEMO_ACCOUNTS.polar.machines.find((machine) => machine.branchId === branchId)!.id;
it.each([
  ["owner", undefined],
  ["admin", undefined],
  ["technician", undefined],
  ["owner", { branchId, machineId: null }],
  ["owner", { branchId, machineId }],
] as const)(
  "%s with focus %j opens exactly the records each indicator counts",
  async (persona, focus) => {
    // Audit of 2026-12-12: «Tickets abiertos hoy» said 1 and opened 8.
    const state = { ...defaultDemoState(), persona, focus, maintenance: "operation" as const };
    const result = await loadOperationalSummary((path) => demoApiResponse(path, {}, state, now), {
      permissions: ROLE_PERMISSIONS[DEMO_PERSONAS[persona].role],
      ...focus,
    });
    render(<SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" />);
    const inventory = (await (
      await demoApiResponse("machines/overview", {}, state, now)
    ).json()) as { id: string; branch_id: string; operational_status: string }[];
    const available = inventory.filter(
      (m) =>
        m.operational_status === "available" &&
        (!focus?.branchId || m.branch_id === focus.branchId) &&
        (!focus?.machineId || m.id === focus.machineId),
    );
    expect(
      screen.getByRole("link", { name: /^Máquinas disponibles/ }).querySelector(".ids-kpi__value")!
        .textContent,
    ).toBe(available.length + " de " + result.machines!.length);
    for (const [name, api] of [
      ["Avisos urgentes", "notifications"],
      ["Tickets abiertos hoy", "tickets"],
      ["Actividades vencidas", "maintenance/activities"],
      ["Próximas a vencer", "maintenance/activities"],
    ] as const) {
      const link = screen.getByRole("link", { name: new RegExp(`^${name}`) });
      const url = new URL(link.getAttribute("href")!, "http://test");
      const query =
        api === "notifications"
          ? new URLSearchParams(filterOf(parseFilter(url.searchParams.get("filtro"))).query)
          : url.searchParams;
      query.delete("view");
      const response = await demoApiResponse(`${api}?${query}`, {}, state, now);
      const { items } = (await response.json()) as { items: unknown[] };
      expect(link.querySelector(".ids-kpi__value")!.textContent, name).toBe(String(items.length));
    }
    expect(screen.getByRole("link", { name: /^Máquinas disponibles/ }).getAttribute("href")).toBe(
      "/machines?estado=available",
    );
  },
);

it.each([
  [0, 0, null],
  [0, 3, "Avisos urgentes"],
  [3, 0, "Actividades vencidas"],
  [2, 4, "Actividades vencidas"],
] as const)("orders and highlights %s overdue and %s alerts", async (overdue, alerts, label) => {
  const result = await data();
  result.activityTotals = { ...result.activityTotals!, overdue };
  result.alerts.data = { total: alerts, pinned: [], pinnedCount: 0 };
  const props = { data: result, now, contextId: "ctx", csrfToken: "csrf" };
  const { container, rerender } = render(<SummaryScreen {...props} userName=" Laura Méndez " />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Hola, Laura");
  expect(
    Array.from(container.querySelectorAll(".ids-kpi__label"), (item) => item.textContent),
  ).toEqual([
    "Actividades vencidas",
    "Avisos urgentes",
    "Próximas a vencer",
    "Tickets abiertos hoy",
    "Máquinas disponibles",
  ]);
  const red = container.querySelectorAll(".summary-urgent");
  expect(red).toHaveLength(label ? 1 : 0);
  if (label) expect(red[0]?.textContent).toContain(label);
  expect(screen.queryByText("Accesos rápidos")).toBeNull();
  rerender(<SummaryScreen {...props} canCalendar canOrders canRegister canReport />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Resumen");
  expect(
    within(screen.getByRole("region", { name: "Accesos rápidos" }))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual([
    "/maintenance/tickets/new",
    "/maintenance",
    "/maintenance/work-orders",
    "/sanitario/bitacora",
  ]);
});

it("shows the branch of a known machine and reserves one of three rows for its pinned alert", async () => {
  const result = await data();
  const machine = result.machines!.find(
    (item) => item.id === result.alerts.data!.pinned[0]!.relatedResource?.id,
  )!;
  const { container } = render(
    <SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" />,
  );
  const rows = container.querySelectorAll(".summary-row");

  expect(rows).toHaveLength(3);
  for (const row of rows) expect(row.querySelector(".summary-attend svg")).toBeTruthy();
  for (const name of ["Ver pendientes", "Ver todas", "Ver todas las tareas"]) {
    for (const link of screen.getAllByRole("link", { name }))
      expect(link.querySelector("svg")).toBeTruthy();
  }
  expect(rows[0]?.textContent).toContain(machine.name + " · " + machine.branchName);
  expect(rows[0]?.textContent).toContain(result.alerts.data!.pinned[0]!.title);
  expect(rows[1]?.querySelector("a[data-row-link]")).toBeTruthy();
});

it("keeps the five task links in order with their focus targets", async () => {
  const result = await data();
  render(<SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" />);
  const list = within(screen.getByRole("list", { name: "Tareas por atender" }));
  expect(list.getAllByRole("listitem")).toHaveLength(5);
  const links = list.getAllByRole("link");
  result.tasks!.forEach((task, i) => {
    const link = links[i]!;
    expect(link.id).toBe("fila-" + task.id);
    expect(link.hasAttribute("data-row-link")).toBe(true);
    expect(link.getAttribute("href")).toBe(task.href);
    for (const text of [task.label, task.machine, task.branch, task.assignee ?? "Sin asignar"])
      expect(link.textContent).toContain(text);
  });
});
it("uses the server total for the chart and its text when work expires during the request", async () => {
  const result = await data();
  const activity = {
    ...result.activities.data![0]!,
    state: "in_progress" as const,
    dueAt: new Date(now + 500).toISOString(),
  };
  result.activities.data = [activity];
  expect(maintenanceDueMatches(activity, "overdue", new Date(now))).toBe(false);
  const overdue = Number(maintenanceDueMatches(activity, "overdue", new Date(now + 1000)));
  expect(overdue).toBe(1);
  result.activityTotals = { ...result.activityTotals!, overdue };
  render(<SummaryScreen data={result} now={now} contextId="ctx" csrfToken="csrf" showDetail />);
  expect(
    screen.getByRole("link", { name: /^Actividades vencidas/ }).querySelector(".ids-kpi__value")
      ?.textContent,
  ).toBe("1");
  const chart = within(screen.getByRole("region", { name: /Actividades programadas para/ }));
  expect(chart.getByText(/y 1 vencidas por atender/)).toBeTruthy();
  expect(within(chart.getByRole("table")).getByRole("row", { name: /Vencidas 1/ })).toBeTruthy();
});
