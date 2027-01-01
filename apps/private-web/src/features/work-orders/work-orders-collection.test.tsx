// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { orderPriority, workOrderStateSchema, type WorkOrder } from "@ice24/contracts";
import { demoOrderDefinition } from "../../server/demo/work-order-fixtures";
import {
  RoutedWorkOrdersCollection,
  WorkOrdersCollection,
  byAttention,
  orderGroup,
  sortWorkOrders,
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
  Element.prototype.scrollIntoView = vi.fn();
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
it.each(["lista", "bloques"] as const)(
  "keeps the date in the summary and discloses just the local time and zone in %s",
  async (view) => {
    render(
      <WorkOrdersCollection
        items={[order("OT-2", "overdue"), order("OT-3", "completed")]}
        actions={() => null}
        view={view}
        onViewChange={() => undefined}
        now={Date.parse("2026-11-11T16:00:00Z")}
      />,
    );
    const warning = screen.getByText("Fecha límite superada");
    expect(warning.closest(".work-order-deadline")).toBeTruthy();
    expect(warning.querySelector("svg")).toBeTruthy();
    expect(warning.closest(".ids-tag")).toBeNull();
    expect(warning.textContent).toBe("Fecha límite superada");
    const summary = screen.getByText(/Hora y zona de OT-2/).closest("summary")!;
    await userEvent.setup().click(summary);
    expect(summary.parentElement!.hasAttribute("open")).toBe(true);
    expect(summary.querySelector("time")!.textContent).toBe("10 nov 2026");
    expect(summary.nextElementSibling!.textContent).toBe("12:00 · Ciudad de México");
  },
);
const items = [
  order("OT-6", "completed"),
  order("OT-5", "in_progress"),
  order("OT-4", "scheduled"),
  order("OT-3", "upcoming"),
  order("OT-2", "overdue"),
  order("OT-1", "scheduled", { definition: critical }),
  order("OT-7", "cancelled", { definition: critical }),
].sort(byAttention);

it.each(["lista", "bloques"] as const)(
  "starts with critical orders then due date in each group, without a false column sort in %s",
  (view) => {
    const records = [
      order("OT-1", "scheduled", { dueAt: "2026-11-12T18:00:00.000Z" }),
      order("OT-2", "overdue", { dueAt: "2026-11-11T18:00:00.000Z", ticketPriority: "high" }),
      order("OT-3", "scheduled", {
        dueAt: "2027-12-10T18:00:00.000Z",
        ticketPriority: "critical",
      }),
      order("OT-4", "scheduled", { dueAt: "2026-11-10T18:00:00.000Z" }),
      order("OT-5", "scheduled", { dueAt: null }),
      order("OT-6", "in_progress", { dueAt: "2026-11-10T18:00:00.000Z" }),
      order("OT-7", "in_progress", { dueAt: "2027-12-10T18:00:00.000Z", definition: critical }),
    ];
    render(
      <WorkOrdersCollection
        items={records}
        actions={() => null}
        view={view}
        onViewChange={() => undefined}
      />,
    );
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(
      [3, 4, 2, 1, 5, 7, 6].map((n) => `Ver orden OT-${n}`),
    );
    expect(document.querySelector("[aria-sort]")).toBeNull();
    expect(screen.getAllByText(/^12:00 · Ciudad de México$/)).toHaveLength(6);
    expect(screen.queryByText(/America\/Mexico_City/)).toBeNull();
  },
);

it("honors an explicit due-date sort before criticality and clears its indicator when returning to the default", async () => {
  const user = userEvent.setup();
  const records = [
    order("OT-1", "scheduled", { definition: critical, dueAt: "2027-12-10T18:00:00.000Z" }),
    order("OT-2", "scheduled", { dueAt: "2026-11-10T18:00:00.000Z" }),
  ];
  const props = {
    items: records,
    actions: () => null,
    view: "lista" as const,
    onViewChange: () => undefined,
  };
  const { rerender } = render(<WorkOrdersCollection {...props} />);
  await user.click(screen.getByRole("button", { name: "Fecha límite" }));
  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Ver orden OT-2",
    "Ver orden OT-1",
  ]);
  expect(screen.getByRole("columnheader", { name: "Fecha límite" }).getAttribute("aria-sort")).toBe(
    "ascending",
  );
  rerender(<WorkOrdersCollection {...props} sort={null} />);
  expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
    "Ver orden OT-1",
    "Ver orden OT-2",
  ]);
  expect(document.querySelector("[aria-sort]")).toBeNull();
});

it("groups by progress and uses priority only to order within the same progress group", () => {
  expect(items.map((o) => o.folio)).toEqual([
    "OT-1",
    "OT-2",
    "OT-3",
    "OT-4",
    "OT-5",
    "OT-6",
    "OT-7",
  ]);
  expect(orderGroup(items.at(-1)!)).toBe(5);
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
  expect(orderGroup({ ...fromTicket("critical"), state: "completed" })).toBe(4);
});

