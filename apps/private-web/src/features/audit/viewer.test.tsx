// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { auditPageSchema, type AuditPage } from "@ice24/contracts";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { AuditViewer } from "./viewer";
import type { AuditFilters, AuditPagination } from "./filters";

const id = "11111111-1111-4111-8111-111111111111";
let initial: AuditPage;
beforeAll(async () => {
  initial = auditPageSchema.parse(
    await (
      await demoApiResponse(
        "audit-events?limit=10",
        {},
        defaultDemoState(),
        Date.parse("2026-10-20T16:00:00Z"),
      )
    ).json(),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});
const view = (filters: AuditFilters = {}, pagination?: AuditPagination) =>
  render(
    <AuditViewer
      contextId="workspace-a"
      initial={initial}
      initialFailure={null}
      initialFilters={filters}
      initialErrors={{}}
      canGlobal
      {...(pagination ? { initialPagination: pagination } : {})}
      returnTo="/audit?result=DENIED"
    />,
  );
const answer = (actorName: string): AuditPage => ({
  ...initial,
  items: [{ ...initial.items[0]!, actorName }],
});

it.each(["account", "global"] as const)(
  "keeps the %s scope and reading zone outside the folded filter fields",
  (scope) => {
    view(scope === "global" ? { scope: "global" } : {});
    const zone = document.getElementById("audit-zone")!;
    expect(zone.textContent).toContain(
      scope === "global"
        ? "Fechas y filtros en UTC (ámbito global ICE24)."
        : "Fechas y filtros en la zona de la cuenta:",
    );
    expect(zone.closest(".ids-list-layout__filter-fields")).toBeNull();
    expect(screen.getByRole("button", { name: /^Filtros/ }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    for (const label of ["Desde", "Hasta"])
      expect(screen.getByLabelText(label).getAttribute("aria-describedby")).toContain("audit-zone");
  },
);

it("applies a select immediately, resets pagination and keeps the focused control and scope", async () => {
  let resolve!: (response: Response) => void;
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  view({ scope: "global", from: "2026-10-01" }, { page: 1, cursors: [null, "old_cursor"] });
  const select = screen.getByRole("combobox", { name: "Estado" });
  select.focus();
  fireEvent.change(select, { target: { value: "FAILED" } });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, options] = fetcher.mock.calls[0]! as unknown as [string, RequestInit];
  expect(url).toContain("result=FAILED");
  expect(url).toContain("scope=global");
  expect(url).toContain("fromDate=2026-10-01");
  expect(url).not.toContain("cursor");
  expect(options.headers).toEqual({ "x-ice24-workspace-context": "workspace-a" });
  expect(document.activeElement).toBe(select);
  expect((select as HTMLSelectElement).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Aplicar filtros" })).toBeNull();
  await act(async () => resolve(Response.json(answer("Consulta reciente"))));
  expect(screen.getByText("1 evento · Página 1")).toBeTruthy();
  expect(document.activeElement).toBe(select);
  expect(new URLSearchParams(window.location.search).get("result")).toBe("FAILED");
  expect(new URLSearchParams(window.location.search).has("page")).toBe(false);
  expect(new URLSearchParams(window.location.search).get("origen")).toBe("/audit?result=DENIED");
});

it("does not request an inverted date range and recovers without another apply action", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(answer("Rango válido")));
  vi.stubGlobal("fetch", fetcher);
  view({ from: "2026-10-01", to: "2026-10-05" });
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-10-06" } });
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.getByText("La fecha final debe ser igual o posterior a la inicial.")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-10-08" } });
  await waitFor(() => expect(screen.getAllByText("Rango válido").length).toBeGreaterThan(0));
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]![0]).toContain("toDate=2026-10-08");
});

it("does not treat a partially entered native date as removing the applied date", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  view({ from: "2026-10-01" });
  const field = screen.getByLabelText("Desde") as HTMLInputElement;
  Object.defineProperty(field, "validity", { configurable: true, value: { badInput: true } });
  fireEvent.change(field, { target: { value: "" } });
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.getByText("Completa una fecha válida.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Quitar Desde: 2026-10-01" })).toBeTruthy();
  expect(screen.getByText(/Se muestran los resultados de la última consulta válida/)).toBeTruthy();
});

