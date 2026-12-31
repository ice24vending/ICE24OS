// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectNoAxeViolations } from "./axe.test-utils.js";
import { Tabs, NavigationTabs, type TabItem } from "./tabs.js";

afterEach(cleanup);

it("keeps route tabs as named links with one current destination", async () => {
  const { container } = render(
    <NavigationTabs
      label="Mantenimiento"
      items={[
        { href: "/maintenance", label: "Calendario", icon: "calendar", current: true },
        { href: "/maintenance?view=list", label: "Lista", icon: "list" },
      ]}
    />,
  );
  expect(screen.getByRole("link", { name: "Calendario" }).getAttribute("aria-current")).toBe(
    "page",
  );
  expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  expect(screen.queryByRole("tab")).toBeNull();
  await expectNoAxeViolations(container);
});

it("swaps sibling views in place with toggle buttons when there is no route", async () => {
  const onSelect = vi.fn();
  const { container } = render(
    <NavigationTabs
      label="Secciones"
      items={[
        { id: "machines", label: "Máquinas", icon: "machine", current: true, onSelect },
        { id: "requests", label: "Solicitudes", icon: "list", onSelect },
      ]}
    />,
  );
  const requests = screen.getByRole("button", { name: "Solicitudes" });
  expect(requests.getAttribute("aria-pressed")).toBe("false");
  expect(screen.getByRole("button", { name: "Máquinas" }).getAttribute("aria-pressed")).toBe(
    "true",
  );
  await userEvent.click(requests);
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("link")).toBeNull();
  await expectNoAxeViolations(container);
});

const ITEMS: readonly TabItem[] = [
  { id: "summary", label: "Resumen", content: <p>Datos generales</p> },
  { id: "maintenance", label: "Mantenimiento", content: <p>Órdenes</p> },
  { id: "documents", label: "Documentos", content: <p>Archivos</p>, disabled: true },
  { id: "history", label: "Historial", content: <p>Eventos</p> },
];

const selected = () => screen.getByRole("tab", { selected: true }).textContent;

describe("Tabs", () => {
  it("keeps accessible names with and without decorative icons", () => {
    render(
      <Tabs
        label="Ficha"
        items={[
          { id: "a", label: "Resumen", icon: "home", content: "A" },
          { id: "b", label: "Detalle", content: "B" },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: "Resumen" }).querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("tab", { name: "Detalle" }).querySelector("svg")).toBeNull();
  });
  it("has one tab stop and moves with arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Tabs label="Secciones de la máquina" items={ITEMS} onChange={onChange} />);
    expect(screen.getByRole("tablist", { name: "Secciones de la máquina" })).toBeDefined();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Resumen" }));
    await user.keyboard("{ArrowRight}");
    expect(selected()).toBe("Mantenimiento");
    await user.keyboard("{ArrowRight}");
    expect(selected()).toBe("Historial"); // the disabled tab is skipped
    await user.keyboard("{ArrowRight}");
    expect(selected()).toBe("Resumen"); // wraps
    await user.keyboard("{End}");
    expect(selected()).toBe("Historial");
    await user.keyboard("{Home}");
    expect(selected()).toBe("Resumen");
    expect(onChange).toHaveBeenLastCalledWith("summary");
    expect(screen.getByRole("tabpanel", { name: "Resumen" }).textContent).toBe("Datos generales");
  });

  it("moves into the panel with Tab", async () => {
    const user = userEvent.setup();
    render(<Tabs label="Secciones" items={ITEMS} />);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("tabpanel"));
  });

  it("only selects with Enter in manual activation", async () => {
    const user = userEvent.setup();
    render(<Tabs label="Secciones" items={ITEMS} activation="manual" />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Mantenimiento" }));
    expect(selected()).toBe("Resumen");
    await user.keyboard("{Enter}");
    expect(selected()).toBe("Mantenimiento");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Tabs label="Secciones" items={ITEMS} defaultValue="history" />);
    await expectNoAxeViolations(container);
  });
});
