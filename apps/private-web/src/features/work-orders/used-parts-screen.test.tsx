// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { UsedPartsPage } from "@ice24/contracts";
import { UsedPartsScreen } from "./used-parts-screen";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoWorkOrders, demoWorkOrdersResponse } from "../../server/demo/work-orders";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { ExecutionScreen } from "./execution-screen";
import { ExecutionParts } from "./execution-parts";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("page=3"),
  useRouter: () => ({ replace }),
}));
afterEach(cleanup);
const request = new DemoRequest(defaultDemoState(), Date.now());
const query = { page: 1 };
async function parts(params = ""): Promise<UsedPartsPage> {
  return demoWorkOrdersResponse(request, "work-orders/parts", new URLSearchParams(params)).json();
}
it("shows actual consumptions with scoped filters and order links", async () => {
  const page = await parts();
  render(<UsedPartsScreen page={page} query={query} forbidden={false} />);
  expect(screen.getByRole("link", { name: "OT-000006" }).getAttribute("href")).toContain(
    "work-orders/",
  );
  const row = page.items[0]!;
  const search = screen.getByRole("searchbox", { name: "Buscar" });
  expect(screen.queryByRole("button", { name: "Filtrar" })).toBeNull();
  fireEvent.change(search, { target: { value: "uv_40w" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(replace).toHaveBeenLastCalledWith("/maintenance/parts?q=uv_40w", { scroll: false });
  fireEvent.change(screen.getByLabelText("Máquina"), { target: { value: row.machineId } });
  fireEvent.change(screen.getByLabelText("Sucursal"), { target: { value: row.branchId } });
  fireEvent.change(screen.getByLabelText("Fecha de ejecución"), { target: { value: row.date } });
  fireEvent.click(screen.getByLabelText("Sólo instaladas"));
  const filters = Object.fromEntries(
    new URL(replace.mock.lastCall![0], "http://localhost").searchParams,
  );
  expect(filters).toEqual({
    q: "uv_40w",
    machineId: row.machineId,
    branchId: row.branchId,
    date: row.date,
    installed: "true",
  });
  expect(
    (await parts(new URLSearchParams(filters as Record<string, string>).toString())).items,
  ).toEqual([row]);
});
it("searches literal text and removes the applied query from a shared link", async () => {
  const page = await parts("q=Ot-000005");
  expect(page.items).toHaveLength(2);
  expect((await parts("q=SELLADO")).items).toHaveLength(1);
  expect((await parts("q=%25")).items).toHaveLength(0);
  render(<UsedPartsScreen page={page} query={{ page: 1, q: "Ot-000005" }} forbidden={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Quitar Buscar: Ot-000005" }));
  expect(replace).toHaveBeenLastCalledWith("/maintenance/parts", { scroll: false });
});
it("distinguishes empty results and refused access without leaking the list", async () => {
  const view = render(
    <UsedPartsScreen page={await parts("date=2000-01-01")} query={query} forbidden={false} />,
  );
  expect(screen.getByText("Sin piezas utilizadas")).toBeTruthy();
  view.rerender(<UsedPartsScreen page={await parts()} query={query} forbidden />);
  expect(screen.getByText(/Necesitas permiso/)).toBeTruthy();
  expect(screen.queryByRole("form")).toBeNull();
  expect(screen.queryByText("OT-000006")).toBeNull();
});
async function execution(
  index: number,
  mode: "execute" | "review" | "close",
  options: { locked?: boolean; start?: boolean; other?: boolean; readonly?: boolean } = {},
) {
  const order = demoWorkOrders(request)[index]!;
  const detail = await demoWorkOrdersResponse(
    request,
    `work-orders/${order.id}/execution`,
    new URLSearchParams(),
  ).json();
  render(
    <AccessProvider
      userId={options.other ? "other" : order.assigneeId}
      initialMode={options.readonly ? "READ_ONLY" : "ACTIVE"}
      initialNotice={readOnlyNotice(null, false)}
      billingOwner={false}
    >
      <ExecutionScreen
        mode={mode}
        order={order}
        detail={{ ...detail, canStart: !!options.start, canExecute: !options.locked }}
        contextId="context"
        csrfToken="test"
      />
    </AccessProvider>,
  );
}
it("requires an explicit installation after linking the catalog, never copying planned parts", async () => {
  await execution(3, "execute");
  expect(screen.queryByRole("checkbox", { name: "Se instaló en el equipo" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Agregar refacción" }));
  const box = screen.getByRole("checkbox", { name: "Se instaló en el equipo" }) as HTMLInputElement;
  expect(box.disabled).toBe(true);
  const select = screen.getByRole("combobox", {
    name: "Componente del catálogo",
  }) as HTMLSelectElement;
  expect(document.activeElement).toBe(select);
  expect(screen.getByRole("group", { name: "Ya está en esta máquina" }).textContent).toContain(
    "COMPRESOR",
  );
  expect(screen.getByRole("group", { name: "Otros compatibles" }).textContent).toContain(
    "FILTRO_AGUA",
  );
  expect(screen.queryByRole("option", { name: /CONDENSADOR/ })).toBeNull();
  expect(select.options[select.options.length - 1]!.text).toBe(
    "Otra pieza (no está en el catálogo)",
  );
  fireEvent.change(select, { target: { value: select.options[0]!.value } });
  const code = screen.getByLabelText("Código") as HTMLInputElement;
  const name = screen.getByLabelText("Nombre") as HTMLInputElement;
  expect(code.readOnly && name.readOnly).toBe(true);
  expect(select.options[0]!.text).toContain(code.value);
  expect(select.options[0]!.text).toContain(name.value);
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  expect(box.checked).toBe(true);
  expect(screen.getByText("Instalación pendiente de revisión")).toBeTruthy();
  fireEvent.change(select, { target: { value: select.options[1]!.value } });
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  fireEvent.change(select, { target: { value: "" } });
  expect(box.checked).toBe(false);
  expect(code.value).toBe("");
  expect(name.value).toBe("");
  expect(name.readOnly || code.readOnly).toBe(false);
  const add = screen.getByRole("button", { name: "Agregar refacción" });
  fireEvent.click(add);
  fireEvent.click(screen.getByRole("button", { name: "Quitar refacción 1" }));
  expect(document.activeElement).toBe(add);
});
it.each([
  [
    0,
    { start: true },
    "Esta orden aún no se ha iniciado. Vuelve a la orden y pulsa Iniciar orden.",
  ],
  [0, {}, "Esta orden aún no se ha iniciado."],
  [3, { other: true }, "Esta orden está asignada a otra persona."],
  [3, {}, "No tienes permiso"],
  [4, {}, "Esta orden ya está cerrada."],
  [8, {}, "Esta orden está anulada."],
  [3, { readonly: true }, "La cuenta está en modo lectura."],
] as const)(
  "reports the actual execution restriction for order %i, %j",
  async (index, opts, message) => {
    await execution(index, "execute", { locked: true, ...opts });
    const banners = document.querySelectorAll('[data-tone="readonly"][role="status"]');
    expect(banners).toHaveLength(1);
    expect(banners[0]?.textContent).toContain(message);
    if (!("start" in opts)) expect(banners[0]?.textContent).not.toContain("pulsa Iniciar");
    expect(
      document.querySelector(".execution-action-bar .execution-help")?.textContent,
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Agregar refacción" }).matches(":disabled")).toBe(
      true,
    );
  },
);
it("keeps legacy unlinked parts untouched when opening a closed order", async () => {
  await execution(4, "review");
  const legacy = screen.getByRole("region", { name: "Refacción 2" });
  expect(legacy.querySelector("select")?.selectedOptions[0]?.text).toBe(
    "Otra pieza (no está en el catálogo)",
  );
  expect(screen.getByDisplayValue("Cinta de sellado")).toBeTruthy();
  expect(screen.queryByText(/Cambios sin guardar/)).toBeNull();
});
it("keeps unavailable links visible and does not change a downloaded legacy part on render", () => {
  const onChange = vi.fn();
  const line = { code: "OLD", name: "Anterior", quantity: 2, lot: "A", unit: "pza" };
  render(
    <ExecutionParts
      parts={[line, { ...line, componentCatalogId: "retired", installed: true }]}
      catalog={undefined}
      onChange={onChange}
      note={undefined}
      disabled={false}
      offline
    />,
  );
  expect(screen.getByText(/Esta descarga no incluye/)).toBeTruthy();
  expect(screen.getByRole("option", { name: "Anterior · No disponible" })).toHaveProperty(
    "selected",
    true,
  );
  expect(onChange).not.toHaveBeenCalled();
});
it("only shows the installation notice before approval of this execution", async () => {
  await execution(5, "review");
  expect(screen.getByText("Instalación pendiente de revisión")).toBeTruthy();
  cleanup();
  await execution(4, "review");
  expect(screen.queryByText("Instalación pendiente de revisión")).toBeNull();
});
