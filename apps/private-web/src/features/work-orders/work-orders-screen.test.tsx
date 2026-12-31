// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { WorkOrderDetail } from "@ice24/contracts";
import { demoOrderDefinition } from "../../server/demo/work-order-fixtures";
import { DownloadedOrdersList } from "../sync/downloaded-orders";
import { RoutedWorkOrdersScreen, WorkOrdersScreen } from "./work-orders-screen";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/maintenance/work-orders",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.query),
}));
afterEach(() => {
  cleanup();
  navigation.replace.mockReset();
  navigation.query = "";
});
const detail: WorkOrderDetail = {
  order: {
    id: "order-1",
    folio: "OT-000001",
    machineId: "machine-1",
    machineCode: "ICE24-001",
    branchId: "branch-1",
    sourceType: "ticket",
    sourceId: "ticket-1",
    ticketId: "ticket-1",
    activityId: null,
    assigneeId: "technician-1",
    assigneeName: "Técnico asignado",
    templateId: "template-1",
    templateVersion: 1,
    definition: demoOrderDefinition,
    state: "scheduled",
    dueAt: null,
    alertAt: null,
    rowVersion: 1,
    createdAt: "2026-11-03T16:00:00.000Z",
  },
  events: [],
  canReassign: false,
  actions: [
    { action: "start", allowed: false, message: "No tienes permiso para esta acción." },
    { action: "expire", allowed: false, message: "La fecha límite aún no se supera." },
  ],
};
it("restarts the server cursor and combines folio with the other order filters", () => {
  const change = vi.fn();
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[detail.order]}
      filters={{ view: "assigned", state: "scheduled", cursor: "old" }}
      onFiltersChange={change}
    />,
  );
  const search = screen.getByRole("searchbox", { name: "Buscar por folio" });
  fireEvent.change(search, { target: { value: "ot-000004" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(Object.fromEntries(change.mock.lastCall![0])).toEqual({
    view: "assigned",
    vista: "lista",
    state: "scheduled",
    folio: "ot-000004",
  });
  fireEvent.click(screen.getByRole("button", { name: "Quitar Folio: ot-000004" }));
  expect(change.mock.lastCall![0].has("folio")).toBe(false);
});
it.each(["4", "000004", "ot-000004", "OT-000004"])(
  "filters local packages by literal folio %s",
  (folio) => {
    const items = ["OT-000004", "OT-000001"].map((id) => ({
      formatVersion: 1 as const,
      policy: "F7-D03-proposal" as const,
      accountId: "account",
      userId: "user",
      order: { ...detail.order, id, folio: id },
      execution: null,
      lease: {
        id: "lease",
        deviceId: "device",
        userId: "user",
        downloadedAt: "2026-12-25T08:00:00Z",
        expiresAt: "2026-12-26T08:00:00Z",
      },
    }));
    render(<DownloadedOrdersList items={items} message="Descargas" filters={{ folio }} />);
    expect(screen.getByText(/OT-000004/)).toBeTruthy();
    expect(screen.queryByText(/OT-000001/)).toBeNull();
  },
);
it("shows filters on first load without an active filter", () => {
  render(<WorkOrdersScreen mode="list" contextId="context" csrfToken="csrf" items={[]} />);
  expect(screen.getByRole("button", { name: "Filtros" }).getAttribute("aria-expanded")).toBe(
    "false",
  );
  expect(screen.getByRole("group", { name: "Filtros" })).toBeTruthy();
  expect(
    within(screen.getByRole("form", { name: "Filtrar órdenes" })).getAllByRole("combobox"),
  ).toHaveLength(4);
});
it("offers consultation instead of a blocked start and associates each administrative guard", () => {
  render(<WorkOrdersScreen mode="detail" contextId="context" csrfToken="csrf" detail={detail} />);
  expect(screen.getByRole("complementary", { name: "Modo consulta" }).textContent).toContain(
    "Solo el técnico asignado",
  );
  expect(screen.queryByRole("button", { name: "Iniciar orden" })).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "Consultar ejecución" })
      .classList.contains("ids-button--primary"),
  ).toBe(true);
  const button = within(
    screen.getByRole("region", { name: "Administración del estado" }),
  ).getByRole("button", { name: "Marcar vencido" });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(document.getElementById(button.getAttribute("aria-describedby")!)?.textContent).toBe(
    "La fecha límite aún no se supera.",
  );
});
it.each([
  [
    "Solo el técnico responsable con acceso vigente puede iniciar.",
    "Ana Torres tiene asignada esta orden",
  ],
  ["La orden cambió. Recarga antes de continuar.", "La orden cambió. Recarga antes de continuar."],
  ["No tienes permiso para esta acción.", "No tienes permiso para esta acción."],
])("keeps the specific reason for consultation: %s", (message, expected) => {
  render(
    <WorkOrdersScreen
      mode="detail"
      contextId="context"
      csrfToken="csrf"
      detail={{
        ...detail,
        order: { ...detail.order, assigneeName: "Ana Torres" },
        actions: [
          { action: "start", allowed: false, message },
          { action: "notify", allowed: false, message: "No tienes permiso para esta acción." },
          { action: "expire", allowed: false, message: "No tienes permiso para esta acción." },
        ],
      }}
    />,
  );
  expect(screen.getByRole("complementary", { name: "Modo consulta" }).textContent).toContain(
    expected,
  );
  expect(screen.queryByRole("button", { name: /Marcar/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Consultar ejecución" }).closest("header")).toBeTruthy();
  expect(document.querySelectorAll(".ids-button--primary")).toHaveLength(1);
  expect(
    screen
      .getByRole("link", { name: "Centro de sincronización" })
      .classList.contains("ids-button--tertiary"),
  ).toBe(true);
});
it("gives an allowed start primary priority while consultation remains secondary", () => {
  render(
    <WorkOrdersScreen
      mode="detail"
      contextId="context"
      csrfToken="csrf"
      detail={{ ...detail, actions: [{ action: "start", allowed: true, message: "" }] }}
    />,
  );
  const start = screen.getByRole("button", { name: "Iniciar orden" });
  expect(start.closest("header")).toBeTruthy();
  expect(document.querySelectorAll(".ids-button--primary")).toHaveLength(1);
  expect((start as HTMLButtonElement).disabled).toBe(false);
  expect(start.classList.contains("ids-button--primary")).toBe(true);
  expect(
    screen
      .getByRole("link", { name: "Consultar ejecución" })
      .classList.contains("ids-button--secondary"),
  ).toBe(true);
  expect(screen.queryByRole("complementary", { name: "Modo consulta" })).toBeNull();
});

it("guides creation without an origin instead of showing a service failure", () => {
  render(<WorkOrdersScreen mode="create" needsSource contextId="context" csrfToken="csrf" />);
  expect(
    screen.getByText("Para asignar un técnico, elige un ticket o una actividad programada."),
  ).toBeTruthy();
  expect(screen.queryByText("No fue posible completar la consulta")).toBeNull();
  expect(screen.getByRole("link", { name: "Lista de actividades" }).getAttribute("href")).toBe(
    "/maintenance?view=list",
  );
});
it("uses a useful destination for forbidden creation", () => {
  render(
    <WorkOrdersScreen
      mode="create"
      failure="forbidden"
      needsSource
      contextId="context"
      csrfToken="csrf"
    />,
  );
  expect(screen.queryByText("Volver a intentar")).toBeNull();
  expect(screen.getByRole("link", { name: "Volver a órdenes" })).toBeTruthy();
});
it("shows 20 compact rows, loads the remaining 16 and hides the technician assignee filter", () => {
  const items = Array.from({ length: 36 }, (_, i) => ({
    ...detail.order,
    id: `order-${i}`,
    folio: `OT-${i}`,
  }));
  render(
    <WorkOrdersScreen
      mode="list"
      canDownloadRoute
      contextId="context"
      csrfToken="csrf"
      items={items}
    />,
  );
  expect(screen.queryByLabelText("Responsable")).toBeNull();
  const rows = () => document.querySelectorAll(".ids-table__row--linked");
  expect(rows()).toHaveLength(20);
  expect(screen.getByText("Mostrando 20 de 36 órdenes cargadas en esta página.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cargar más órdenes" }));
  expect(rows()).toHaveLength(36);
  expect(screen.getByText("Mostrando 36 de 36 órdenes cargadas en esta página.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cargar más órdenes" })).toBeNull();
});

it.each([0, 1, 4])("reports %s loaded orders without implying an account total", (count) => {
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={Array.from({ length: count }, (_, i) => ({
        ...detail.order,
        id: `o-${i}`,
        folio: `OT-${i}`,
      }))}
    />,
  );
  expect(
    screen.getByText(
      `Mostrando ${count} de ${count} ${count === 1 ? "orden cargada" : "órdenes cargadas"} en esta página.`,
    ),
  ).toBeTruthy();
});

