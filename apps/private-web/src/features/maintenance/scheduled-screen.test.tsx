// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import {
  RoutedScheduledScreen,
  ScheduledScreen,
  type ScheduledScreenProps,
} from "./scheduled-screen";
import { MaintenanceMachineFilter } from "./machine-filter";
const navigation = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.query),
}));
afterEach(() => {
  cleanup();
  navigation.replace.mockReset();
  navigation.query = "";
});
const machine = "20000000-0000-4000-8000-000000000001";
const person = "30000000-0000-4000-8000-000000000001";
const props: ScheduledScreenProps = {
  today: "2026-10-20",
  filters: { limit: 50 },
  calendar: false,
  items: [],
  nextCursor: null,
};

it("searches by folio/name with keyboard, submits only the ID and cancels uncommitted text", async () => {
  const user = userEvent.setup();
  const view = render(
    <form>
      <MaintenanceMachineFilter
        options={[
          { value: machine, label: "ICE24-001 · Fábrica Centro" },
          { value: person, label: "ICE24-002 · Alameda" },
        ]}
      />
    </form>,
  );
  const input = screen.getByRole("combobox", { name: "Máquina" });
  await user.type(input, "fabrica");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(new FormData(view.container.querySelector("form")!).get("machineId")).toBe(machine);
  await user.clear(input);
  await user.type(input, "002");
  await user.keyboard("{ArrowUp}{Enter}");
  expect(new FormData(view.container.querySelector("form")!).get("machineId")).toBe(person);
  await user.type(input, "sin coincidencia");
  expect(screen.getByRole("status").textContent).toContain("No hay máquinas");
  await user.keyboard("{Escape}");
  expect((input as HTMLInputElement).value).toBe("ICE24-002 · Alameda");
  await user.click(screen.getByRole("button", { name: "Quitar filtro de máquina" }));
  expect(new FormData(view.container.querySelector("form")!).get("machineId")).toBe("");
});
it("distinguishes empty states and exposes applied filters/clear without opening mobile filters", () => {
  const { rerender } = render(<ScheduledScreen {...props} />);
  expect(screen.getByText("Todavía no hay actividades programadas en tu contexto.")).toBeTruthy();
  rerender(
    <ScheduledScreen
      {...props}
      filters={{ limit: 50, state: "overdue", period: "next7days", assigneeId: person }}
      assigneeOptions={[{ value: person, label: "Ana Torres" }]}
    />,
  );
  expect(screen.getByRole("button", { name: "Filtros (3)" })).toBeTruthy();
  expect(screen.getByText("No hay actividades con estos filtros en tu contexto.")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "Limpiar filtros" })).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Quitar Estado: Vencida" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Aplicar filtros" })).toBeNull();
  expect(screen.getByRole("option", { name: "Ana Torres" })).toHaveProperty("value", person);
  const destination = new URL(
    screen.getByRole("link", { name: "Calendario" }).getAttribute("href")!,
    "http://test",
  );
  expect(destination.searchParams.get("assigneeId")).toBe(person);
  expect(destination.searchParams.get("period")).toBe("next7days");
});
it("validates a custom range and removes date fields for relative periods", () => {
  render(
    <ScheduledScreen
      {...props}
      filters={{
        limit: 50,
        period: "custom",
        from: "2026-10-22",
        to: "2026-10-20",
        cursor: machine,
      }}
    />,
  );
  const form = screen.getByRole("form", { name: "Filtrar mantenimiento" });
  expect(fireEvent.submit(form)).toBe(false);
  expect(screen.getByRole("alert").textContent).toContain("igual o posterior");
  const url = new URL(
    screen.getByRole("link", { name: "Calendario" }).getAttribute("href")!,
    "http://test",
  );
  expect(url.searchParams.has("cursor")).toBe(false);
  expect(url.searchParams.get("from")).toBe("2026-10-22");
  fireEvent.change(screen.getByRole("combobox", { name: "Periodo" }), {
    target: { value: "next30days" },
  });
  expect(within(form).queryByLabelText("Desde", { exact: false })).toBeNull();
  expect(new FormData(form as HTMLFormElement).has("from")).toBe(false);
});
it("applies only complete valid date ranges and keeps other filters, view and page size", () => {
  const change = vi.fn();
  render(
    <ScheduledScreen
      {...props}
      filters={{ limit: 25, state: "overdue", cursor: machine }}
      onFiltersChange={change}
      queryString="context=active"
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Periodo" }), {
    target: { value: "custom" },
  });
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Desde", { exact: false }), {
    target: { value: "2026-10-22" },
  });
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Hasta", { exact: false }), {
    target: { value: "2026-10-20" },
  });
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("igual o posterior");
  fireEvent.change(screen.getByLabelText("Hasta", { exact: false }), {
    target: { value: "2026-10-23" },
  });
  expect(change).toHaveBeenCalledTimes(1);
  expect(Object.fromEntries(change.mock.calls[0]![0])).toEqual({
    context: "active",
    view: "list",
    limit: "25",
    state: "overdue",
    period: "custom",
    from: "2026-10-22",
    to: "2026-10-23",
  });
  fireEvent.click(screen.getByRole("button", { name: /^Quitar Periodo:/ }));
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    context: "active",
    view: "list",
    limit: "25",
    state: "overdue",
  });
});
it("composes immediate changes, removes one chip and preserves locked context when clearing", () => {
  const change = vi.fn();
  render(
    <ScheduledScreen
      {...props}
      lockedMachineId={machine}
      lockedBranchId={person}
      filters={{ limit: 25, machineId: machine, branchId: person, state: "overdue" }}
      machineOptions={[{ value: machine, label: "Máquina del contexto" }]}
      branchOptions={[{ value: person, label: "Sucursal del contexto" }]}
      onFiltersChange={change}
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Responsable" }), {
    target: { value: "unassigned" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "completed" },
  });
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    view: "list",
    limit: "25",
    machineId: machine,
    branchId: person,
    state: "completed",
    assigneeId: "unassigned",
  });
  fireEvent.click(screen.getByRole("button", { name: "Quitar Estado: Completada" }));
  expect(change.mock.calls.at(-1)![0].get("assigneeId")).toBe("unassigned");
  expect(change.mock.calls.at(-1)![0].has("state")).toBe(false);
  expect(screen.queryByRole("button", { name: /^Quitar Máquina:/ })).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]!);
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    view: "list",
    limit: "25",
    machineId: machine,
    branchId: person,
  });
});
it("replaces the routed query without scrolling and preserves focused controls after server results", () => {
  navigation.query = "view=list&context=active";
  const view = render(<RoutedScheduledScreen {...props} />);
  const state = screen.getByRole("combobox", { name: "Estado" });
  state.focus();
  fireEvent.change(state, { target: { value: "overdue" } });
  const [href, options] = navigation.replace.mock.calls.at(-1)!;
  expect(options).toEqual({ scroll: false });
  expect(new URL(href, "http://test").searchParams.get("context")).toBe("active");
  navigation.query = new URL(href, "http://test").search;
  view.rerender(<RoutedScheduledScreen {...props} filters={{ limit: 50, due: "overdue" }} />);
  expect(screen.getByRole("combobox", { name: "Estado" })).toBe(state);
  expect(state).toHaveProperty("value", "overdue");
  expect(document.activeElement).toBe(state);
});
it("shows unavailable responsible selection without exposing its UUID", () => {
  render(<ScheduledScreen {...props} filters={{ limit: 50, assigneeId: person }} />);
  expect(screen.getByRole("option", { name: "Responsable no disponible" })).toHaveProperty(
    "value",
    person,
  );
  expect(screen.queryByText(person)).toBeNull();
});