it("maps every real state without turning urgency into a progress stage", () => {
  const expected = {
    scheduled: 0,
    upcoming: 0,
    overdue: 0,
    in_progress: 1,
    with_observations: 2,
    nonconforming: 2,
    corrected: 3,
    completed: 4,
    cancelled: 5,
  };
  for (const state of workOrderStateSchema.options) {
    expect(orderGroup(order("OT-1", state))).toBe(expected[state]);
    expect(orderGroup(order("OT-1", state, { ticketPriority: "critical" }))).toBe(expected[state]);
  }
});

it("lists one sortable table per non-empty group with its count", () => {
  render(<RoutedWorkOrdersCollection items={items.slice(0, 3)} actions={() => null} />);
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Pendientes de iniciar · 3 órdenes",
  ]);
  const table = screen.getByRole("table", { name: "Pendientes de iniciar: 3 órdenes" });
  expect(within(table).getByRole("link", { name: "Ver orden OT-1" }).getAttribute("href")).toBe(
    "/maintenance/work-orders/id-OT-1",
  );
  expect(within(table).getByText("Crítica")).toBeTruthy();
});

it("shows real progress columns and keeps cancelled orders in a separate folded group", async () => {
  search = "vista=bloques";
  const user = userEvent.setup();
  render(<RoutedWorkOrdersCollection items={items} actions={() => null} />);
  const board = screen.getByRole("list", { name: "Tablero de órdenes" });
  const columns = within(board).getAllByRole("heading", { level: 2 });
  expect(columns.map((h) => h.textContent)).toEqual([
    "Pendientes de iniciar · 4 órdenes",
    "En atención · 1 orden",
    "Con seguimiento · 0 órdenes",
    "Correcciones registradas · 0 órdenes",
    "Cierre conforme · 1 orden",
  ]);
  expect(within(board).getByRole("link", { name: "Ver orden OT-6" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Ver orden OT-7" })).toBeNull();
  const toggle = screen.getByRole("button", { name: "Anuladas · 1 orden" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(toggle.getAttribute("aria-controls")!)?.hidden).toBe(true);
  await user.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("link", { name: "Ver orden OT-7" })).toBeTruthy();
  expect(within(board).queryByRole("link", { name: "Ver orden OT-7" })).toBeNull();
  expect(screen.getByRole("radio", { name: "Tablero" })).toHaveProperty("checked", true);
});

it.each(["lista", "bloques"] as const)(
  "separates conforming, follow-up and corrected results in %s without assuming correction means success",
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
    const followup = screen.getByRole("region", { name: "Con seguimiento · 2 órdenes" });
    const conforming = screen.getByRole("region", { name: "Cierre conforme · 1 orden" });
    const corrected = screen.getByRole("region", { name: "Correcciones registradas · 1 orden" });
    expect(within(followup).getAllByRole("link")).toHaveLength(2);
    expect(within(followup).getByText("Con observaciones").getAttribute("data-tone")).toBe(
      "warning",
    );
    expect(within(followup).getByText("No conforme").getAttribute("data-tone")).toBe("danger");
    expect(within(conforming).getByRole("link", { name: "Ver orden OT-11" })).toBeTruthy();
    expect(within(conforming).getByText("Completado").getAttribute("data-tone")).toBe("success");
    expect(within(corrected).getByRole("link", { name: "Ver orden OT-14" })).toBeTruthy();
    expect(within(corrected).getByText("Corregido").getAttribute("data-tone")).toBe("info");
    expect(
      within(corrected).getByText(
        /Correcciones versionadas. Consulta el resultado en la ejecución/,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ver orden OT-15" })).toBeNull();
    if (view === "bloques") {
      expect(
        conforming.parentElement?.classList.contains("work-order-board__column--success"),
      ).toBe(true);
      expect(followup.parentElement?.classList.contains("work-order-board__column--info")).toBe(
        true,
      );
      expect(corrected.parentElement?.classList.contains("work-order-board__column--info")).toBe(
        true,
      );
    }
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
  const scheduled = screen.getByRole("table", { name: "Pendientes de iniciar: 3 órdenes" });
  await user.click(within(scheduled).getByRole("button", { name: /^Máquina/u }));
  await user.click(screen.getByRole("button", { name: "Anuladas · 1 orden" }));
  const links = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));
  expect(links()).toEqual(
    ["OT-5", "OT-2", "OT-1", "OT-4", "OT-3"].map((folio) => `/maintenance/work-orders/id-${folio}`),
  );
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
  expect(screen.queryByRole("link", { name: "Ver orden OT-7" })).toBeNull();
  rerender(<WorkOrdersCollection {...props} showCancelled />);
  expect(screen.getByRole("link", { name: "Ver orden OT-7" })).toBeTruthy();
});

it.each(["lista", "bloques"] as const)(
  "preserves contextual links and independent internal actions in %s",
  async (view) => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(
      <WorkOrdersCollection
        items={[order("OT-1", "in_progress")]}
        actions={() => <button onClick={action}>Descargar para trabajar</button>}
        view={view}
        onViewChange={() => undefined}
        getOrderHref={(item) => `/maintenance/work-orders/${item.id}?origen=ordenes`}
        getOrderLinkId={(item) => `orden-${item.id}`}
      />,
    );
    const link = screen.getByRole("link", { name: "Ver orden OT-1" });
    expect(link.getAttribute("href")).toBe("/maintenance/work-orders/id-OT-1?origen=ordenes");
    expect(link.id).toBe("orden-id-OT-1");
    expect(link.hasAttribute("data-row-link")).toBe(true);
    const navigate = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", navigate);
    await user.click(screen.getByRole("button", { name: "Descargar para trabajar" }));
    expect(action).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
    if (view === "lista") {
      await user.click(screen.getByRole("cell", { name: "ICE24-001" }));
      expect(navigate).toHaveBeenCalledOnce();
    }
    link.focus();
    await user.keyboard("{Enter}");
    expect(navigate).toHaveBeenCalledTimes(view === "lista" ? 2 : 1);
  },
);

it("uses controlled sorting without changing progress or losing cancelled disclosure", async () => {
  const user = userEvent.setup();
  const onSortChange = vi.fn();
  render(
    <WorkOrdersCollection
      items={[order("OT-1", "scheduled"), order("OT-2", "scheduled")]}
      actions={() => null}
      view="lista"
      onViewChange={() => undefined}
      sort={{ columnId: "folio", direction: "descending" }}
      onSortChange={onSortChange}
    />,
  );
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/maintenance/work-orders/id-OT-2",
    "/maintenance/work-orders/id-OT-1",
  ]);
  await user.click(screen.getByRole("button", { name: /^Folio/ }));
  expect(onSortChange).toHaveBeenCalledWith({ columnId: "folio", direction: "ascending" });
});