it.each([25, 94])(
  "shows every loaded board column after %s pending orders while keeping the list limit and next page",
  (pendingCount) => {
    const states = [
      "in_progress",
      "with_observations",
      "nonconforming",
      "corrected",
      "completed",
      "cancelled",
    ] as const;
    const items = [
      ...Array.from({ length: pendingCount }, (_, index) => ({
        ...detail.order,
        id: `pending-${index}`,
        folio: `OT-${index}`,
      })),
      ...states.map((state) => ({ ...detail.order, id: state, folio: `OT-${state}`, state })),
    ];
    render(
      <WorkOrdersScreen
        mode="list"
        contextId="context"
        csrfToken="csrf"
        items={items}
        nextCursor="next-page"
        queryString="mostrar=20&cuenta=account"
      />,
    );
    expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(20);
    expect(screen.queryByRole("link", { name: "Siguiente página" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Tablero" }));
    expect(screen.queryByRole("button", { name: "Cargar más órdenes" })).toBeNull();
    for (const [label, count] of [
      ["Pendientes de iniciar", pendingCount],
      ["En atención", 1],
      ["Con seguimiento", 2],
      ["Correcciones registradas", 1],
      ["Cierre conforme", 1],
    ] as const) {
      const group = screen.getByRole("region", {
        name: `${label} · ${count} ${count === 1 ? "orden" : "órdenes"}`,
      });
      expect(within(group).getAllByRole("link")).toHaveLength(count);
      expect(within(group).queryByText("Sin órdenes")).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: "Anuladas · 1 orden" }));
    expect(screen.getByRole("link", { name: "Ver orden OT-cancelled" })).toBeTruthy();
    expect(
      screen.getByText(
        `Mostrando ${items.length} de ${items.length} órdenes cargadas en esta página; hay más páginas.`,
      ),
    ).toBeTruthy();
    const next = new URL(
      screen.getByRole("link", { name: "Siguiente página" }).getAttribute("href")!,
      "https://test.invalid",
    );
    expect(Object.fromEntries(next.searchParams)).toMatchObject({
      cursor: "next-page",
      vista: "bloques",
      cuenta: "account",
      anuladas: "1",
    });
    expect(next.searchParams.has("mostrar")).toBe(false);
    expect(next.searchParams.has("orden")).toBe(false);
    fireEvent.click(screen.getByRole("radio", { name: "Lista" }));
    expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(20);
    expect(screen.getByRole("button", { name: "Cargar más órdenes" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Siguiente página" })).toBeNull();
  },
);

it("preserves default critical-first ordering in return URLs, filters and reloaded presentation", () => {
  const items = [
    { ...detail.order, id: "near", folio: "OT-near", dueAt: "2026-11-10T18:00:00.000Z" },
    {
      ...detail.order,
      id: "critical",
      folio: "OT-critical",
      dueAt: "2027-12-10T18:00:00.000Z",
      ticketPriority: "critical" as const,
    },
  ];
  const onFiltersChange = vi.fn();
  const props = {
    mode: "list" as const,
    contextId: "context",
    csrfToken: "csrf",
    items,
    onFiltersChange,
  };
  const { rerender } = render(<WorkOrdersScreen {...props} />);
  const names = () =>
    screen.getAllByRole("link", { name: /^Ver orden/ }).map((link) => link.textContent);
  expect(names()).toEqual(["Ver orden OT-critical", "Ver orden OT-near"]);
  const href = screen.getByRole("link", { name: "Ver orden OT-critical" }).getAttribute("href")!;
  const origin = new URL(
    new URL(href, "https://test.invalid").searchParams.get("desde")!,
    "https://test.invalid",
  );
  expect(origin.searchParams.has("orden")).toBe(false);
  expect(origin.searchParams.has("direccion")).toBe(false);
  rerender(<WorkOrdersScreen {...props} queryString={origin.searchParams.toString()} />);
  expect(names()).toEqual(["Ver orden OT-critical", "Ver orden OT-near"]);
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "scheduled" },
  });
  expect(onFiltersChange.mock.calls.at(-1)![0].has("orden")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Fecha límite" }));
  expect(names()).toEqual(["Ver orden OT-near", "Ver orden OT-critical"]);
  expect(screen.getByRole("columnheader", { name: "Fecha límite" }).getAttribute("aria-sort")).toBe(
    "ascending",
  );
});

it("counts only visible records and reveals cancelled orders independently of follow-up", () => {
  const items = ["completed", "with_observations", "corrected", "cancelled"].map((state, i) => ({
    ...detail.order,
    id: `o-${i}`,
    folio: `OT-${i}`,
    state: state as WorkOrderDetail["order"]["state"],
  }));
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={items}
      nextCursor="next-id"
    />,
  );
  expect(
    screen.getByText("Mostrando 3 de 4 órdenes cargadas en esta página; hay más páginas."),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Anuladas/ }));
  expect(
    screen.getByText("Mostrando 4 de 4 órdenes cargadas en esta página; hay más páginas."),
  ).toBeTruthy();
});

