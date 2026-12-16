// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
const navigation = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/machines",
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => navigation,
}));
import { MachineList } from "./list-screen";
import { DemoRequest } from "../../server/demo/api";
import { machineOverview } from "../../server/demo/machines";
import { defaultDemoState } from "../../server/demo/state";
const rows = machineOverview(
  new DemoRequest(defaultDemoState(), Date.parse("2026-11-22T18:00:00Z")),
);
const props = {
  rows,
  loading: false,
  updatedAt: "12:00",
  refresh: vi.fn(),
  navigation: <nav aria-label="Secciones" />,
};
afterEach(() => {
  cleanup();
  localStorage.clear();
  navigation.query = "";
  vi.clearAllMocks();
  vi.useRealTimers();
});
describe("machine list", () => {
  it("debounces search, submits Enter immediately, and clears pending text with the filters", () => {
    vi.useFakeTimers();
    navigation.query =
      "estado=available&vista=lista&orden=next&direccion=desc&sucursal=global&cursor=old";
    render(<MachineList {...props} />);
    const search = screen.getByRole("searchbox", { name: "Buscar máquinas" });
    search.focus();
    fireEvent.change(search, { target: { value: "Juarez" } });
    expect(navigation.replace).not.toHaveBeenCalled();
    fireEvent.keyDown(search, { key: "Enter" });
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: "Juarez nueva" } });
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(navigation.replace).toHaveBeenCalledTimes(2);
    const query = new URL(navigation.replace.mock.lastCall![0], "http://local").searchParams;
    expect(query.has("q")).toBe(false);
    expect(query.has("estado")).toBe(false);
    expect(query.has("cursor")).toBe(false);
    expect(query.get("orden")).toBe("next");
    expect(query.get("direccion")).toBe("desc");
    expect(query.get("vista")).toBe("lista");
    expect(query.get("sucursal")).toBe("global");
    expect((search as HTMLInputElement).value).toBe("");
  });
  it("does not resurrect filters from a previous visit after returning with browser Back", async () => {
    navigation.query = "vista=lista";
    const view = render(<MachineList {...props} />);
    const user = userEvent.setup();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Estado operativo" }),
      "available",
    );
    navigation.query = "vista=lista&estado=available";
    view.rerender(<MachineList {...props} />);
    navigation.query = "vista=lista";
    view.rerender(<MachineList {...props} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sucursal" }),
      rows[0]!.branch_id,
    );
    const query = new URL(navigation.replace.mock.lastCall![0], "http://local").searchParams;
    expect(query.get("sucursalFiltro")).toBe(rows[0]!.branch_id);
    expect(query.has("estado")).toBe(false);
  });
  it("removing the search chip cancels a newer draft before navigation has committed", () => {
    vi.useFakeTimers();
    navigation.query = "q=Juarez&vista=lista";
    render(<MachineList {...props} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar máquinas" }), {
      target: { value: "Juarez nueva" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Quitar Búsqueda: Juarez" }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith("/machines?vista=lista", { scroll: false });
  });
  it("shows five sortable columns, linked rows, textual states and no embedded editing", () => {
    render(<MachineList {...props} />);
    // Five data columns plus the row destination (›).
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
    for (const name of [
      "Nombre / folio",
      "Sucursal",
      "Estado operativo",
      "Próximo mantenimiento",
      "Tickets abiertos",
    ])
      expect(screen.getByRole("button", { name: new RegExp(name) })).toBeTruthy();
    const link = screen.getByRole("link", { name: `Ver máquina ${rows[0]!.name}` });
    expect(link.getAttribute("href")).toBe(`/machines/${rows[0]!.id}?desde=%2Fmachines`);
    expect(link.id).toBe(`fila-${rows[0]!.id}`);
    expect(screen.getAllByRole("link", { name: /^Ver máquina / })).toHaveLength(rows.length);
    expect(screen.getByText("Fuera de servicio", { selector: ".ids-tag" })).toBeTruthy();
    expect(screen.getByText(rows[0]!.machine_code).closest("td")?.textContent).toContain(
      rows[0]!.name,
    );
    expect(screen.queryByText("Ver / editar")).toBeNull();
    expect(document.querySelector(".machine-record")).toBeNull();
    expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true");
  });
  it("announces explicit view changes once, and restores the view silently", async () => {
    const user = userEvent.setup();
    const view = render(<MachineList {...props} />);
    expect(screen.getByRole("status", { name: "Cambio de vista" }).textContent).toBe("");
    await user.click(screen.getByRole("radio", { name: "Tarjetas" }));
    expect(screen.getAllByText("Vista de tarjetas.")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Máquinas en bloques" })).toBeTruthy();
    const card = screen.getByRole("link", { name: `Ver máquina ${rows[0]!.name}` });
    expect(card.getAttribute("href")).toBe(`/machines/${rows[0]!.id}?desde=%2Fmachines`);
    expect(card.id).toBe(`fila-${rows[0]!.id}`);
    // One link per card: the visible «Ver máquina» action, not also the title.
    expect(screen.getAllByRole("link", { name: /^Ver máquina / })).toHaveLength(rows.length);
    view.unmount();
    render(<MachineList {...props} />);
    expect((screen.getByRole("radio", { name: "Tarjetas" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(screen.getByRole("status", { name: "Cambio de vista" }).textContent).toBe("");
  });
  it("preserves filters in URL when sorting and changing view", async () => {
    navigation.query = `q=Juarez&sucursalFiltro=${rows[0]!.branch_id}&estado=available`;
    render(<MachineList {...props} />);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    await userEvent.setup().click(screen.getByRole("button", { name: /Tickets abiertos/ }));
    expect(navigation.replace).toHaveBeenLastCalledWith(
      expect.stringContaining("estado=available&orden=tickets"),
      { scroll: false },
    );
    await userEvent.setup().click(screen.getByRole("radio", { name: "Tarjetas" }));
    const next = new URL(navigation.replace.mock.lastCall![0], "http://local").searchParams;
    expect(next.get("estado")).toBe("available");
    expect(next.get("vista")).toBe("bloques");
    expect(next.get("orden")).toBe("tickets");
  });
  it("composes filter and presentation changes while the previous URL is still pending", async () => {
    navigation.query = "vista=lista";
    render(<MachineList {...props} />);
    const user = userEvent.setup();
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Estado operativo" }),
      "out_of_service",
    );
    await user.click(screen.getByRole("radio", { name: "Tarjetas" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Sucursal" }),
      rows[0]!.branch_id,
    );
    const next = new URL(navigation.replace.mock.lastCall![0], "http://local").searchParams;
    expect(next.get("estado")).toBe("out_of_service");
    expect(next.get("vista")).toBe("bloques");
    expect(next.get("sucursalFiltro")).toBe(rows[0]!.branch_id);
  });
  it("totals every state of the context and filters the list to what each one counts", () => {
    render(<MachineList {...props} />);
    const totals = within(screen.getByRole("region", { name: "Resumen de máquinas" }));
    const available = rows.filter((row) => row.operational_status === "available").length;
    expect(totals.getByRole("link", { name: /^Total/ }).textContent).toContain(String(rows.length));
    const link = totals.getByRole("link", { name: /^Disponible/ });
    expect(link.textContent).toContain(String(available));
    expect(link.getAttribute("href")).toBe("/machines?estado=available");
  });
  it("opens rows and cards with the list as read, without navigation markers", () => {
    navigation.query = `q=Juarez&sucursalFiltro=${rows[0]!.branch_id}&estado=available&orden=next&direccion=desc&volverA=fila-x&desde=%2Fotro`;
    render(<MachineList {...props} />);
    const href = screen.getAllByRole("link", { name: /^Ver máquina / })[0]!.getAttribute("href")!;
    const from = new URL(href, "http://local").searchParams.get("desde")!;
    expect(from).toBe(
      `/machines?q=Juarez&sucursalFiltro=${rows[0]!.branch_id}&estado=available&orden=next&direccion=desc`,
    );
  });
  it("separates loading, failed, offline and successful empty states", async () => {
    const view = render(<MachineList {...props} rows={[]} loading />);
    expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("false");
    expect(screen.queryByText("Sin máquinas")).toBeNull();
    view.rerender(
      <MachineList
        {...props}
        rows={[]}
        failure={{
          kind: "error",
          status: 503,
          message: "Error de consulta",
          correlationId: "c0ffee00-0000-4000-8000-0000000003e7",
        }}
      />,
    );
    expect(screen.getByText("c0ffee00-0000-4000-8000-0000000003e7")).toBeTruthy();
    expect(screen.queryByText("Sin máquinas")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(props.refresh).toHaveBeenCalledTimes(1);
    view.rerender(
      <MachineList
        {...props}
        rows={[]}
        failure={{ kind: "offline", status: 0, message: "Sin conexión" }}
      />,
    );
    expect(screen.queryByText("Sin máquinas")).toBeNull();
    view.rerender(<MachineList {...props} rows={[]} />);
    expect(screen.getByText("Sin máquinas")).toBeTruthy();
  });
});

it("computes inventory totals after search and branch, before applying the state", () => {
  navigation.query = "q=Juarez&sucursalFiltro=" + rows[0]!.branch_id + "&estado=maintenance";
  render(<MachineList {...props} />);
  const group = within(screen.getByRole("region", { name: "Resumen de máquinas" }));
  expect(group.getByRole("link", { name: /^Total/ }).querySelector("strong")?.textContent).toBe(
    "1",
  );
  const available = group.getByRole("link", { name: /^Disponible/ });
  expect(available.querySelector("strong")?.textContent).toBe("1");
  expect(available.getAttribute("href")).toBe(
    "/machines?q=Juarez&sucursalFiltro=" + rows[0]!.branch_id + "&estado=available",
  );
  expect(
    group.getByRole("link", { name: /^En mantenimiento/ }).querySelector("strong")?.textContent,
  ).toBe("0");
  expect(screen.queryByRole("link", { name: /^Ver máquina / })).toBeNull();
});
it("does not substitute zero for tickets hidden by permission", () => {
  render(<MachineList {...props} rows={[{ ...rows[0]!, openTickets: null }]} />);
  expect(screen.getByText("Sin datos").closest("td")).toBeTruthy();
});
