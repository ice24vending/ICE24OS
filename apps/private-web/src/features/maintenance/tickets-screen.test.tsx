// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { TicketsScreen } from "./tickets-screen";
vi.mock("../context/unsaved-changes", () => ({
  useUnsavedChanges: () => {},
  discardUnsavedChanges: () => {},
}));
vi.mock("../../components/use-restore-focus", () => ({ useRestoreFocus: () => () => {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const machine = "c0000000-0000-4000-8000-000000000001";
const system = "60000000-0000-4000-8000-000000000001";
const props = {
  contextId: "context",
  csrfToken: "csrf",
  canCreate: true,
  canUpload: true,
  machines: [{ id: machine, label: "Máquina Centro" }],
};
it("explains disabled fields and changes the button as requirements are completed", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ systems: [{ id: system, name: "Refrigeración" }], components: [] }),
      ),
  );
  render(<TicketsScreen {...props} />);
  expect(screen.getByText("Elige primero la máquina", { selector: "p" })).toBeTruthy();
  expect(
    (screen.getByRole("group", { name: "Datos del reporte" }) as HTMLFieldSetElement).disabled,
  ).toBe(true);
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Máquina" }));
  await user.click(screen.getByRole("option", { name: "Máquina Centro" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Elige el sistema" })).toBeTruthy(),
  );
  expect(screen.getByRole("button", { name: "Seleccionar foto" })).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Sistema" }), {
    target: { value: system },
  });
  expect(
    screen.getByRole("button", { name: "Describe la falla (mínimo 10 caracteres)" }),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText("¿Qué falla observaste?"), {
    target: { value: "No enciende el compresor desde ayer." },
  });
  expect(
    (screen.getByRole("button", { name: "Reportar falla" }) as HTMLButtonElement).disabled,
  ).toBe(false);
});
it("uses one searchable machine selector and commits only an authorized keyboard selection", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({ systems: [{ id: system, name: "Refrigeración" }], components: [] }),
    );
  vi.stubGlobal("fetch", fetch);
  render(<TicketsScreen {...props} canUpload={false} />);
  const user = userEvent.setup();
  const machineInput = screen.getByRole("combobox", { name: "Máquina" });
  expect(screen.getByRole("main").getAttribute("data-page-breadcrumbs")).toBe("true");
  expect(
    screen
      .getByRole("navigation", { name: "Ruta de navegación" })
      .classList.contains("ids-detail-layout__crumbs--with-back"),
  ).toBe(true);
  expect(screen.getAllByRole("link", { name: /^Volver a / })).toHaveLength(1);
  expect(screen.getByRole("link", { name: "Volver a tickets" }).getAttribute("href")).toContain(
    "volverA=fila-new-ticket",
  );
  expect(screen.queryByLabelText("Buscar máquina")).toBeNull();
  expect(
    screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
  ).toEqual(["Máquina", "Falla", "Fotos", "Tu reporte"]);
  await user.type(machineInput, "Otra cuenta");
  expect(
    within(screen.getByRole("listbox", { name: "Máquinas disponibles" })).queryByRole("option"),
  ).toBeNull();
  await user.keyboard("{Enter}");
  expect(fetch).not.toHaveBeenCalled();
  await user.clear(machineInput);
  await user.type(machineInput, "centro");
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(fetch.mock.calls[0]?.[0]).toBe(`/api/tickets/options/${machine}`);
  expect(fetch.mock.calls[0]?.[1]).toMatchObject({
    headers: { "x-ice24-workspace-context": "context" },
  });
  expect(machineInput).toHaveProperty("value", "Máquina Centro");
  await user.clear(machineInput);
  expect(screen.getByRole("button", { name: "Elige primero la máquina" })).toHaveProperty(
    "disabled",
    true,
  );
});
it("does not accept a preselected machine outside the available account context", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<TicketsScreen {...props} selectedMachine="another-account-machine" />);
  expect(screen.getByRole("combobox", { name: "Máquina" })).toHaveProperty("value", "");
  expect(screen.queryByRole("button", { name: "Seleccionar foto" })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
it("preserves the contextual origin after a successful report and sends the committed machine", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ systems: [{ id: system, name: "Refrigeración" }], components: [] }),
    )
    .mockResolvedValueOnce(
      Response.json({
        id: "70000000-0000-4000-8000-000000000384",
        folio: "TKT-000001",
        machineId: machine,
        systemId: system,
        componentId: null,
        activityId: null,
        machineCode: "ICE24-MTY-0001",
        systemName: "Refrigeración",
        componentName: null,
        state: "pending_assignment",
        priority: "normal",
        description: "No enciende el equipo desde ayer.",
        diagnosis: null,
        workOrderId: null,
        evidenceIds: [],
        rowVersion: 1,
        createdAt: "2026-10-20T16:00:00Z",
      }),
    );
  vi.stubGlobal("fetch", fetch);
  render(
    <TicketsScreen
      {...props}
      returnHref="/maintenance/tickets?priority=high&vista=bloques&cuenta=account"
    />,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Máquina" }));
  await user.click(screen.getByRole("option", { name: "Máquina Centro" }));
  await screen.findByRole("option", { name: "Refrigeración" });
  await user.selectOptions(screen.getByRole("combobox", { name: "Sistema" }), system);
  await user.type(
    screen.getByLabelText("¿Qué falla observaste?"),
    "No enciende el equipo desde ayer.",
  );
  await user.click(screen.getByRole("button", { name: "Reportar falla" }));
  const link = await screen.findByRole("link", { name: "Ver ticket" });
  expect(screen.getByRole("link", { name: "Volver a tickets" }).getAttribute("href")).toContain(
    "volverA=fila-70000000-0000-4000-8000-000000000384",
  );
  expect(
    new URL(link.getAttribute("href")!, "https://ice24.invalid").searchParams.get("desde"),
  ).toBe("/maintenance/tickets?priority=high&vista=bloques&cuenta=account");
  const body = fetch.mock.calls[1]?.[1]?.body as FormData;
  expect(JSON.parse(String(body.get("data")))).toMatchObject({
    machineId: machine,
    systemId: system,
  });
});
it("does not show a report form or photo upload without create permission", () => {
  render(<TicketsScreen {...props} canCreate={false} canUpload={false} />);
  expect(screen.queryByRole("combobox", { name: "Máquina" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Seleccionar foto" })).toBeNull();
});
