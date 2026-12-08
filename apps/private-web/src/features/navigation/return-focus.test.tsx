// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  listOrigin,
  rememberListPosition,
  resolveReturnFocus,
  rowLinkId,
  ReturnLink,
  withReturnFocus,
} from "./return-focus";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("return focus", () => {
  it.each([
    ["el ticket", "Volver al ticket"],
    ["la orden", "Volver a la orden"],
    ["tickets", "Volver a tickets"],
    ["órdenes", "Volver a órdenes"],
  ])("labels a return to %s without changing its focus destination", (listName, label) => {
    render(
      <ReturnLink
        href="/maintenance/tickets?state=open"
        linkId="fila-ticket"
        listName={listName}
      />,
    );
    expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(
      "/maintenance/tickets?state=open&volverA=fila-ticket",
    );
  });
  it("focuses the link in the visible main when a retained hidden route has the same ID", () => {
    render(
      <>
        <main hidden>
          <h1>Ruta anterior</h1>
          <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
            Orden anterior
          </a>
        </main>
        <main>
          <h1>Órdenes</h1>
          <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
            Orden visible
          </a>
        </main>
      </>,
    );
    window.history.replaceState(null, "", "/maintenance/work-orders?volverA=fila-order");
    const visibleMain = screen.getByRole("main");
    const visibleLink = screen.getByRole("link", { name: "Orden visible" });
    expect(resolveReturnFocus(visibleMain)).toBe(true);
    expect(document.activeElement).toBe(visibleLink);
    expect(window.location.search).toBe("");
  });

  it("remembers the canonical origin that materializes implicit filters in the detail link", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    const origin = "/maintenance/work-orders?view=pending&limit=100&vista=lista&mostrar=20";
    render(
      <main>
        <h1>Órdenes</h1>
        <a
          id="fila-order"
          data-row-link
          href={`/maintenance/work-orders/order?desde=${encodeURIComponent(origin)}`}
        >
          Ver orden
        </a>
      </main>,
    );
    const link = screen.getByRole("link", { name: "Ver orden" }) as HTMLAnchorElement;
    const top = vi.spyOn(link, "getBoundingClientRect");
    window.history.replaceState(null, "", "/maintenance/work-orders");
    top.mockReturnValue({ top: 240 } as DOMRect);
    rememberListPosition(link);
    window.history.replaceState(null, "", `${origin}&volverA=fila-order`);
    top.mockReturnValue({ top: 540 } as DOMRect);
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
    expect(document.activeElement).toBe(link);
    expect(scrollBy).toHaveBeenCalledWith({ top: 300, behavior: "instant" });
    expect(`${window.location.pathname}${window.location.search}`).toBe(origin);
    expect(sessionStorage.length).toBe(0);
    window.dispatchEvent(new Event("pointerdown"));
  });

  it("restores horizontal and vertical scroll containers along with reading position and focus", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <h1>Órdenes</h1>
        <section aria-label="Carril" data-return-scroll="order-board-lane">
          <section aria-label="Columna" data-return-scroll="order-column-2">
            <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
              Ver orden
            </a>
          </section>
        </section>
      </main>,
    );
    const lane = screen.getByRole("region", { name: "Carril" });
    const column = screen.getByRole("region", { name: "Columna" });
    const link = screen.getByRole("link", { name: "Ver orden" }) as HTMLAnchorElement;
    const top = vi.spyOn(link, "getBoundingClientRect");
    const focus = vi.spyOn(link, "focus");
    window.history.replaceState(null, "", "/maintenance/work-orders?vista=bloques");
    lane.scrollLeft = 620;
    lane.scrollTop = 310;
    column.scrollLeft = 12;
    column.scrollTop = 180;
    top.mockReturnValue({ top: 210 } as DOMRect);
    rememberListPosition(link);
    lane.scrollLeft = 0;
    lane.scrollTop = 0;
    column.scrollLeft = 0;
    column.scrollTop = 0;
    window.history.replaceState(
      null,
      "",
      "/maintenance/work-orders?vista=bloques&volverA=fila-order",
    );
    top.mockReturnValue({ top: 610 } as DOMRect);
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
    expect([lane.scrollLeft, lane.scrollTop]).toEqual([620, 310]);
    expect([column.scrollLeft, column.scrollTop]).toEqual([12, 180]);
    expect(scrollBy).toHaveBeenCalledWith({ top: 400, behavior: "instant" });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(link);
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(false);
    expect(sessionStorage.length).toBe(0);
    window.dispatchEvent(new Event("pointerdown"));
  });

  it.each(["{invalid json", "null", '[{"linkId":3,"path":false,"y":"240"}]'])(
    "keeps safe focus restoration when saved position is malformed: %s",
    (saved) => {
      const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
      render(
        <main>
          <h1>Órdenes</h1>
          <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
            Ver orden
          </a>
        </main>,
      );
      const link = screen.getByRole("link", { name: "Ver orden" }) as HTMLAnchorElement;
      window.history.replaceState(null, "", "/maintenance/work-orders");
      sessionStorage.setItem("ice24.return-position", saved);
      expect(() => rememberListPosition(link)).not.toThrow();
      // Corruption may occur after capture too; restoration must not trust it.
      sessionStorage.setItem("ice24.return-position", saved);
      window.history.replaceState(null, "", "/maintenance/work-orders?volverA=fila-order");
      expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
      expect(document.activeElement).toBe(link);
      expect(scrollBy).not.toHaveBeenCalled();
      expect(window.location.search).toBe("");
    },
  );

  it("restores the originating table scroll without moving unrelated table or named scrollers", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
    vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <h1>Órdenes</h1>
        <section aria-label="Otra tabla" className="ids-table__scroll">
          <a id="fila-other" data-row-link href="/maintenance/work-orders/other">
            Otra orden
          </a>
        </section>
        <section aria-label="Tabla de origen" className="ids-table__scroll">
          <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
            Ver orden
          </a>
        </section>
        <section aria-label="Otro carril" data-return-scroll="unrelated-lane" />
      </main>,
    );
    const table = screen.getByRole("region", { name: "Tabla de origen" });
    const otherTable = screen.getByRole("region", { name: "Otra tabla" });
    const otherLane = screen.getByRole("region", { name: "Otro carril" });
    const link = screen.getByRole("link", { name: "Ver orden" }) as HTMLAnchorElement;
    const focus = vi.spyOn(link, "focus");
    vi.spyOn(link, "getBoundingClientRect").mockReturnValue({ top: 250 } as DOMRect);
    window.history.replaceState(null, "", "/maintenance/work-orders?vista=lista");
    table.scrollLeft = 460;
    table.scrollTop = 35;
    rememberListPosition(link);
    table.scrollLeft = 0;
    table.scrollTop = 0;
    otherTable.scrollLeft = 90;
    otherTable.scrollTop = 10;
    otherLane.scrollLeft = 120;
    otherLane.scrollTop = 45;
    window.history.replaceState(
      null,
      "",
      "/maintenance/work-orders?vista=lista&volverA=fila-order",
    );
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
    expect([table.scrollLeft, table.scrollTop]).toEqual([460, 35]);
    expect([otherTable.scrollLeft, otherTable.scrollTop]).toEqual([90, 10]);
    expect([otherLane.scrollLeft, otherLane.scrollTop]).toEqual([120, 45]);
    expect(document.activeElement).toBe(link);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    window.dispatchEvent(new Event("pointerdown"));
  });

  it("keeps the list position when a detail opens another detail before returning", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <a id="fila-ticket" data-row-link href="/maintenance/tickets/ticket">
          Ticket
        </a>
        <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
          Orden
        </a>
      </main>,
    );
    const ticket = screen.getByRole("link", { name: "Ticket" }) as HTMLAnchorElement;
    const order = screen.getByRole("link", { name: "Orden" }) as HTMLAnchorElement;
    vi.spyOn(ticket, "getBoundingClientRect").mockReturnValue({ top: 300 } as DOMRect);
    vi.spyOn(order, "getBoundingClientRect").mockReturnValue({ top: 220 } as DOMRect);
    window.history.replaceState(null, "", "/maintenance/tickets?priority=critical");
    rememberListPosition(ticket);
    window.history.replaceState(null, "", "/maintenance/tickets/ticket");
    rememberListPosition(order);
    window.history.replaceState(null, "", "/maintenance/tickets/ticket?volverA=fila-order");
    resolveReturnFocus(screen.getByRole("main"));
    expect(document.activeElement).toBe(order);
    expect(sessionStorage.length).toBe(1);
    window.history.replaceState(
      null,
      "",
      "/maintenance/tickets?priority=critical&volverA=fila-ticket",
    );
    resolveReturnFocus(screen.getByRole("main"));
    expect(document.activeElement).toBe(ticket);
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
    expect(sessionStorage.length).toBe(0);
  });
  it("carries the list as origin without navigation markers that would pile up", () => {
    expect(
      listOrigin("/machines", "q=centro&volverA=fila-m1&desde=%2Fmachines&vista=bloques"),
    ).toBe("/machines?q=centro&vista=bloques");
    expect(listOrigin("/machines", "")).toBe("/machines");
  });

  it("restores the saved reading position of the same list before focusing the row", () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <h1>Máquinas</h1>
        <a id="fila-m1" data-row-link href="/machines/m1">
          Centro
        </a>
      </main>,
    );
    const link = screen.getByRole("link", { name: "Centro" });
    const top = vi.spyOn(link, "getBoundingClientRect");
    link.scrollIntoView = vi.fn();
    const focus = vi.spyOn(link, "focus");
    window.history.replaceState(null, "", "/machines?q=c");
    // The row sat 300 px from the top; on return the list renders it at 900 px.
    top.mockReturnValue({ top: 300 } as DOMRect);
    rememberListPosition(link as HTMLAnchorElement);
    window.history.replaceState(null, "", "/machines?q=c&volverA=fila-m1");
    top.mockReturnValue({ top: 900 } as DOMRect);
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
    expect(scrollBy).toHaveBeenCalledWith({ top: 600, behavior: "instant" });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    while (frames.length) frames.shift()!(0);
    expect(scrollBy).toHaveBeenCalledTimes(2);
    expect(sessionStorage.length).toBe(0);
  });

  it("keeps the row anchored while the list reflows, until the person takes over", () => {
    let reflow: () => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          reflow = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 0);
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <a id="fila-m1" data-row-link href="/machines/m1">
          Centro
        </a>
      </main>,
    );
    const link = screen.getByRole("link", { name: "Centro" });
    const top = vi.spyOn(link, "getBoundingClientRect");
    window.history.replaceState(null, "", "/machines?q=c");
    top.mockReturnValue({ top: 300 } as DOMRect);
    rememberListPosition(link as HTMLAnchorElement);
    window.history.replaceState(null, "", "/machines?q=c&volverA=fila-m1");
    top.mockReturnValue({ top: 300 } as DOMRect);
    resolveReturnFocus(screen.getByRole("main"));
    // A late reflow pushes the row 154 px down: it is put back.
    top.mockReturnValue({ top: 454 } as DOMRect);
    reflow();
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 154, behavior: "instant" });
    window.dispatchEvent(new Event("wheel"));
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("ignores a position saved for another list state or another row", () => {
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <main>
        <h1>Máquinas</h1>
        <a id="fila-m1" data-row-link href="/machines/m1">
          Centro
        </a>
      </main>,
    );
    window.history.replaceState(null, "", "/machines?q=otro");
    rememberListPosition(screen.getByRole("link", { name: "Centro" }) as HTMLAnchorElement);
    window.history.replaceState(null, "", "/machines?q=c&volverA=fila-m1");
    resolveReturnFocus(screen.getByRole("main"));
    expect(scrollBy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Centro" }));
  });

  it("keeps filters, pagination and view in a real return link", () => {
    render(
      <ReturnLink
        href="/plantillas/lista?ejemplo=base&q=Norte&pagina=2&vista=bloques"
        linkId={rowLinkId("m1")}
        listName="máquinas"
      />,
    );
    const link = screen.getByRole("link", { name: "Volver a máquinas" });
    const url = new URL(link.getAttribute("href")!, "https://ice24.invalid");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      ejemplo: "base",
      q: "Norte",
      pagina: "2",
      vista: "bloques",
      volverA: "fila-m1",
    });
    expect(withReturnFocus("//evil.test", "fila-m1")).toBe("/plantillas/lista?ejemplo=base");
  });

  it("focuses only the originating row link and consumes the intent once", () => {
    render(
      <main>
        <h1>Máquinas</h1>
        <a id="fila-m1" data-row-link href="/detalle/m1">
          Centro
        </a>
      </main>,
    );
    window.history.replaceState(
      { preserved: true },
      "",
      "/plantillas/lista?q=Centro&volverA=fila-m1",
    );
    const main = screen.getByRole("main");
    expect(resolveReturnFocus(main)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Centro" }));
    expect(window.location.search).toBe("?q=Centro");
    expect(window.history.state).toEqual({ preserved: true });
    expect(resolveReturnFocus(main)).toBe(false);
  });

  it("falls back to the list heading when the row disappeared or is outside main", () => {
    render(
      <>
        <a id="fila-m1" data-row-link href="/otra">
          Fuera
        </a>
        <main>
          <h1>Máquinas</h1>
        </main>
      </>,
    );
    window.history.replaceState(null, "", "/plantillas/lista?volverA=fila-m1");
    expect(resolveReturnFocus(screen.getByRole("main"))).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Máquinas" }));
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
  });

  it("does not override ordinary navigation or focus arbitrary controls", () => {
    render(
      <main>
        <h1>Máquinas</h1>
        <button id="fila-m1">Acción</button>
      </main>,
    );
    const main = screen.getByRole("main");
    expect(resolveReturnFocus(main)).toBe(false);
    window.history.replaceState(null, "", "/plantillas/lista?volverA=fila-m1");
    expect(resolveReturnFocus(main)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Máquinas" }));
  });
});