it("applies changes immediately while preserving scope, presentation, context and page size", () => {
  const machineId = detail.order.machineId;
  const change = vi.fn();
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[detail.order]}
      collectionView="bloques"
      lockedMachineId={machineId}
      filters={{ view: "assigned", machineId, state: "scheduled", limit: "4" }}
      queryString="context=active&cursor=old-page"
      onFiltersChange={change}
      nextCursor="next-id"
    />,
  );
  expect(screen.getByRole("button", { name: "Quitar Estado: Programado" })).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  expect(screen.getByRole("button", { name: "Quitar Estado: Completado" })).toBeTruthy();
  expect(screen.queryByText(/Cambios sin aplicar/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Aplicar filtros" })).toBeNull();
  expect(screen.getByRole("combobox", { name: "Alcance de órdenes" })).toBeTruthy();
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    context: "active",
    vista: "bloques",
    view: "assigned",
    machineId,
    state: "completed",
    limit: "4",
  });
  const form = screen.getByRole("form", { name: "Filtrar órdenes" }) as HTMLFormElement;
  const data = new FormData(form);
  expect(data.get("vista")).toBe("bloques");
  expect(data.get("limit")).toBe("4");
  expect(data.get("state")).toBe("completed");
  expect(data.get("machineId")).toBe(machineId);
  const next = new URL(
    screen.getByRole("link", { name: "Siguiente página" }).getAttribute("href")!,
    "http://localhost",
  );
  expect(Object.fromEntries(next.searchParams)).toEqual({
    vista: "bloques",
    context: "active",
    view: "assigned",
    machineId,
    state: "completed",
    limit: "4",
    cursor: "next-id",
    anuladas: "0",
  });
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    context: "active",
    vista: "bloques",
    view: "assigned",
    machineId,
    limit: "4",
  });
});

