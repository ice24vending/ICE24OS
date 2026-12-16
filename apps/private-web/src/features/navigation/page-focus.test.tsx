// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { focusPageWhenReady, PAGE_FOCUS_TIMEOUT_MS, RETURN_FOCUS_DEADLINE_MS } from "./page-focus";

let stop: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/machines/123");
});

afterEach(() => {
  stop();
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("page navigation focus", () => {
  it("ignores a retained main under a hidden ancestor and restores focus inside the visible route", async () => {
    window.history.replaceState(null, "", "/maintenance/work-orders?volverA=fila-order");
    const { container } = render(
      <>
        <div style={{ display: "none" }}>
          <main id="main-content">
            <h1>Ruta retenida</h1>
            <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
              Orden anterior
            </a>
          </main>
        </div>
        <main id="main-content">
          <h1>Órdenes</h1>
          <a id="fila-order" data-row-link href="/maintenance/work-orders/order">
            Orden visible
          </a>
        </main>
      </>,
    );
    const retainedMain = container.querySelector("main")!;
    const retainedFocus = vi.spyOn(retainedMain, "focus");
    stop = focusPageWhenReady(container);
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Orden visible" }));
    expect(retainedFocus).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["hidden", "style"] as const)(
    "waits for a streamed page ancestor to become visible through %s changes",
    async (visibility) => {
      const { container } = render(
        <div
          hidden={visibility === "hidden"}
          style={visibility === "style" ? { display: "none" } : undefined}
        >
          <main id="main-content" data-page-ready="true">
            <h1>Órdenes</h1>
          </main>
        </div>,
      );
      const wrapper = container.firstElementChild as HTMLElement;
      const main = container.querySelector("main")!;
      const mainFocus = vi.spyOn(main, "focus");
      stop = focusPageWhenReady(container);
      expect(mainFocus).not.toHaveBeenCalled();
      if (visibility === "hidden") wrapper.hidden = false;
      else wrapper.style.display = "block";
      await Promise.resolve();
      expect(document.activeElement).toBe(main);
      await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
      expect(mainFocus).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("does not move focus into a hidden retained route when the readiness deadline expires", async () => {
    const { container } = render(
      <>
        <button>Origen visible</button>
        <div hidden>
          <main id="main-content">
            <h1>Ruta retenida</h1>
          </main>
        </div>
      </>,
    );
    const origin = screen.getByRole("button", { name: "Origen visible" });
    const hiddenFocus = vi.spyOn(container.querySelector("main")!, "focus");
    origin.focus();
    stop = focusPageWhenReady(container);
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(document.activeElement).toBe(origin);
    expect(hiddenFocus).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("focuses a ready page without requiring a readiness attribute or a specific route", async () => {
    const { container } = render(
      <main id="main-content">
        <h1>Máquina</h1>
      </main>,
    );
    const main = screen.getByRole("main");
    const mainFocus = vi.spyOn(main, "focus");
    stop = focusPageWhenReady(container);
    expect(document.activeElement).toBe(main);
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(mainFocus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for the generic readiness signal and restores the originating link only once", async () => {
    window.history.replaceState(null, "", "/machines?q=Centro&volverA=fila-m1");
    const { container } = render(
      <main id="main-content" data-page-ready="false">
        <h1>Máquinas</h1>
        <a id="fila-m1" data-row-link href="/machines/m1">
          Centro
        </a>
      </main>,
    );
    const main = screen.getByRole("main");
    const link = screen.getByRole("link");
    const mainFocus = vi.spyOn(main, "focus");
    const linkFocus = vi.spyOn(link, "focus");
    stop = focusPageWhenReady(container);
    expect(document.activeElement).not.toBe(link);
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(link);
    expect(window.location.search).toBe("?q=Centro");
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(mainFocus).not.toHaveBeenCalled();
    expect(linkFocus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for aria-busy to clear even if the page has already hydrated", async () => {
    const { container } = render(
      <main id="main-content" aria-busy="true" data-page-ready="true">
        <h1>Máquina</h1>
      </main>,
    );
    const main = screen.getByRole("main");
    stop = focusPageWhenReady(container);
    expect(document.activeElement).not.toBe(main);
    main.removeAttribute("aria-busy");
    await Promise.resolve();
    expect(document.activeElement).toBe(main);
  });

  it("waits for streamed main and heading content before the deadline", async () => {
    const { container } = render(<div />);
    stop = focusPageWhenReady(container);
    const main = document.createElement("main");
    main.id = "main-content";
    const mainFocus = vi.spyOn(main, "focus");
    container.append(main);
    await Promise.resolve();
    expect(document.activeElement).not.toBe(main);
    main.append(document.createElement("h1"));
    await Promise.resolve();
    expect(document.activeElement).toBe(main);
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(mainFocus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("focuses main after one second if h1 never appears, without a later focus jump", async () => {
    window.history.replaceState(null, "", "/machines?volverA=fila-m1");
    const { container } = render(
      <>
        <button>Origen</button>
        <main id="main-content">
          <a id="fila-m1" data-row-link href="/machines/m1">
            Centro
          </a>
        </main>
      </>,
    );
    const origin = screen.getByRole("button");
    const main = screen.getByRole("main");
    const mainFocus = vi.spyOn(main, "focus");
    origin.focus();
    stop = focusPageWhenReady(container);
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS - 1);
    expect(document.activeElement).toBe(origin);
    await vi.advanceTimersByTimeAsync(1);
    expect(document.activeElement).toBe(main);
    expect(main.getAttribute("tabindex")).toBe("-1");
    expect(window.location.search).toBe("");
    origin.focus();
    main.append(document.createElement("h1"));
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS);
    expect(document.activeElement).toBe(origin);
    expect(mainFocus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("bounds a readiness signal that never finishes and does not refocus after it arrives late", async () => {
    const { container } = render(
      <>
        <button>Otra acción</button>
        <main id="main-content" data-page-ready="false">
          <h1>Máquina</h1>
        </main>
      </>,
    );
    const main = screen.getByRole("main");
    stop = focusPageWhenReady(container);
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS);
    expect(document.activeElement).toBe(main);
    screen.getByRole("button").focus();
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole("button"));
  });

  function slowReturn() {
    window.history.replaceState(null, "", "/machines?q=Centro&volverA=fila-m1");
    const { container } = render(
      <>
        <button>Otra acción</button>
        <main id="main-content" data-page-ready="false">
          <h1>Máquinas</h1>
          <a data-row-link id="fila-m1" href="/machines/m1">
            Centro
          </a>
        </main>
      </>,
    );
    stop = focusPageWhenReady(container);
    return screen.getByRole("main");
  }

  it.each(["wheel", "keydown", "touchstart", "pointerdown"])(
    "keeps initial page focus after early %s cancels the row",
    async (event) => {
      const main = slowReturn();
      await vi.advanceTimersByTimeAsync(100);
      main.dispatchEvent(new Event(event, { bubbles: true }));
      expect(document.activeElement).toBe(document.body);
      expect(window.location.search).toBe("?q=Centro");
      main.dataset.pageReady = "true";
      await Promise.resolve();
      expect(document.activeElement).toBe(main);
    },
  );

  it("respects a control selected before the initial deadline", async () => {
    const main = slowReturn();
    const other = screen.getByRole("button");
    other.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    other.focus();
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS);
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(other);
    expect(window.location.search).toBe("?q=Centro");
  });

  it("keeps the initial deadline after early input while the page is busy", async () => {
    const main = slowReturn();
    window.dispatchEvent(new Event("wheel"));
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS);
    expect(document.activeElement).toBe(main);
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(main);
  });

  it("focuses the page when replaceState drops the marker before readiness", async () => {
    const main = slowReturn();
    window.history.replaceState(null, "", "/machines?vista=lista&q=Centro");
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(main);
    expect(window.location.search).toBe("?vista=lista&q=Centro");
  });

  it("accepts normalized filters when replaceState preserves the return marker", async () => {
    const main = slowReturn();
    window.history.replaceState(null, "", "/machines?vista=lista&q=Centro&volverA=fila-m1");
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
    expect(document.activeElement).toBe(main);
    main.dataset.pageReady = "true";
    await Promise.resolve();
    expect(document.activeElement).toBe(screen.getByRole("link"));
    expect(window.location.search).toBe("?vista=lista&q=Centro");
  });

  it("gives main focus after one second but waits for the returning row", async () => {
    const main = slowReturn();
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
    expect(document.activeElement).toBe(main);
    expect(window.location.search).toContain("volverA=fila-m1");
    main.dataset.pageReady = "true";
    await vi.advanceTimersByTimeAsync(0);
    expect(document.activeElement).toBe(screen.getByRole("link"));
    expect(window.location.search).toBe("?q=Centro");
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["keydown", "pointerdown", "wheel", "touchstart"])(
    "abandons a late return after %s even when focus remains in main",
    async (event) => {
      const main = slowReturn();
      await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
      main.dispatchEvent(new Event(event, { bubbles: true }));
      main.dataset.pageReady = "true";
      await vi.advanceTimersByTimeAsync(0);
      expect(document.activeElement).toBe(main);
      expect(window.location.search).toBe("?q=Centro");
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("keeps focus on a control the user has reached during loading", async () => {
    const main = slowReturn();
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
    const other = screen.getByRole("button");
    other.focus();
    main.dataset.pageReady = "true";
    await vi.advanceTimersByTimeAsync(0);
    expect(document.activeElement).toBe(other);
    expect(window.location.search).toBe("?q=Centro");
  });

  it("uses the heading if the requested row disappears during a slow load", async () => {
    const main = slowReturn();
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
    screen.getByRole("link").remove();
    main.dataset.pageReady = "true";
    await vi.advanceTimersByTimeAsync(0);
    expect(document.activeElement).toBe(screen.getByRole("heading"));
    expect(window.location.search).toBe("?q=Centro");
  });

  it("releases a pending return at the final deadline without a jump after it", async () => {
    const main = slowReturn();
    await vi.advanceTimersByTimeAsync(RETURN_FOCUS_DEADLINE_MS);
    expect(window.location.search).toBe("?q=Centro");
    expect(vi.getTimerCount()).toBe(0);
    main.dataset.pageReady = "true";
    await vi.advanceTimersByTimeAsync(0);
    expect(document.activeElement).toBe(main);
  });

  it("disconnects pending row restoration and input listeners on navigation", async () => {
    const main = slowReturn();
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS + 300);
    stop();
    window.history.replaceState(null, "", "/branches?volverA=fila-b1");
    window.dispatchEvent(new Event("keydown"));
    main.dataset.pageReady = "true";
    await vi.advanceTimersByTimeAsync(0);
    expect(window.location.search).toBe("?volverA=fila-b1");
    expect(document.activeElement).toBe(main);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels the timer and observer when navigation moves elsewhere or the shell unmounts", async () => {
    const { container } = render(<main id="main-content" />);
    const main = screen.getByRole("main");
    const mainFocus = vi.spyOn(main, "focus");
    stop = focusPageWhenReady(container);
    stop();
    main.append(document.createElement("h1"));
    await vi.advanceTimersByTimeAsync(PAGE_FOCUS_TIMEOUT_MS * 2);
    expect(mainFocus).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
