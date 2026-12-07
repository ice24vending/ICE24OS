// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { WorkOrderDetail } from "@ice24/contracts";
import { demoOrderDefinition } from "../../server/demo/work-order-fixtures";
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
