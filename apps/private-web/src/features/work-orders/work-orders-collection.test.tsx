// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { orderPriority, type WorkOrder } from "@ice24/contracts";
import { demoOrderDefinition } from "../../server/demo/work-order-fixtures";
import {
  RoutedWorkOrdersCollection,
  WorkOrdersCollection,
  byAttention,
  orderGroup,
} from "./work-orders-collection";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  usePathname: () => "/maintenance/work-orders",
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(search),
}));
beforeEach(() => {
  search = "";
  localStorage.clear();
});
afterEach(cleanup);

const order = (folio: string, state: WorkOrder["state"], extra: Partial<WorkOrder> = {}) =>
  ({
    id: `id-${folio}`,
    folio,
    machineId: "m",
    machineCode: "ICE24-001",
    branchId: "b",
    sourceType: "activity",
    sourceId: "s",
    ticketId: null,
    activityId: "a",
    assigneeId: "u",
    assigneeName: "Ana Torres",
    templateId: "t",
    templateVersion: 1,
    definition: demoOrderDefinition,
    state,
    dueAt: "2026-11-10T18:00:00.000Z",
    alertAt: null,
    rowVersion: 1,
    createdAt: "2026-11-03T16:00:00.000Z",
    ...extra,
  }) as WorkOrder;
const critical = { ...demoOrderDefinition, criticality: "critical" as const };
const items = [
  order("OT-6", "completed"),
  order("OT-5", "in_progress"),
  order("OT-4", "scheduled"),
  order("OT-3", "upcoming"),
  order("OT-2", "overdue"),
  order("OT-1", "scheduled", { definition: critical }),
  order("OT-7", "cancelled", { definition: critical }),
].sort(byAttention);

it("orders by attention; a critical activity only leads while the order is open", () => {
  expect(items.map((o) => o.folio)).toEqual([
    "OT-1",
    "OT-2",
    "OT-3",
    "OT-4",
    "OT-5",
    "OT-6",
    "OT-7",
  ]);
  expect(orderGroup(items.at(-1)!)).toBe(6);
});

it("takes the higher of activity criticality and source-ticket priority", () => {
  const low = { ...demoOrderDefinition, criticality: "low" as const };
  const fromTicket = (
    ticketPriority: WorkOrder["ticketPriority"],
    definition: WorkOrder["definition"] = low,
  ) => order("OT-9", "scheduled", { definition, ticketPriority });
  expect(orderPriority(fromTicket(undefined))).toBe("low");
  expect(orderPriority(fromTicket(null))).toBe("low");
  expect(orderPriority(fromTicket("normal"))).toBe("medium");
  expect(orderPriority(fromTicket("high"))).toBe("high");
  expect(orderPriority(fromTicket("low", critical))).toBe("critical");
  expect(orderGroup(fromTicket("critical"))).toBe(0);
  expect(orderGroup({ ...fromTicket("critical"), state: "completed" })).toBe(5);
});

it("lists one sortable table per non-empty group with its count", () => {
  render(<RoutedWorkOrdersCollection items={items.slice(0, 3)} actions={() => null} />);
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Críticas · 1 orden",
    "Vencidas · 1 orden",
    "Próximas · 1 orden",
  ]);
  const table = screen.getByRole("table", { name: "Críticas: 1 orden" });
  expect(within(table).getByRole("link", { name: "OT-1" }).getAttribute("href")).toBe(
    "/maintenance/work-orders/id-OT-1",
  );
  expect(within(table).getByText("Crítica")).toBeTruthy();
});