it("composes rapid changes and removes one filter without clearing the other", () => {
  const change = vi.fn();
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[detail.order]}
      filters={{ view: "assigned", limit: "4", cursor: "old" }}
      onFiltersChange={change}
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Máquina" }), {
    target: { value: detail.order.machineId },
  });
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    view: "assigned",
    limit: "4",
    vista: "lista",
    state: "completed",
    machineId: detail.order.machineId,
  });
  fireEvent.click(screen.getByRole("button", { name: "Quitar Estado: Completado" }));
  expect(change.mock.calls.at(-1)![0].get("machineId")).toBe(detail.order.machineId);
  expect(change.mock.calls.at(-1)![0].has("state")).toBe(false);
});

it("uses router.replace without scrolling and keeps focus as server filters update", () => {
  navigation.query = "view=assigned&vista=lista&context=active";
  const base = {
    mode: "list" as const,
    contextId: "context",
    csrfToken: "csrf",
    items: [detail.order],
  };
  const view = render(<RoutedWorkOrdersScreen {...base} filters={{ view: "assigned" }} />);
  const state = screen.getByRole("combobox", { name: "Estado" });
  state.focus();
  fireEvent.change(state, { target: { value: "completed" } });
  const [href, options] = navigation.replace.mock.calls.at(-1)!;
  expect(options).toEqual({ scroll: false });
  expect(new URL(href, "http://test").searchParams.get("state")).toBe("completed");
  navigation.query = new URL(href, "http://test").search;
  view.rerender(
    <RoutedWorkOrdersScreen {...base} filters={{ view: "assigned", state: "completed" }} />,
  );
  expect(screen.getByRole("combobox", { name: "Estado" })).toBe(state);
  expect(document.activeElement).toBe(state);
});