it("does not mark an invalid draft active and lets the person clear it before applying", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn().mockImplementation(async () => Response.json(initial));
  vi.stubGlobal("fetch", fetcher);
  view();
  fireEvent.change(screen.getByLabelText("Correlación"), { target: { value: "incompleto" } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Quitar Correlación: seleccionado" })).toBeNull();
  expect(screen.getByText(/Corrige los filtros indicados/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]![0]).toBe("/api/audit?limit=10");
  expect((screen.getByLabelText("Correlación") as HTMLInputElement).value).toBe("");
});

it("debounces text for 300ms, applies Enter once and keeps UUIDs out of chip labels", async () => {
  vi.useFakeTimers();
  const fetcher = vi
    .fn()
    .mockImplementation(async () => Response.json(answer("Correlación actual")));
  vi.stubGlobal("fetch", fetcher);
  view({ correlationId: id });
  const field = screen.getByLabelText("Correlación");
  fireEvent.change(field, { target: { value: "22222222-2222-4222-8222-222222222222" } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(299);
  });
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  fireEvent.change(field, { target: { value: id } });
  fireEvent.keyDown(field, { key: "Enter" });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  const chip = screen.getByRole("button", { name: "Quitar Correlación: seleccionado" });
  expect(chip.textContent).not.toContain(id);
});

it("keeps advanced fields open and focused after correcting an invalid identifier", async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn().mockImplementation(async () => Response.json(initial));
  vi.stubGlobal("fetch", fetcher);
  view({ correlationId: id });
  const field = screen.getByLabelText("Correlación");
  field.focus();
  fireEvent.change(field, { target: { value: "incompleto" } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.change(field, { target: { value: id } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(field.closest("details")?.open).toBe(true);
  expect(document.activeElement).toBe(field);
});

it("ignores late responses and aborts an old request even when the new draft is invalid", async () => {
  const pending: Array<{ resolve: (value: Response) => void; signal: AbortSignal }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((resolve) => {
          pending.push({ resolve, signal: init.signal as AbortSignal });
        }),
    ),
  );
  view();
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "SUCCESS" } });
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "FAILED" } });
  expect(pending[0]!.signal.aborted).toBe(true);
  await act(async () => pending[1]!.resolve(Response.json(answer("Más reciente"))));
  await act(async () => pending[0]!.resolve(Response.json(answer("Obsoleto"))));
  expect(screen.queryByText("Obsoleto")).toBeNull();
  expect(screen.getAllByText("Más reciente").length).toBeGreaterThan(0);
  expect(new URLSearchParams(window.location.search).get("result")).toBe("FAILED");
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "DENIED" } });
  fireEvent.change(screen.getByLabelText("Correlación"), { target: { value: "incompleto" } });
  expect(pending[2]!.signal.aborted).toBe(true);
  await act(async () => pending[2]!.resolve(Response.json(answer("Tampoco vigente"))));
  expect(screen.queryByText("Tampoco vigente")).toBeNull();
});

it("removes one filter and clears the others without changing global scope", async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json(initial));
  vi.stubGlobal("fetch", fetcher);
  view({ scope: "global", result: "FAILED", correlationId: id });
  fireEvent.click(screen.getByRole("button", { name: "Quitar Correlación: seleccionado" }));
  await waitFor(() =>
    expect(new URLSearchParams(window.location.search).get("result")).toBe("FAILED"),
  );
  expect(fetcher.mock.calls[0]![0]).not.toContain("correlationId");
  const filters = screen.getByRole("form", { name: "Filtros de auditoría" });
  expect((within(filters).getByLabelText("Correlación") as HTMLInputElement).value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(fetcher.mock.calls[1]![0]).toBe("/api/audit?scope=global&limit=10");
  expect((screen.getByLabelText("Ámbito") as HTMLSelectElement).value).toBe("global");
  expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe("");
});

it("searches Spanish action and entity labels, excludes actor data and resets the audit cursor", async () => {
  const query = async (term: string) =>
    auditPageSchema.parse(
      await (
        await demoApiResponse(
          "audit-events?search=" + encodeURIComponent(term),
          {},
          defaultDemoState(),
          Date.parse("2026-10-20T16:00:00Z"),
        )
      ).json(),
    );
  const matched = await query("archivo subido");
  expect(matched.items.length).toBeGreaterThan(0);
  expect(matched.items.every((item) => item.operation === "FILE_UPLOAD_CONFIRMED")).toBe(true);
  expect((await query("máquina")).items.length).toBeGreaterThan(0);
  expect((await query("Laura")).items).toEqual([]);
  expect((await query("%")).items).toEqual([]);
  const fetcher = vi.fn().mockResolvedValue(Response.json(matched));
  vi.stubGlobal("fetch", fetcher);
  view({ result: "SUCCESS" }, { page: 1, cursors: [null, "old"] });
  const search = screen.getByLabelText("Buscar acción o entidad");
  fireEvent.change(search, { target: { value: "archivo subido" } });
  fireEvent.keyDown(search, { key: "Enter" });
  await waitFor(() => expect(window.location.search).toContain("search=archivo+subido"));
  expect(fetcher.mock.calls[0]![0]).not.toContain("cursor=");
  expect(fetcher.mock.calls[0]![0]).toContain("result=SUCCESS");
});
