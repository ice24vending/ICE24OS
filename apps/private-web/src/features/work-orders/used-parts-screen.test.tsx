// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { UsedPartsPage } from "@ice24/contracts";
import { UsedPartsScreen } from "./used-parts-screen";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoWorkOrders, demoWorkOrdersResponse } from "../../server/demo/work-orders";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { ExecutionScreen } from "./execution-screen";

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
  const form = screen.getByRole("form") as HTMLFormElement;
  fireEvent.change(screen.getByLabelText("Máquina"), { target: { value: row.machineId } });
  fireEvent.change(screen.getByLabelText("Sucursal"), { target: { value: row.branchId } });
  fireEvent.change(screen.getByLabelText("Fecha de ejecución"), { target: { value: row.date } });
  fireEvent.click(screen.getByLabelText("Sólo instaladas"));
  const filters = Object.fromEntries(new FormData(form));
  expect(filters).toEqual({
    machineId: row.machineId,
    branchId: row.branchId,
    date: row.date,
    installed: "true",
  });
  expect(
    (await parts(new URLSearchParams(filters as Record<string, string>).toString())).items,
  ).toEqual([row]);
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
async function execution(index: number, mode: "execute" | "review") {
  const order = demoWorkOrders(request)[index]!;
  const detail = await demoWorkOrdersResponse(
    request,
    `work-orders/${order.id}/execution`,
    new URLSearchParams(),
  ).json();
  render(
    <AccessProvider
      initialMode="ACTIVE"
      initialNotice={readOnlyNotice(null, false)}
      billingOwner={false}
    >
      <ExecutionScreen
        mode={mode}
        order={order}
        detail={{ ...detail, canExecute: true }}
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
  fireEvent.change(select, { target: { value: select.options[1]!.value } });
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  expect(box.checked).toBe(true);
  expect(screen.getByText("Instalación pendiente de revisión")).toBeTruthy();
  fireEvent.change(select, { target: { value: "" } });
  expect(box.checked).toBe(false);
});
it("only shows the installation notice before approval of this execution", async () => {
  await execution(5, "review");
  expect(screen.getByText("Instalación pendiente de revisión")).toBeTruthy();
  cleanup();
  await execution(4, "review");
  expect(screen.queryByText("Instalación pendiente de revisión")).toBeNull();
});
