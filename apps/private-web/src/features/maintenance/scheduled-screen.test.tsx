// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { ScheduledScreen, type ScheduledScreenProps } from "./scheduled-screen";
import { MaintenanceMachineFilter } from "./machine-filter";
afterEach(cleanup);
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
  expect(screen.getAllByRole("link", { name: "Limpiar filtros" })).toHaveLength(2);
  expect(screen.getByRole("option", { name: "Ana Torres" })).toHaveProperty("value", person);
  const destination = new URL(
    screen.getByRole("link", { name: "Calendario" }).getAttribute("href")!,
    "http://test",
  );
  expect(destination.searchParams.get("assigneeId")).toBe(person);
  expect(destination.searchParams.get("period")).toBe("next7days");
});
it("validates a custom range before submitting and removes date fields for relative periods", () => {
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
it("shows unavailable responsible selection without exposing its UUID", () => {
  render(<ScheduledScreen {...props} filters={{ limit: 50, assigneeId: person }} />);
  expect(screen.getByRole("option", { name: "Responsable no disponible" })).toHaveProperty(
    "value",
    person,
  );
  expect(screen.queryByText(person)).toBeNull();
});
