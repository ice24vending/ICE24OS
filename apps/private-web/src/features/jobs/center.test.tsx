// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  jobPageSchema,
  queueOverviewSchema,
  type JobPage,
  type QueueOverview,
} from "@ice24/contracts";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { JobCenter } from "./center";

const accountId = "11111111-1111-4111-8111-111111111111";
let initial: JobPage;
let overview: QueueOverview;
beforeAll(async () => {
  const state = { ...defaultDemoState(), persona: "platform" as const };
  initial = jobPageSchema.parse(
    await (await demoApiResponse("admin/jobs?limit=25", {}, state)).json(),
  );
  overview = queueOverviewSchema.parse(
    await (await demoApiResponse("admin/job-queues", {}, state)).json(),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});
const view = (query = "limit=25") =>
  render(
    <JobCenter
      contextId="workspace-a"
      csrfToken="csrf"
      initialPage={initial}
      initialOverview={overview}
      initialFailure={null}
      initialQuery={query}
      canAudit
      canIntegrationLogs
    />,
  );
const answer = (errorCode: string): JobPage => ({
  items: [{ ...initial.items[0]!, errorCode }],
  page: { nextCursor: null, hasMore: false },
});

it("filters immediately without blurring, resets cursor and preserves advanced filters and context", async () => {
  let resolve!: (response: Response) => void;
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((done) => {
        resolve = done;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const from = "2026-10-01T00:00:00.000Z";
  view(new URLSearchParams({ limit: "25", cursor: "old_cursor", accountId, from }).toString());
  const select = screen.getByRole("combobox", { name: "Estado" });
  select.focus();
  fireEvent.change(select, { target: { value: "DEAD_LETTER" } });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, options] = fetcher.mock.calls[0]! as unknown as [string, RequestInit];
  const query = new URL(url, window.location.origin).searchParams;
  expect(query.get("status")).toBe("DEAD_LETTER");
  expect(query.has("cursor")).toBe(false);
  expect(query.get("accountId")).toBe(accountId);
  expect(query.get("from")).toBe(from);
  expect(options.headers).toEqual({ "x-ice24-workspace-context": "workspace-a" });
  expect(document.activeElement).toBe(select);
  expect((select as HTMLSelectElement).disabled).toBe(false);
  expect(screen.queryByRole("button", { name: "Aplicar filtros" })).toBeNull();
  expect(
    screen.getByRole("button", { name: "Quitar Cuenta seleccionada" }).textContent,
  ).not.toContain(accountId);
  await act(async () => resolve(Response.json(answer("LATEST"))));
  expect(document.activeElement).toBe(select);
  expect(new URLSearchParams(window.location.search).get("status")).toBe("DEAD_LETTER");
  const links = screen.getAllByRole("link", { name: /Actualización|Revisión|Envío|Tarea|Proceso/ });
  expect(links[0]!.getAttribute("href")).toContain("desde=");
  expect(decodeURIComponent(links[0]!.getAttribute("href")!)).toContain("status=DEAD_LETTER");
});

it("keeps the latest response even when an aborted request completes afterwards", async () => {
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
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "PENDING" } });
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "DEAD_LETTER" } });
  expect(pending[0]!.signal.aborted).toBe(true);
  await act(async () => pending[1]!.resolve(Response.json(answer("LATEST"))));
  await act(async () => pending[0]!.resolve(Response.json(answer("STALE"))));
  expect(screen.queryByText("STALE")).toBeNull();
  expect(screen.getAllByText("LATEST").length).toBeGreaterThan(0);
  expect(new URLSearchParams(window.location.search).get("status")).toBe("DEAD_LETTER");
});

it("removes filters individually and clears advanced filters without carrying a cursor", async () => {
  const fetcher = vi.fn().mockImplementation(async () => Response.json(initial));
  vi.stubGlobal("fetch", fetcher);
  view(
    new URLSearchParams({
      limit: "25",
      status: "DEAD_LETTER",
      type: "FILE_SCAN",
      accountId,
      cursor: "old_cursor",
    }).toString(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Quitar Tipo: Revisión de archivo" }));
  await waitFor(() => expect(new URLSearchParams(window.location.search).has("type")).toBe(false));
  expect(fetcher.mock.calls[0]![0]).toContain("status=DEAD_LETTER");
  expect(fetcher.mock.calls[0]![0]).toContain(`accountId=${accountId}`);
  expect(fetcher.mock.calls[0]![0]).not.toContain("cursor");
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(fetcher.mock.calls[1]![0]).toBe("/api/jobs?limit=25");
  expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe("");
  expect((screen.getByLabelText("Tipo de trabajo") as HTMLSelectElement).value).toBe("");
});

it("refuses an invalid incoming range rather than issuing an invalid request", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  view(
    new URLSearchParams({
      limit: "25",
      from: "2026-10-06T00:00:00.000Z",
      to: "2026-10-01T00:00:00.000Z",
    }).toString(),
  );
  fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "DEAD_LETTER" } });
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.getByText("Revisa los filtros del centro de trabajos.")).toBeTruthy();
});