it("restores URL filters through A to B to A without retaining an old pending selection", () => {
  const change = vi.fn();
  const base = {
    mode: "list" as const,
    contextId: "context",
    csrfToken: "csrf",
    items: [detail.order],
    onFiltersChange: change,
  };
  const view = render(<WorkOrdersScreen {...base} filters={{ view: "assigned" }} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  view.rerender(<WorkOrdersScreen {...base} filters={{ view: "assigned", state: "completed" }} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Máquina" }), {
    target: { value: detail.order.machineId },
  });
  view.rerender(<WorkOrdersScreen {...base} filters={{ view: "assigned" }} />);
  expect(screen.getByRole("combobox", { name: "Estado" })).toHaveProperty("value", "");
  expect(screen.getByRole("combobox", { name: "Máquina" })).toHaveProperty("value", "");
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "overdue" },
  });
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    view: "assigned",
    vista: "lista",
    state: "overdue",
  });
});

it.each(["filter-first", "view-first"])(
  "composes filters and presentation before the URL commits (%s)",
  (sequence) => {
    navigation.query = "view=assigned&vista=lista&limit=4&context=active&cursor=old";
    render(
      <RoutedWorkOrdersScreen
        mode="list"
        contextId="context"
        csrfToken="csrf"
        items={[detail.order]}
        filters={{ view: "assigned", limit: "4", cursor: "old" }}
      />,
    );
    const selectState = () =>
      fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
        target: { value: "completed" },
      });
    const selectView = () => fireEvent.click(screen.getByRole("radio", { name: "Tablero" }));
    if (sequence === "filter-first") {
      selectState();
      selectView();
    } else {
      selectView();
      expect(
        new URL(navigation.replace.mock.calls.at(-1)![0], "http://test").searchParams.get("cursor"),
      ).toBe("old");
      selectState();
    }
    const [href, options] = navigation.replace.mock.calls.at(-1)!;
    expect(Object.fromEntries(new URL(href, "http://test").searchParams)).toEqual({
      view: "assigned",
      vista: "bloques",
      limit: "4",
      context: "active",
      state: "completed",
    });
    expect(options).toEqual({ scroll: false });
    expect(screen.getByRole("combobox", { name: "Estado" })).toHaveProperty("value", "completed");
  },
);

it("leaves a forbidden list for the summary instead of retrying the forbidden route", () => {
  render(<WorkOrdersScreen mode="list" failure="forbidden" contextId="context" csrfToken="csrf" />);
  expect(screen.getByRole("link", { name: "Ir al resumen" }).getAttribute("href")).toBe("/summary");
  expect(screen.queryByText("Volver a intentar")).toBeNull();
});

it("restores presentation from a changed URL and orders the entire loaded page before slicing", () => {
  const items = Array.from({ length: 100 }, (_, i) => ({
    ...detail.order,
    id: `order-${i + 1}`,
    folio: `OT-${String(i + 1).padStart(3, "0")}`,
  }));
  const props = { mode: "list" as const, contextId: "context", csrfToken: "csrf", items };
  const view = render(
    <WorkOrdersScreen {...props} queryString="orden=folio&direccion=desc&mostrar=40" />,
  );
  const rows = () => document.querySelectorAll(".ids-table__row--linked");
  expect(rows()).toHaveLength(40);
  expect(rows()[0]?.textContent).toContain("OT-100");
  view.rerender(<WorkOrdersScreen {...props} queryString="orden=folio&direccion=asc&mostrar=20" />);
  expect(rows()).toHaveLength(20);
  expect(rows()[0]?.textContent).toContain("OT-001");
});

