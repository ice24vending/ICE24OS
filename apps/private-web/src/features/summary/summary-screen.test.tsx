// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../account-shell/access-provider", () => ({ useAccountAccess: () => ({ online: true }) }));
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
import { loadOperationalSummary } from "./load-operational-summary";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { ROLE_PERMISSIONS } from "../../server/demo/personas";
afterEach(cleanup);
const now = Date.parse("2026-10-20T16:00:00Z");
const data = () =>
  loadOperationalSummary(
    (p) => demoApiResponse(p, {}, { ...defaultDemoState(), maintenance: "operation" }, now),
    { permissions: ROLE_PERMISSIONS.OW },
  );
it("preserves the shell contract, one h1, five links and four equivalent tables", async () => {
  const props = { data: await data(), now, contextId: "ctx", csrfToken: "csrf" };
  expect(renderToString(<SummaryScreen {...props} />)).toContain('data-page-ready="false"');
  render(<SummaryScreen {...props} />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true");
  expect(
    within(screen.getByRole("region", { name: "Indicadores" })).getAllByRole("link"),
  ).toHaveLength(5);
  expect(
    within(screen.getByRole("region", { name: "Tablero operativo" })).getAllByRole("table"),
  ).toHaveLength(4);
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

it("each indicator opens exactly the records it counts", async () => {
  // Audit of 2026-12-12: «Tickets abiertos hoy» said 1 and opened 8.
  const state = { ...defaultDemoState(), maintenance: "operation" as const };
  render(<SummaryScreen data={await data()} now={now} contextId="ctx" csrfToken="csrf" />);
  for (const [name, api] of [
    ["Alertas sin enterado", "notifications"],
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
});
