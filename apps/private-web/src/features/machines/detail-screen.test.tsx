// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
const search = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search.query),
}));
import { demoApiResponse, DemoRequest, equipmentWorkspace } from "../../server/demo/api";
import { defaultDemoState, type DemoState } from "../../server/demo/state";
import { DEMO_ACCOUNTS } from "../../server/demo/fixtures";
import { ROLE_PERMISSIONS } from "../../server/demo/personas";
import { MachineDetailScreen } from "./detail-screen";
import { FailureError } from "../../components/system-state/failure";
import { MachineSensitiveActions } from "./machine-administration";
import { MachineGeneralData } from "./machine-editor";
import { machineDetailFixture } from "../../server/demo/machine-detail";
import { machineAccessSchema, machinePermissions, recordDate } from "./detail-model";

afterEach(() => {
  cleanup();
  search.query = "";
  vi.unstubAllGlobals();
});
const id = DEMO_ACCOUNTS.polar.machines[0]!.id;
const now = Date.parse("2026-11-23T18:00:00Z");
function mockApi(state = defaultDemoState()) {
  const calls: { path: string; version: string | null; method: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const address = new URL(url, "http://local");
      let path =
        address.pathname === "/api/audit"
          ? `audit-events?${address.searchParams}`
          : address.searchParams.get("path")!;
      const data = init?.body instanceof FormData ? init.body : null;
      if (data) path = String(data.get("path"));
      calls.push({
        path,
        version: data?.get("version") as string | null,
        method: data ? String(data.get("method")) : "GET",
      });
      return demoApiResponse(
        path,
        data
          ? {
              method: String(data.get("method")),
              body: String(data.get("body")),
              headers: {
                "if-match": String(data.get("version") ?? ""),
                "idempotency-key": String(data.get("key")),
              },
            }
          : {},
        state,
        now,
      );
    }),
  );
  return calls;
}
function open(state: DemoState, role: keyof typeof ROLE_PERMISSIONS) {
  const calls = mockApi(state);
  render(
    <main id="main-content" data-page-ready="false">
      <MachineDetailScreen
        id={id}
        contextId="demo"
        csrfToken="demo"
        permissions={ROLE_PERMISSIONS[role]}
      />
    </main>,
  );
  return calls;
}
describe("UXD-04 single machine detail", () => {
  it("renders condition values/dates and reuses components, frequencies and history", async () => {
    const calls = open(defaultDemoState(), "OW");
    await screen.findByRole("heading", { name: DEMO_ACCOUNTS.polar.machines[0]!.name, level: 1 });
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Condición técnica:")).toBeTruthy();
    expect(screen.queryByText("Sin datos")).toBeNull();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Resumen",
      "Componentes",
      "Frecuencias y alertas",
      "Calendario",
      "Historial",
    ]);
    await userEvent.click(screen.getByRole("tab", { name: "Componentes" }));
    await screen.findByRole("table", { name: "Componentes de la máquina" });
    expect(screen.getByText("Crear componente propio", { selector: "summary" })).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: "Frecuencias y alertas" }));
    await screen.findByRole("table", { name: "Frecuencias de la máquina" });
    await userEvent.click(screen.getByRole("tab", { name: "Historial" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Auditoría" }));
    await screen.findByRole("table", { name: "Registros de la máquina" });
    expect(calls.some((call) => call.path.startsWith("audit-events?machineId=" + id))).toBe(true);
    expect(screen.queryByText(/Cambio de correo/)).toBeNull();
  });
  it("returns to the list it came from, never to a foreign or external origin", async () => {
    const list =
      "/machines?q=centro&sucursalFiltro=b1&estado=available&orden=next&direccion=desc&vista=bloques";
    search.query = new URLSearchParams({ desde: list }).toString();
    open(defaultDemoState(), "OW");
    const back = await screen.findByRole("link", { name: "Volver a Máquinas" });
    const url = new URL(back.getAttribute("href")!, "http://local");
    expect(
      url.pathname +
        "?" +
        new URLSearchParams([...url.searchParams].filter(([k]) => k !== "volverA")),
    ).toBe(list);
    expect(url.searchParams.get("volverA")).toBe(`fila-${id}`);
    expect(screen.getByRole("link", { name: "Máquinas" }).getAttribute("href")).toBe(list);
    cleanup();
    for (const from of ["https://evil.test/machines", "/branches?q=x"]) {
      search.query = new URLSearchParams({ desde: from }).toString();
      open(defaultDemoState(), "OW");
      const link = await screen.findByRole("link", { name: "Volver a Máquinas" });
      expect(link.getAttribute("href")).toBe(`/machines?volverA=fila-${id}`);
      cleanup();
    }
  });
  it.each([
    ["/summary", "Volver a Resumen"],
    [
      "/branches/a0000000-0000-4000-8000-000000000001?desde=%2Fbranches%3Fq%3Dcentro",
      "Volver a la sucursal",
    ],
  ])("returns to %s when it was opened from there", async (from, name) => {
    search.query = new URLSearchParams({ desde: from }).toString();
    open(defaultDemoState(), "OW");
    const url = new URL(
      (await screen.findByRole("link", { name })).getAttribute("href")!,
      "http://local",
    );
    expect(url.searchParams.get("volverA")).toBe(`fila-${id}`);
    url.searchParams.delete("volverA");
    expect(url.pathname + url.search).toBe(from);
    // The trail follows the way in: the branch, when the record was opened from it.
    if (from.startsWith("/branches"))
      expect(screen.getByRole("link", { name: "Sucursales" }).getAttribute("href")).toBe(
        "/branches",
      );
    else
      expect(screen.getByRole("link", { name: "Máquinas" }).getAttribute("href")).toBe("/machines");
  });
  it("links each total to its exact list and opens the requested section", async () => {
    search.query = "apartado=frequencies";
    open(defaultDemoState(), "OW");
    const overdue = await screen.findByRole("link", { name: /^Actividades vencidas 3/ });
    expect(overdue.getAttribute("href")).toBe(`/maintenance?view=list&machineId=${id}&due=overdue`);
    expect(screen.getByRole("link", { name: /^Próximas a vencer 1/ }).getAttribute("href")).toBe(
      `/maintenance?view=list&machineId=${id}&due=upcoming`,
    );
    expect(screen.getByRole("link", { name: /^Tickets abiertos 1/ }).getAttribute("href")).toBe(
      `/maintenance/tickets?machineId=${id}&metric=open`,
    );
    expect(
      screen.getByRole("tab", { name: "Frecuencias y alertas" }).getAttribute("aria-selected"),
    ).toBe("true");
  });
  it("shows the installation as a civil day, never shifted by the zone", () => {
    expect(recordDate("2026-06-07")).toBe("7 jun 2026");
  });
  it.each([
    ["technician", "TC"],
    ["readonly", "AU"],
    ["admin", "OP"],
  ] as const)("hides unauthorized actions for %s", async (persona, role) => {
    open({ ...defaultDemoState(), persona }, role);
    await screen.findByRole("heading", { level: 1, name: DEMO_ACCOUNTS.polar.machines[0]!.name });
    expect(screen.queryByRole("button", { name: /^Editar/ })).toBeNull();
    expect(Boolean(screen.queryByRole("link", { name: "Reportar una falla" }))).toBe(role !== "AU");
    await userEvent.click(screen.getByRole("tab", { name: "Componentes" }));
    await screen.findByRole("table", { name: "Componentes de la máquina" });
    expect(
      Boolean(screen.queryByText("Agregar componente del catálogo", { selector: "summary" })),
    ).toBe(role === "OP");
    expect(screen.queryByText("Crear componente propio", { selector: "summary" })).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "Historial" }));
    expect(Boolean(screen.queryByRole("radio", { name: "Auditoría" }))).toBe(role === "AU");
  });
  function editor(props: Partial<Parameters<typeof MachineGeneralData>[0]> = {}) {
    const machine = machineDetailFixture(new DemoRequest(defaultDemoState(), now), id)!;
    const send = vi.fn().mockResolvedValue({});
    const all = {
      machine,
      branches: [
        { id: machine.branch_id, status: "active", data: { name: "Centro" } },
        { id: "b-2", status: "active", data: { name: "Norte" } },
      ],
      canManage: true,
      disabled: false,
      hasMfa: true,
      client: { get: vi.fn(), send },
      refresh: vi.fn(async () => undefined),
      ...props,
    };
    return { machine, send, all, ...render(<MachineGeneralData {...all} />) };
  }
  const openEditor = async () => {
    await userEvent.click(screen.getByRole("button", { name: "Editar máquina" }));
    return within(screen.getByRole("form", { name: "Editar máquina" }));
  };
  it("saves name, status and branch together, with one reason and confirmation", async () => {
    const { machine, send } = editor();
    const form = await openEditor();
    const save = form.getByRole("button", { name: "Guardar cambios" });
    expect(save.hasAttribute("disabled")).toBe(true);
    expect(form.queryByLabelText("Motivo del cambio")).toBeNull();
    await userEvent.clear(form.getByLabelText("Nombre"));
    await userEvent.type(form.getByLabelText("Nombre"), "Equipo actualizado");
    expect(form.queryByLabelText("Motivo del cambio")).toBeNull();
    await userEvent.selectOptions(form.getByLabelText("Estado operativo"), "off");
    await userEvent.selectOptions(form.getByLabelText("Sucursal"), "b-2");
    await userEvent.type(form.getByLabelText("Motivo del cambio"), "Cambio autorizado");
    await userEvent.click(form.getByRole("checkbox"));
    await userEvent.click(save);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      `machines/${id}`,
      {
        internalName: "Equipo actualizado",
        status: "off",
        toBranchId: "b-2",
        reason: "Cambio autorizado",
        confirmation: true,
      },
      { method: "PATCH", version: machine.row_version, key: expect.any(String) },
    );
    await screen.findByText("Cambios guardados.");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Editar máquina" }));
  });
  it("without MFA only the branch is blocked", async () => {
    const { send } = editor({ hasMfa: false });
    const form = await openEditor();
    expect(form.getByLabelText("Sucursal").hasAttribute("disabled")).toBe(true);
    expect(form.getByRole("link", { name: "Verificar segundo factor" })).toBeTruthy();
    await userEvent.type(form.getByLabelText("Marca"), " Sur");
    await userEvent.click(form.getByRole("button", { name: "Guardar cambios" }));
    expect(Object.keys(send.mock.calls[0]![1])).toEqual(["commercialBrand"]);
  });
  it("keeps the draft after a conflict and saves it over the reloaded version", async () => {
    const { machine, send, all, rerender } = editor();
    send.mockRejectedValueOnce(
      new FailureError({ kind: "conflict", message: "El registro cambió.", status: 409 }),
    );
    const form = await openEditor();
    await userEvent.clear(form.getByLabelText("Nombre"));
    await userEvent.type(form.getByLabelText("Nombre"), "Mi borrador");
    await userEvent.click(form.getByRole("button", { name: "Guardar cambios" }));
    await userEvent.click(await form.findByRole("button", { name: "Actualizar datos" }));
    expect(all.refresh).toHaveBeenCalledTimes(1);
    rerender(
      <MachineGeneralData
        {...all}
        machine={{
          ...machine,
          row_version: 9,
          data: { ...machine.data, internalName: "Otro nombre", commercialBrand: "Otra marca" },
        }}
      />,
    );
    expect((form.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Mi borrador");
    expect((form.getByLabelText("Marca") as HTMLInputElement).value).toBe("Otra marca");
    expect(form.getByText("Valor guardado: Otro nombre")).toBeTruthy();
    await userEvent.click(form.getByRole("button", { name: "Guardar cambios" }));
    expect(send.mock.calls[1]![1]).toEqual({ internalName: "Mi borrador" });
    expect(send.mock.calls[1]![2].version).toBe(9);
    expect(send.mock.calls[1]![2].key).not.toBe(send.mock.calls[0]![2].key);
  });
  it("retries a lost answer with the same key, and a failed reload is not a failed save", async () => {
    const { send } = editor({ refresh: vi.fn().mockRejectedValue(new Error("offline")) });
    send.mockRejectedValueOnce(new Error("lost"));
    const form = await openEditor();
    await userEvent.type(form.getByLabelText("Marca"), " Sur");
    const save = form.getByRole("button", { name: "Guardar cambios" });
    await userEvent.click(save);
    await form.findByText("No fue posible guardar los cambios.");
    await userEvent.click(save);
    expect(send.mock.calls[1]![2].key).toBe(send.mock.calls[0]![2].key);
    await screen.findByText(/^Cambios guardados\. No fue posible actualizar/);
  });
  const sensitive = (hasMfa: boolean) => {
    const machine = machineDetailFixture(new DemoRequest(defaultDemoState(), now), id)!;
    const send = vi.fn().mockResolvedValue({});
    render(
      <MachineSensitiveActions
        machine={machine}
        transfers={[]}
        canManage
        disabled={false}
        hasMfa={hasMfa}
        client={{ get: vi.fn(), send }}
        refresh={async () => undefined}
      />,
    );
    return { machine, send };
  };
  it("blocks the sensitive actions without MFA", () => {
    sensitive(false);
    for (const name of ["Retirar máquina", "Transferir máquina"])
      expect(screen.getByRole("button", { name }).hasAttribute("disabled")).toBe(true);
  });
  it.each([
    ["Retirar máquina", "Retiro definitivo", "Retirar máquina", `machines/${id}/retire`],
    [
      "Transferir máquina",
      "Transferencia a otra cuenta",
      "Solicitar transferencia",
      "machine-transfers",
    ],
  ])("preserves version and confirmation for «%s»", async (opener, title, confirm, path) => {
    const { machine, send } = sensitive(true);
    await userEvent.click(screen.getByRole("button", { name: opener }));
    const form = within(screen.getByRole("form", { name: title }));
    if (path === "machine-transfers") {
      await userEvent.type(form.getByLabelText("Cuenta destino"), "a-2");
      await userEvent.type(form.getByLabelText("Sucursal destino"), "b-2");
    }
    await userEvent.type(form.getByLabelText("Motivo del cambio"), "Cambio autorizado");
    await userEvent.click(form.getByRole("checkbox"));
    await userEvent.click(form.getByRole("button", { name: "Continuar" }));
    expect(send).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole("alertdialog"));
    await userEvent.click(dialog.getByRole("checkbox"));
    await userEvent.click(dialog.getByRole("button", { name: confirm }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toBe(path);
    expect(send.mock.calls[0]![1]).toMatchObject({
      reason: "Cambio autorizado",
      confirmation: true,
    });
    expect(send.mock.calls[0]![2]).toMatchObject({ version: machine.row_version });
  });
  it("keeps component/frequency permissions separate and formats missing dates honestly", () => {
    const request = new DemoRequest(defaultDemoState(), now);
    const machine = machineDetailFixture(request, id)!;
    const access = machineAccessSchema.parse(equipmentWorkspace(request));
    const allowed = machinePermissions(
      machine,
      access,
      ["equipment.machine-components-manage"],
      true,
    );
    expect(allowed.components).toBe("edit");
    expect(allowed.frequencies).toBe("role-read-only");
    expect(recordDate(undefined)).toBe("Sin registro");
  });
});