it("preserves the latest sort and cancelled visibility on the next page without carrying the loaded amount", () => {
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[{ ...detail.order, state: "cancelled" }]}
      nextCursor="next"
      queryString="orden=folio&direccion=desc&mostrar=40&anuladas=1&cuenta=account"
    />,
  );
  const href = screen.getByRole("link", { name: "Siguiente página" }).getAttribute("href")!;
  const query = new URL(href, "http://test").searchParams;
  expect(Object.fromEntries(query)).toMatchObject({
    orden: "folio",
    direccion: "desc",
    anuladas: "1",
    cursor: "next",
    cuenta: "account",
  });
  expect(query.has("mostrar")).toBe(false);
});

it("caps a bookmarked partial page at the loaded limit and preserves it after URL commit and return", () => {
  const items = Array.from({ length: 100 }, (_, index) => ({
    ...detail.order,
    id: `order-${index + 1}`,
    folio: `OT-${String(index + 1).padStart(3, "0")}`,
  }));
  const onPresentationChange = vi.fn();
  const props = {
    mode: "list" as const,
    contextId: "context",
    csrfToken: "csrf",
    items,
    onPresentationChange,
  };
  const view = render(<WorkOrdersScreen {...props} queryString="mostrar=99" />);
  expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(99);
  fireEvent.click(screen.getByRole("button", { name: "Cargar más órdenes" }));
  expect(onPresentationChange).toHaveBeenLastCalledWith({ mostrar: "100" });
  view.rerender(<WorkOrdersScreen {...props} queryString="mostrar=100" />);
  expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(100);
  expect(screen.queryByRole("button", { name: "Cargar más órdenes" })).toBeNull();
  const href = screen.getByRole("link", { name: "Ver orden OT-100" }).getAttribute("href")!;
  const origin = new URL(href, "https://ice24.invalid").searchParams.get("desde")!;
  expect(new URL(origin, "https://ice24.invalid").searchParams.get("mostrar")).toBe("100");
});

it("restores the requested visible amount when a committed URL also changes the result filters", () => {
  const items = Array.from({ length: 60 }, (_, index) => ({
    ...detail.order,
    id: `order-${index + 1}`,
    folio: `OT-${String(index + 1).padStart(3, "0")}`,
  }));
  const props = { mode: "list" as const, contextId: "context", csrfToken: "csrf" };
  const view = render(
    <WorkOrdersScreen
      {...props}
      items={items}
      filters={{ state: "scheduled", view: "pending" }}
      queryString="state=scheduled&mostrar=20"
    />,
  );
  expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(20);
  view.rerender(
    <WorkOrdersScreen
      {...props}
      items={items.map((order) => ({ ...order, state: "completed" }))}
      filters={{ state: "completed", view: "pending" }}
      queryString="state=completed&mostrar=40"
    />,
  );
  expect(document.querySelectorAll(".ids-table__row--linked")).toHaveLength(40);
  expect(screen.getByRole("combobox", { name: "Estado" })).toHaveProperty("value", "completed");
  expect(document.querySelector(".work-order-count")?.textContent).toContain("Mostrando 40 de 60");
});

it("keeps the latest sort and cancelled disclosure when filtering after an explicit initial presentation", () => {
  const onFiltersChange = vi.fn();
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[
        detail.order,
        { ...detail.order, id: "cancelled", folio: "OT-2", state: "cancelled" },
      ]}
      queryString="orden=folio&direccion=asc&anuladas=0&mostrar=40"
      onFiltersChange={onFiltersChange}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Folio/ }));
  fireEvent.click(screen.getByRole("button", { name: "Anuladas · 1 orden" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  const query: URLSearchParams = onFiltersChange.mock.calls.at(-1)![0];
  expect(Object.fromEntries(query)).toMatchObject({
    state: "completed",
    orden: "folio",
    direccion: "desc",
    anuladas: "1",
  });
  expect(query.has("mostrar")).toBe(false);
});