it("shows follow-up in the board and keeps cancelled orders in a separate folded group", async () => {
  search = "vista=bloques";
  const user = userEvent.setup();
  render(<RoutedWorkOrdersCollection items={items} actions={() => null} />);
  const board = screen.getByRole("list", { name: "Tablero de órdenes" });
  const columns = within(board).getAllByRole("heading", { level: 2 });
  expect(columns.map((h) => h.textContent)).toEqual([
    "Críticas · 1 orden",
    "Vencidas · 1 orden",
    "Próximas · 1 orden",
    "Programadas · 1 orden",
    "En atención · 1 orden",
    "Revisión y seguimiento · 1 orden",
  ]);
  expect(within(board).getByRole("link", { name: "OT-6" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "OT-7" })).toBeNull();
  const toggle = screen.getByRole("button", { name: "Anuladas · 1 orden" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(toggle.getAttribute("aria-controls")!)?.hidden).toBe(true);
  await user.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("link", { name: "OT-7" })).toBeTruthy();
  expect(within(board).queryByRole("link", { name: "OT-7" })).toBeNull();
  expect(screen.getByRole("radio", { name: "Tablero" })).toHaveProperty("checked", true);
});

it.each(["lista", "bloques"] as const)(
  "keeps every finalized state visible as follow-up in %s without calling it pending",
  (view) => {
    const finalized = [
      order("OT-11", "completed"),
      order("OT-12", "with_observations"),
      order("OT-13", "nonconforming"),
      order("OT-14", "corrected"),
    ];
    render(
      <WorkOrdersCollection
        items={[...finalized, order("OT-15", "cancelled")]}
        actions={() => null}
        view={view}
        onViewChange={() => undefined}
      />,
    );
    const group = screen.getByRole("region", { name: "Revisión y seguimiento · 4 órdenes" });
    expect(
      within(group)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["OT-11", "OT-12", "OT-13", "OT-14"]);
    for (const label of ["Completado", "Con observaciones", "No conforme", "Corregido"])
      expect(within(group).getByText(label)).toBeTruthy();
    expect(screen.queryByText(/pendiente|cerrad/iu)).toBeNull();
    expect(screen.queryByRole("link", { name: "OT-15" })).toBeNull();
  },
);

it("keeps the same records, sorting and cancellation disclosure while switching views", async () => {
  const user = userEvent.setup();
  const records = [
    order("OT-1", "scheduled", { machineCode: "ICE24-002" }),
    order("OT-2", "scheduled", { machineCode: "ICE24-001" }),
    order("OT-3", "cancelled"),
    order("OT-4", "completed"),
    order("OT-5", "overdue", { ticketPriority: "critical" }),
  ].sort(byAttention);
  render(<RoutedWorkOrdersCollection items={records} actions={() => null} />);
  const scheduled = screen.getByRole("table", { name: "Programadas: 2 órdenes" });
  await user.click(within(scheduled).getByRole("button", { name: /^Máquina/u }));
  await user.click(screen.getByRole("button", { name: "Anuladas · 1 orden" }));
  const links = () => screen.getAllByRole("link").map((link) => link.textContent);
  expect(links()).toEqual(["OT-5", "OT-2", "OT-1", "OT-4", "OT-3"]);
  const listRecords = links();
  await user.click(screen.getByRole("radio", { name: "Tablero" }));
  expect(links()).toEqual(listRecords);
  expect(
    screen.getByRole("button", { name: "Anuladas · 1 orden" }).getAttribute("aria-expanded"),
  ).toBe("true");
  await user.keyboard("{ArrowLeft}");
  expect(screen.getByRole("radio", { name: "Lista" })).toHaveProperty("checked", true);
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Lista" }));
  expect(links()).toEqual(listRecords);
});

it("reports disclosure changes to the screen and respects its controlled value", async () => {
  const user = userEvent.setup();
  const onShowCancelledChange = vi.fn();
  const props = {
    items,
    actions: () => null,
    view: "lista" as const,
    onViewChange: () => undefined,
    onShowCancelledChange,
  };
  const { rerender } = render(<WorkOrdersCollection {...props} showCancelled={false} />);
  await user.click(screen.getByRole("button", { name: "Anuladas · 1 orden" }));
  expect(onShowCancelledChange).toHaveBeenCalledWith(true);
  expect(screen.queryByRole("link", { name: "OT-7" })).toBeNull();
  rerender(<WorkOrdersCollection {...props} showCancelled />);
  expect(screen.getByRole("link", { name: "OT-7" })).toBeTruthy();
});