it("keeps a newly scheduled critical order neutral and declares the represented count", () => {
  render(
    <WorkOrdersCollection
      items={[order("OT-1", "scheduled", { definition: critical })]}
      actions={() => null}
      view="bloques"
      onViewChange={() => undefined}
    />,
  );
  const pending = screen.getByRole("region", { name: "Pendientes de iniciar · 1 orden" });
  expect(pending.querySelector('[data-tone="success"]')).toBeNull();
  expect(within(pending).getByText("Crítica").getAttribute("data-tone")).toBe("danger");
  expect(within(pending).getByText("Programado").getAttribute("data-tone")).toBe("nodata");
  expect(screen.getByText(/Cada grupo cuenta sólo las órdenes cargadas/)).toBeTruthy();
});

it("says how many orders of a group are still folded", () => {
  const loaded = [1, 2, 3].map((n) => order(`OT-${n}`, "scheduled"));
  render(
    <WorkOrdersCollection
      items={loaded.slice(0, 2)}
      loadedItems={loaded}
      actions={() => null}
      view="lista"
      onViewChange={() => undefined}
    />,
  );
  expect(
    screen.getByRole("heading", { name: "Pendientes de iniciar · 2 de 3 órdenes" }),
  ).toBeTruthy();
});

it("sorts all loaded records before a visible slice and keeps progress groups stable", () => {
  const loaded = Array.from({ length: 100 }, (_, index) => order(`OT-${index + 1}`, "scheduled"));
  const sorted = sortWorkOrders([...loaded, order("OT-999", "cancelled")], {
    columnId: "folio",
    direction: "descending",
  });
  expect(sorted.slice(0, 20).map((item) => item.folio)).toEqual(
    Array.from({ length: 20 }, (_, index) => `OT-${100 - index}`),
  );
  expect(sorted.at(-1)?.state).toBe("cancelled");
  expect(loaded[0]?.folio).toBe("OT-1");
});

it.each(["lista", "bloques"] as const)(
  "shows real due dates and configured notice periods for open orders in %s, including reopened execution",
  (view) => {
    const now = Date.parse("2026-11-10T18:00:00.000Z");
    const records = [
      order("OT-1", "in_progress"),
      order("OT-2", "in_progress", {
        dueAt: "2026-11-15T18:00:00.000Z",
        alertAt: "2026-11-10T18:00:00.000Z",
      }),
      order("OT-3", "in_progress", { dueAt: "2026-11-15T18:00:00.000Z", alertAt: null }),
      order("OT-4", "in_progress", { dueAt: null, alertAt: null }),
      order("OT-5", "completed"),
      order("OT-6", "nonconforming"),
      order("OT-7", "corrected"),
      order("OT-8", "cancelled"),
    ];
    render(
      <WorkOrdersCollection
        items={records}
        actions={() => null}
        view={view}
        onViewChange={() => undefined}
        now={now}
        showCancelled
      />,
    );
    const ongoing = screen.getByRole("region", { name: "En atención · 4 órdenes" });
    expect(within(ongoing).getAllByText("Fecha límite superada")).toHaveLength(1);
    expect(within(ongoing).getAllByText("En periodo de aviso")).toHaveLength(1);
    expect(screen.getAllByText("Fecha límite superada")).toHaveLength(1);
    expect(screen.getAllByText("En periodo de aviso")).toHaveLength(1);
    expect(screen.getByText(/Ejecución en curso, incluidas las órdenes reabiertas/)).toBeTruthy();
    expect(
      within(ongoing).getByText(view === "lista" ? "Sin fecha" : "Fecha límite: Sin fecha"),
    ).toBeTruthy();
  },
);
