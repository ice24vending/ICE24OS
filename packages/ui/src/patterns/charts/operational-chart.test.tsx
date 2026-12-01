// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { expectNoAxeViolations } from "../../components/base/axe.test-utils.js";
import { OperationalChart } from "./operational-chart.js";

afterEach(cleanup);

it.each(["stacked", "bars", "columns"] as const)(
  "%s exposes every exact value in a named table and labels the visual marks",
  (variant) => {
    const { container } = render(
      <OperationalChart
        title="Máquinas"
        summary="3 necesitan atención"
        variant={variant}
        items={[
          { label: "Disponible", value: 5, tone: "success" },
          { label: "En mantenimiento", value: 2 },
          { label: "Fuera de servicio", value: 1, tone: "danger" },
        ]}
      />,
    );
    const table = screen.getByRole("table", { name: "Máquinas: datos" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).getByRole("row", { name: "En mantenimiento 2" })).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    const rows = container.querySelectorAll(".ids-operational-chart__item");
    expect(rows[1]?.textContent).toContain("En mantenimiento");
    expect(rows[1]?.querySelector("strong")?.textContent).toBe("2");
  },
);

for (const variant of ["stacked", "bars", "columns"] as const)
  it.each([0, 1, 40])(`${variant}: retains a full track with %i records`, (value) => {
    const { container } = render(
      <OperationalChart
        title="Máquinas"
        summary={`${value} disponibles`}
        variant={variant}
        items={[
          { label: "Disponible", value, tone: "success" },
          { label: "Fuera de servicio", value: 0, tone: "danger" },
        ]}
      />,
    );
    const tracks = container.querySelectorAll(".ids-operational-chart__track");
    expect(tracks).toHaveLength(variant === "stacked" ? 1 : 2);
    for (const track of tracks) {
      expect(track.getAttribute("width")).toBe(variant === "columns" ? "48" : "600");
      expect(track.getAttribute("height")).toBe(variant === "columns" ? "120" : "8");
    }
    const zero = container.querySelectorAll(
      ".ids-operational-chart__bar .ids-operational-chart__mark, .ids-operational-chart__stack .ids-operational-chart__mark",
    )[1];
    expect(zero?.getAttribute(variant === "columns" ? "height" : "width")).toBe("0");
    expect(screen.getByRole("row", { name: `Disponible ${value}` })).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

it("distinguishes an unavailable source from a confirmed zero and handles long labels", () => {
  const view = render(
    <OperationalChart title="Órdenes" summary="Consulta no disponible" items={null} />,
  );
  expect(screen.getByText("Sin datos")).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  view.rerender(
    <OperationalChart
      title="Órdenes"
      summary="Sin pendientes"
      items={[{ label: "Responsable con nombre largo", value: 0 }]}
    />,
  );
  expect(screen.queryByText("Sin datos")).toBeNull();
  expect(screen.getByText("No hay registros en este periodo.")).toBeTruthy();
  expect(screen.getByRole("cell", { name: "0" })).toBeTruthy();
  expect(view.container.querySelector(".ids-operational-chart__mark")?.getAttribute("width")).toBe(
    "0",
  );
});

it.each([1, 10])("uses the same full proportion for %i of the same total", (total) => {
  const { container } = render(
    <OperationalChart
      title="Tickets"
      summary={`${total} reportados hoy`}
      total={total}
      items={[{ label: "En atención", value: total }]}
    />,
  );
  expect(container.querySelector(".ids-operational-chart__value")?.textContent).toBe(
    `${total} de ${total}`,
  );
  expect(container.querySelector(".ids-operational-chart__mark")?.getAttribute("width")).toBe(
    "600",
  );
});

it("scales each group by the day's total, without double-counting groups or using the maximum", async () => {
  const { container } = render(
    <OperationalChart
      title="Tickets"
      summary="7 reportados hoy"
      total={7}
      items={[
        { label: "En atención", value: 3, group: "Por estado" },
        { label: "Resuelto", value: 4, group: "Por estado" },
        { label: "Alta", value: 7, group: "Por prioridad" },
        { label: "Baja", value: 0, group: "Por prioridad" },
      ]}
    />,
  );
  expect(screen.getByRole("heading", { name: "Por estado", level: 3 })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Por prioridad", level: 3 })).toBeTruthy();
  const marks = container.querySelectorAll(
    ".ids-operational-chart__bar .ids-operational-chart__mark",
  );
  expect(Number(marks[0]?.getAttribute("width"))).toBeCloseTo((3 / 7) * 600);
  expect(Number(marks[1]?.getAttribute("width"))).toBeCloseTo((4 / 7) * 600);
  expect(marks[2]?.getAttribute("width")).toBe("600");
  expect(marks[3]?.getAttribute("width")).toBe("0");
  expect(container.querySelectorAll(".ids-operational-chart__track")).toHaveLength(4);
  const table = screen.getByRole("table", { name: "Tickets: datos" });
  expect(within(table).getByRole("row", { name: "Por estado: En atención 3 7" })).toBeTruthy();
  expect(within(table).getByRole("row", { name: "Por prioridad: Alta 7 7" })).toBeTruthy();
  expect(screen.getByText("3 de 7")).toBeTruthy();
  expect(screen.getByText("7 reportados hoy")).toBeTruthy();
  await expectNoAxeViolations(container);
});

it("collapses confirmed empty tickets to one line while retaining the accessible zero data", async () => {
  const { container } = render(
    <OperationalChart
      title="Tickets"
      summary="0 reportados hoy"
      total={0}
      hidePlotWhenEmpty
      emptyMessage="Sin tickets reportados hoy"
      items={[
        { label: "En atención", value: 0, group: "Por estado" },
        { label: "Alta", value: 0, group: "Por prioridad" },
      ]}
    />,
  );
  expect(screen.getByText("Sin tickets reportados hoy")).toBeTruthy();
  expect(container.querySelector(".ids-operational-chart__plot")).toBeNull();
  expect(screen.getByRole("row", { name: "Por estado: En atención 0 0" })).toBeTruthy();
  expect(screen.getByRole("row", { name: "Por prioridad: Alta 0 0" })).toBeTruthy();
  await expectNoAxeViolations(container);
});

it("does not draw an empty assignee list", () => {
  const { container } = render(
    <OperationalChart
      title="Órdenes por responsable"
      summary="0 órdenes activas"
      items={[]}
      hidePlotWhenEmpty
      emptyMessage="Sin órdenes activas"
    />,
  );
  expect(screen.getByText("Sin órdenes activas")).toBeTruthy();
  expect(screen.getByRole("table", { name: "Órdenes por responsable: datos" })).toBeTruthy();
  expect(container.querySelector("svg")).toBeNull();
});
