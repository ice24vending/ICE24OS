// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), query: "", canWrite: true }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/maintenance/tickets",
  useRouter: () => mock,
  useSearchParams: () => new URLSearchParams(mock.query),
}));
vi.mock("../account-shell/access-provider", () => ({
  useAccountAccess: () => ({ canWrite: mock.canWrite, online: true }),
}));
import { TicketsListScreen } from "./list-screen";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { ticketPageSchema } from "@ice24/contracts";
import { DEMO_ACCOUNTS } from "../../server/demo/fixtures";
import { ticketQuery } from "./model";
const props = {
  contextId: "context",
  csrfToken: "csrf",
  permissions: ["maintenance.tickets-read", "maintenance.tickets-create"],
};
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      demoApiResponse(
        url.replace("/api/", ""),
        {},
        defaultDemoState(),
        Date.parse("2026-11-23T18:00:00Z"),
      ),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
  mock.query = "";
  mock.canWrite = true;
});
const loaded = () =>
  waitFor(() => expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true"));
describe("tickets list", () => {
  it("combines a folio search with priority and drops the old cursor", async () => {
    mock.query = "priority=critical&cursor=10000000-0000-4000-8000-000000000001";
    render(<TicketsListScreen {...props} />);
    await loaded();
    const search = screen.getByRole("searchbox", { name: "Buscar por folio" });
    fireEvent.change(search, { target: { value: "tkt-000001" } });
    fireEvent.keyDown(search, { key: "Enter" });
    const next = new URL(mock.replace.mock.lastCall![0], "https://ice24.invalid");
    expect(Object.fromEntries(next.searchParams)).toEqual({
      priority: "critical",
      folio: "tkt-000001",
    });
  });
  it.each(["owner", "admin"] as const)(
    "matches the four scoped links with their complete lists for %s",
    async (persona) => {
      const state = { ...defaultDemoState(), persona };
      const read = (url: string) =>
        demoApiResponse(url.replace("/api/", ""), {}, state, Date.parse("2026-11-23T18:00:00Z"));
      vi.stubGlobal("fetch", vi.fn(read));
      const branch = persona === "admin" ? state.branch : DEMO_ACCOUNTS.polar.branches[0]!.id;
      mock.query = `branchId=${branch}&limit=1&priority=critical`;
      render(<TicketsListScreen {...props} />);
      await loaded();
      const links = screen
        .getByRole("region", { name: "Resumen de tickets" })
        .querySelectorAll("a");
      expect(links).toHaveLength(4);
      for (const link of links) {
        const params = ticketQuery(new URL(link.href).searchParams);
        expect(params.has("priority")).toBe(false);
        expect(params.get("branchId")).toBe(branch);
        params.set("limit", "100");
        const list = ticketPageSchema.parse(await (await read(`tickets?${params}`)).json());
        expect(list.nextCursor).toBeNull();
        expect(list.items.every((item) => item.branchId === branch)).toBe(true);
        await waitFor(() =>
          expect(link.querySelector("strong")?.textContent).toBe(String(list.items.length)),
        );
        expect(Boolean(link.querySelector(".summary-urgent"))).toBe(
          params.get("metric") === "highPriority" && list.items.length > 0,
        );
      }
    },
  );
  it.each([0, 3])("reserves the solid alert for %i high-priority tickets", async (highPriority) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const res = await demoApiResponse(url.replace("/api/", ""), {}, defaultDemoState());
        const data = await res.json();
        return Response.json({ ...data, summary: { ...data.summary, highPriority } });
      }),
    );
    const { container } = render(<TicketsListScreen {...props} />);
    await loaded();
    const link = screen.getByRole("link", { name: /^Alta prioridad/ });
    expect(link.querySelector("strong")?.textContent).toBe(String(highPriority));
    expect(link.getAttribute("href")).toContain("metric=highPriority");
    expect(container.querySelectorAll(".summary-urgent")).toHaveLength(highPriority ? 1 : 0);
    expect(Boolean(link.querySelector(".summary-urgent"))).toBe(highPriority > 0);
  });
  it("never substitutes zero for a missing total or failed metric", async () => {
    mock.query = `branchId=${DEMO_ACCOUNTS.polar.branches[0]!.id}`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("metric=open")) return new Response(null, { status: 500 });
        const res = await demoApiResponse(url.replace("/api/", ""), {}, defaultDemoState());
        return url.includes("metric=unassigned")
          ? Response.json({ ...(await res.json()), total: undefined })
          : res;
      }),
    );
    render(<TicketsListScreen {...props} />);
    await loaded();
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Resumen de tickets" }).textContent?.match(/—/g),
      ).toHaveLength(2),
    );
  });
  it("renders nine columns and server KPI that do not shrink with pagination", async () => {
    mock.query = "limit=1";
    render(<TicketsListScreen {...props} />);
    expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("false");
    await loaded();
    // Nine data columns plus the row destination (›, UXD-20).
    expect(screen.getAllByRole("columnheader")).toHaveLength(10);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /^Abiertos/ }).textContent).not.toContain("Abiertos1");
    const next = new URL(
      screen.getByRole("link", { name: "Más tickets" }).getAttribute("href")!,
      "https://ice24.invalid",
    );
    expect(next.searchParams.get("sort")).toBe("recent");
    expect(next.searchParams.get("limit")).toBe("1");
    expect(next.searchParams.get("cursor")).toContain("|");
    const detail = new URL(
      screen.getByRole("link", { name: "Ver ticket TKT-000003" }).getAttribute("href")!,
      "https://ice24.invalid",
    );
    expect(detail.searchParams.get("desde")).toBe(
      "/maintenance/tickets?limit=1&sort=recent&vista=lista",
    );
  });
  it("still opens a bookmarked legacy UUID page without opting it into a different order", async () => {
    mock.query = "limit=1&cursor=70000000-0000-4000-8000-000000000384";
    render(<TicketsListScreen {...props} />);
    await loaded();
    expect(screen.getByRole("link", { name: "Ver ticket TKT-000002" })).toBeTruthy();
    expect(String(vi.mocked(fetch).mock.calls[0]![0])).not.toContain("sort=");
  });
  it("preserves the incoming machine filter and marks a selected KPI accessibly", async () => {
    mock.query = "machineId=c0000000-0000-4000-8000-000000000001&metric=open";
    render(<TicketsListScreen {...props} />);
    await loaded();
    expect(
      (screen.getByRole("combobox", { name: "Máquina" }) as HTMLSelectElement).value,
    ).toContain("0001");
    expect(screen.getByRole("link", { name: /^Abiertos/ }).getAttribute("aria-current")).toBe(
      "true",
    );
    expect(screen.getByText("Quitar filtro", { exact: true })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(mock.replace).toHaveBeenCalledWith("/maintenance/tickets", { scroll: false });
  });
  it("announces only explicit view switches once and hides forbidden creation", async () => {
    render(<TicketsListScreen {...props} permissions={["maintenance.tickets-read"]} />);
    await loaded();
    expect(screen.queryByRole("link", { name: "Reportar una falla" })).toBeNull();
    expect(screen.getByRole("status", { name: "Cambio de vista" }).textContent).toBe("");
    await userEvent.setup().click(screen.getByRole("radio", { name: "Tarjetas" }));
    expect(screen.getAllByText("Vista de tarjetas.")).toHaveLength(1);
  });
  it("keeps an incoming machine active even when it has no tickets in the available scope", async () => {
    const machineId = "c0000000-0000-4000-8000-000000000099";
    mock.query = `machineId=${machineId}`;
    render(<TicketsListScreen {...props} />);
    await loaded();
    expect((screen.getByRole("combobox", { name: "Máquina" }) as HTMLSelectElement).value).toBe(
      machineId,
    );
    expect(screen.getByRole("group", { name: "Filtros activos" }).textContent).toContain(
      "Máquina: seleccionada",
    );
    expect(screen.getByText("No hay tickets que coincidan con estos filtros.")).toBeTruthy();
  });
  it("keeps a distinct offline state without requesting data", async () => {
    render(<TicketsListScreen {...props} demoOffline />);
    expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true");
    expect(screen.getByText("Necesitas conexión para consultar los tickets.")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("holds an inverted date range locally and preserves presentation when it is corrected", async () => {
    mock.query = "from=2026-11-20&to=2026-11-24&vista=bloques&limit=1&sort=recent";
    render(<TicketsListScreen {...props} />);
    await loaded();
    const from = screen.getByLabelText("Reportado desde");
    const to = screen.getByLabelText("Reportado hasta");
    fireEvent.change(to, { target: { value: "2026-11-01" } });
    expect(mock.replace).not.toHaveBeenCalled();
    expect(screen.getByText("La fecha inicial debe ser anterior o igual a la final.")).toBeTruthy();
    fireEvent.change(from, { target: { value: "2026-10-25" } });
    const query = new URL(mock.replace.mock.lastCall![0], "https://ice24.invalid").searchParams;
    expect(query.get("from")).toBe("2026-10-25");
    expect(query.get("to")).toBe("2026-11-01");
    expect(query.get("vista")).toBe("bloques");
    expect(query.get("limit")).toBe("1");
    expect(query.get("sort")).toBe("recent");
  });
  it("composes immediate filters and resets pagination without erasing navigation context", async () => {
    mock.query = "vista=bloques&limit=1&cursor=70000000-0000-4000-8000-000000000384&desde=%2Fhome";
    render(<TicketsListScreen {...props} />);
    await loaded();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Estado" }), "in_progress");
    await user.selectOptions(screen.getByRole("combobox", { name: "Prioridad" }), "high");
    const query = new URL(mock.replace.mock.lastCall![0], "https://ice24.invalid").searchParams;
    expect(query.get("state")).toBe("in_progress");
    expect(query.get("priority")).toBe("high");
    expect(query.get("vista")).toBe("bloques");
    expect(query.get("desde")).toBe("/home");
    expect(query.has("cursor")).toBe(false);
  });
  it("keeps a pending branch and presentation when selecting a KPI", async () => {
    mock.query = "vista=lista";
    render(<TicketsListScreen {...props} />);
    await loaded();
    const user = userEvent.setup();
    const branch = screen.getByRole("combobox", { name: "Sucursal" }) as HTMLSelectElement;
    const branchId = branch.options[1]!.value;
    await user.selectOptions(branch, branchId);
    await user.click(screen.getByRole("radio", { name: "Tarjetas" }));
    await user.click(screen.getByRole("link", { name: /^Abiertos/ }));
    const query = new URL(mock.replace.mock.lastCall![0], "http://local").searchParams;
    expect(query.get("branchId")).toBe(branchId);
    expect(query.get("vista")).toBe("bloques");
    expect(query.get("metric")).toBe("open");
  });
});
