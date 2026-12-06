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
