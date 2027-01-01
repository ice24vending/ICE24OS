// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectNoAxeViolations } from "./axe.test-utils.js";
import { Tabs, NavigationTabs, type TabItem } from "./tabs.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("current option visibility", () => {
  function renderBar(last = false) {
    let resize!: () => void;
    const observe = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = observe;
        disconnect() {}
      },
    );
    render(
      <NavigationTabs
        label="Secciones"
        items={[
          { href: "/calendar", label: "Calendario", icon: "calendar" },
          { href: "/list", label: "Lista", icon: "list", current: !last },
          { href: "/history", label: "Historial", icon: "list", current: last },
        ]}
      />,
    );
    const bar = screen.getByRole("navigation");
    const current = screen.getByRole("link", { current: "page" });
    expect(observe).toHaveBeenCalledWith(screen.getByRole("link", { name: "Calendario" }));
    bar.scrollTop = 7;
    const layout = (start: number, width = 300, total = 500) => {
      Object.defineProperties(bar, {
        clientWidth: { configurable: true, value: width },
        scrollWidth: { configurable: true, value: total },
      });
      bar.getBoundingClientRect = () => new DOMRect(16, 0, width, 44);
      current.getBoundingClientRect = () => new DOMRect(16 + start - bar.scrollLeft, 0, 100, 44);
      resize();
    };
    return { bar, layout };
  }

  it("returns to the start when a late font narrows the preceding option", () => {
    const { bar, layout } = renderBar();
    layout(220);
    expect(bar.scrollLeft).toBe(120);
    layout(190);
    expect(bar.scrollLeft).toBe(0);
    expect(bar.scrollTop).toBe(7);
  });

  it("reveals an active option at the end and starts at zero once everything fits", () => {
    const { bar, layout } = renderBar(true);
    layout(400);
    expect(bar.scrollLeft).toBe(200);
    layout(400, 500);
    expect(bar.scrollLeft).toBe(0);
  });

  it("preserves a manual scroll through later layout changes", () => {
    const { bar, layout } = renderBar();
    layout(220);
    bar.dispatchEvent(new Event("scroll"));
    bar.scrollLeft = 65;
    bar.dispatchEvent(new Event("scroll"));
    layout(190);
    expect(bar.scrollLeft).toBe(65);
  });

  it("allows a fractional browser clamp when the reported widths round at zoom", () => {
    const { bar, layout } = renderBar();
    layout(220);
    Object.defineProperty(bar, "scrollWidth", { configurable: true, value: 360 });
    bar.scrollLeft = 59.25;
    bar.dispatchEvent(new Event("scroll"));
    layout(190, 300, 360);
    expect(bar.scrollLeft).toBe(0);
  });
});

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