it("shows the due filter of a machine total as a removable chip", () => {
  const onFiltersChange = vi.fn();
  render(
    <ScheduledScreen
      today="2026-12-06"
      items={[]}
      filters={{ limit: 50, due: "overdue" }}
      calendar={false}
      nextCursor={null}
      onFiltersChange={onFiltersChange}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar Estado: Vencidas (incluye críticas)" }),
  );
  expect(onFiltersChange.mock.calls[0]![0].has("due")).toBe(false);
});
it("keeps an unfinished range while applying another filter and can clear a range without chips", () => {
  const change = vi.fn();
  const view = render(<ScheduledScreen {...props} onFiltersChange={change} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Periodo" }), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Desde", { exact: false }), {
    target: { value: "2026-10-20" },
  });
  expect(screen.getByRole("button", { name: "Limpiar filtros" })).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), {
    target: { value: "overdue" },
  });
  expect(Object.fromEntries(change.mock.calls.at(-1)![0])).toEqual({
    view: "list",
    limit: "50",
    due: "overdue",
  });
  view.rerender(
    <ScheduledScreen {...props} filters={{ limit: 50, due: "overdue" }} onFiltersChange={change} />,
  );
  expect(screen.getByLabelText("Desde", { exact: false })).toHaveProperty("value", "2026-10-20");
  fireEvent.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]!);
  expect(screen.queryByLabelText("Desde", { exact: false })).toBeNull();
  expect(change.mock.calls.at(-1)![0].has("due")).toBe(false);
});

it("shows the component when known, the frequency of the activity and who is missing", () => {
  const base = {
    id: person,
    machineId: machine,
    branchId: person,
    machineCode: "ICE24-001",
    machineName: "Centro",
    branchName: "Centro",
    activityCode: "MNT",
    name: "Revisar filtro",
    dueAt: null,
    alertAt: null,
    timezone: "America/Mexico_City",
    assigneeId: null,
    rowVersion: 1,
  };
  render(
    <ScheduledScreen
      {...props}
      canReadMachines
      items={[
        { ...base, state: "overdue", componentName: "Filtro de agua" },
        { ...base, id: machine, state: "completed", componentName: null },
      ]}
    />,
  );
  expect(screen.getAllByText(/^Componente:/)).toHaveLength(1);
  expect(screen.getAllByRole("link", { name: /^Ver frecuencia/ })[0]!.getAttribute("href")).toBe(
    `/machines/${machine}?apartado=frequencies&actividad=frecuencia-${person}&desde=${encodeURIComponent("/maintenance?limit=50&view=list")}`,
  );
  const tags = screen.getByRole("table").querySelectorAll('[data-tone="warning"]');
  expect([...tags].filter((tag) => tag.textContent === "Sin asignar")).toHaveLength(1);
});

it.each([0, 2])("reserves the solid alert for %i overdue activities", (overdue) => {
  const { container } = render(
    <ScheduledScreen {...props} totals={{ overdue, upcoming: 3, inProgress: 4, unassigned: 5 }} />,
  );
  const urgent = container.querySelectorAll(".summary-urgent");
  expect(urgent).toHaveLength(overdue ? 1 : 0);
  const link = screen.getByRole("link", { name: /^Vencidas/ });
  expect(link.querySelector("strong")?.textContent).toBe(String(overdue));
  expect(link.getAttribute("href")).toContain("due=overdue");
  if (overdue) expect(link.contains(urgent[0]!)).toBe(true);
});
