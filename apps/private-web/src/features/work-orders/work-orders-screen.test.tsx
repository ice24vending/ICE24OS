// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { WorkOrderDetail } from "@ice24/contracts";
import { demoOrderDefinition } from "../../server/demo/work-order-fixtures";
import { WorkOrdersScreen } from "./work-orders-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/maintenance/work-orders",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
afterEach(cleanup);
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
  expect(screen.getByRole("button", { name: "Filtros (1)" }).getAttribute("aria-expanded")).toBe(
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

it("keeps effective filters separate from drafts and preserves view, context and page size", () => {
  const machineId = detail.order.machineId;
  render(
    <WorkOrdersScreen
      mode="list"
      contextId="context"
      csrfToken="csrf"
      items={[detail.order]}
      collectionView="bloques"
      lockedMachineId={machineId}
      filters={{ view: "assigned", machineId, state: "scheduled", limit: "4" }}
      nextCursor="next-id"
    />,
  );
  const summary = document.querySelector(".work-order-filter-summary")!;
  expect(summary.textContent).toContain("Estado: Programado");
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  expect(summary.textContent).toContain("Estado: Programado");
  expect(summary.textContent).not.toContain("Completado");
  expect(screen.getByText(/Cambios sin aplicar/)).toBeTruthy();
  const form = screen.getByRole("form", { name: "Filtrar órdenes" }) as HTMLFormElement;
  const data = new FormData(form);
  expect(data.get("vista")).toBe("bloques");
  expect(data.get("limit")).toBe("4");
  expect(data.get("state")).toBe("completed");
  expect(data.get("machineId")).toBe(machineId);
  const clear = new URL(
    screen.getByRole("link", { name: "Limpiar filtros" }).getAttribute("href")!,
    "http://localhost",
  );
  expect(Object.fromEntries(clear.searchParams)).toEqual({ vista: "bloques", machineId });
  const next = new URL(
    screen.getByRole("link", { name: "Siguiente página" }).getAttribute("href")!,
    "http://localhost",
  );
  expect(Object.fromEntries(next.searchParams)).toEqual({
    vista: "bloques",
    view: "assigned",
    machineId,
    state: "scheduled",
    limit: "4",
    cursor: "next-id",
  });
});

it("leaves a forbidden list for the summary instead of retrying the forbidden route", () => {
  render(<WorkOrdersScreen mode="list" failure="forbidden" contextId="context" csrfToken="csrf" />);
  expect(screen.getByRole("link", { name: "Ir al resumen" }).getAttribute("href")).toBe("/summary");
  expect(screen.queryByText("Volver a intentar")).toBeNull();
});
