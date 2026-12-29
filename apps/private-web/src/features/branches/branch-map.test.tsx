// @vitest-environment jsdom
import { act, cleanup, within, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BranchForm } from "./branch-form";
import { BranchMap } from "./branch-map";
import { branch } from "./test-fixture";
import { hasUnsavedChanges } from "../context/unsaved-changes";
import type { mountMap } from "./map-adapter";

const adapter = vi.hoisted(() => vi.fn<typeof mountMap>());
vi.mock("./map-adapter", () => ({ mountMap: adapter }));
const sync = vi.fn();
const destroy = vi.fn();
const relocate = vi.fn();
const send = vi.fn().mockResolvedValue(branch);
const original = 25.123456789;
function edit() {
  render(
    <BranchForm
      branch={{ ...branch, data: { ...branch.data, latitude: original } }}
      client={{ get: vi.fn(), send }}
      backHref="/branches"
      onSaved={vi.fn()}
    />,
  );
}
function click(label: string) {
  fireEvent.click(screen.getByText(label));
}
async function open() {
  click("Mostrar mapa");
  await screen.findByText("Acercar");
  await waitFor(() => expect(sync).toHaveBeenCalled());
}
beforeEach(() => {
  vi.stubEnv("ICE24_BRANCH_MAPS_ENABLED", "1");
  adapter.mockImplementation((_, __, ___, events) => {
    events.ready();
    return {
      sync,
      destroy,
      relocate,
      center: () => events.move([-100, 25.4567899]),
      zoom: vi.fn(),
    };
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it.each([false, true])("emphasizes only the next pin action (expanded: %s)", async (expanded) => {
  edit();
  await open();
  click("Quitar ubicación");
  if (expanded) click("Ampliar mapa");
  const region = document.querySelector(expanded ? ".branch-map-dialog" : ".branch-map")!;
  const primary = () =>
    Array.from(region.querySelectorAll(".ids-button--primary"), (b) => b.textContent);
  expect(primary()).toEqual(["Colocar pin en el centro"]);
  expect(
    screen.getByText(
      "Haz clic en el mapa para colocar el pin, o usa el botón para ponerlo en el centro.",
    ),
  ).toBeTruthy();
  const center = screen.getByRole("button", { name: "Colocar pin en el centro" });
  center.focus();
  fireEvent.click(center);
  expect(document.activeElement).toBe(center);
  expect(primary()).toEqual(["Usar esta ubicación"]);
  expect(center.classList.contains("ids-button--secondary")).toBe(true);
  expect(screen.getByText("Arrastra el pin o haz clic en otro punto para moverlo.")).toBeTruthy();
  click("Usar esta ubicación");
  expect(primary()).toEqual([]);
  expect(screen.getByText(/Arrastra el pin/)).toBeTruthy();
});
it.each([
  ["Windows", 0, true, "Ctrl"],
  ["Macintosh", 0, true, "⌘"],
  ["Windows", 10, true, "Ctrl"],
  ["Android", 5, false, null],
] as const)(
  "explains zoom on %s with %i touch points",
  async (userAgent, maxTouchPoints, fine, key) => {
    vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: fine && query === "(any-pointer: fine)",
    }));
    edit();
    await open();
    expect(
      screen.getByText(
        `Arrastra el pin o ${key ? "haz clic en" : "toca"} otro punto para moverlo.`,
      ),
    ).toBeTruthy();
    click("Quitar ubicación");
    expect(screen.getByText(key ? /^Haz clic en el mapa/ : /^Toca el mapa/)).toBeTruthy();
    expect(
      screen.getByText(
        key
          ? `Acerca o aleja con ${key} y la rueda, o con dos dedos.`
          : "Usa dos dedos para mover el mapa y acercarlo.",
      ),
    ).toBeTruthy();
    click("Ampliar mapa");
    expect(
      screen.getByText(
        key
          ? "Acerca o aleja con la rueda, el trackpad o dos dedos."
          : "Arrastra con un dedo para mover el mapa y usa dos para acercarlo.",
      ),
    ).toBeTruthy();
  },
);
it("updates the inline step and announces only the latest change", async () => {
  edit();
  await open();
  const events = adapter.mock.calls[0]![3];
  const status = within(screen.getByRole("region", { name: "Ubicación en el mapa" })).getByRole(
    "status",
  );
  expect(
    screen.getByText("Flechas: mover 100 metros · Re Pág / Av Pág: cambiar distancia."),
  ).toBeTruthy();
  act(() => events.scale(1));
  expect(
    screen.getByText("Flechas: mover 1 metro · Re Pág / Av Pág: cambiar distancia."),
  ).toBeTruthy();
  expect(status.textContent).toBe("Pasos de 1 metro.");
  act(() => events.announce("Te moviste 1 metro al este."));
  expect(status.textContent).toBe("Te moviste 1 metro al este.");
});
it("keeps original precision until explicitly confirmed and blocks a provisional save", async () => {
  edit();
  await open();
  expect(hasUnsavedChanges()).toBe(false);
  expect(sync).toHaveBeenCalledWith([-100.31, original]);
  click("Colocar pin en el centro");
  click("Guardar cambios");
  expect(screen.getByText(/Confirma o cancela/)).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(
    within(screen.getByRole("region", { name: "Ubicación en el mapa" })).getByText("Cancelar"),
  );
  expect(hasUnsavedChanges()).toBe(false);
  const lat = screen.getByLabelText("Latitud") as HTMLInputElement;
  expect(lat.value).toBe(String(original));
  click("Colocar pin en el centro");
  click("Usar esta ubicación");
  expect(lat.value).toBe("25.456790");
  expect(hasUnsavedChanges()).toBe(true);
  expect(send).not.toHaveBeenCalled();
  click("Guardar cambios");
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      expect.any(String),
      { latitude: 25.45679, longitude: -100 },
      expect.any(Object),
    ),
  );
});
it("tracks a moved pin separately and restores the last manual position on cancel", async () => {
  edit();
  await open();
  const lat = screen.getByLabelText("Latitud") as HTMLInputElement;
  fireEvent.change(lat, { target: { value: "19.43260887" } });
  const events = adapter.mock.calls[0]![3];
  act(() => events.move([-99, 20]));
  act(() => events.move([-98, 21]));
  expect(screen.getByText(/21\.000000, -98\.000000/)).toBeTruthy();
  expect(lat.value).toBe("19.43260887");
  fireEvent.click(
    within(screen.getByRole("region", { name: "Ubicación en el mapa" })).getByText("Cancelar"),
  );
  expect(sync).toHaveBeenLastCalledWith([-100.31, 19.43260887]);
});
it("syncs complete valid pairs only and removes both values", async () => {
  edit();
  await open();
  const lat = screen.getByLabelText("Latitud");
  fireEvent.change(lat, { target: { value: "91" } });
  fireEvent.change(lat, { target: { value: "" } });
  expect(sync).toHaveBeenLastCalledWith([-100.31, original]);
  fireEvent.change(lat, { target: { value: "20" } });
  expect(sync).toHaveBeenLastCalledWith([-100.31, 20]);
  click("Quitar ubicación");
  expect(sync).toHaveBeenLastCalledWith(null);
  click("Guardar cambios");
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      expect.any(String),
      { latitude: null, longitude: null },
      expect.any(Object),
    ),
  );
});
it("retries unavailable WebGL and releases a fixed map", async () => {
  adapter.mockImplementationOnce(() => {
    throw new Error("WebGL");
  });
  render(<BranchMap point={[-100, 25]} />);
  click("Mostrar mapa");
  fireEvent.click(await screen.findByText("Reintentar"));
  await screen.findByText("Acercar");
  expect(adapter.mock.calls[1]?.[1]).toBe(false);
  expect(screen.queryByText(/Arrastra el pin|para colocar el pin/)).toBeNull();
  expect(screen.queryByText("Colocar pin en el centro")).toBeNull();
  click("Cerrar mapa");
  expect(destroy).toHaveBeenCalledOnce();
});
it("leaves manual input only with the switch off", () => {
  vi.stubEnv("ICE24_BRANCH_MAPS_ENABLED", "0");
  edit();
  expect(screen.queryByText("Mostrar mapa")).toBeNull();
  expect(screen.getByLabelText("Latitud")).toBeTruthy();
  expect(adapter).not.toHaveBeenCalled();
});
it("moves one map without changing the confirmed point, pending pin or other fields", async () => {
  edit();
  await open();
  const lat = screen.getByLabelText("Latitud") as HTMLInputElement;
  click("Ampliar mapa");
  expect(hasUnsavedChanges()).toBe(false);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ampliar mapa" }));
  expect(hasUnsavedChanges()).toBe(false);
  const notes = screen.getByLabelText("Notas") as HTMLTextAreaElement;
  fireEvent.change(notes, { target: { value: "Borrador" } });
  click("Colocar pin en el centro");
  click("Ampliar mapa");
  expect(within(screen.getByRole("dialog")).getByText(/Pin provisional/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
  expect(relocate.mock.calls.map((call) => call[1])).toEqual([true, false, true, false]);
  expect(adapter).toHaveBeenCalledOnce();
  expect(destroy).not.toHaveBeenCalled();
  expect(notes.value).toBe("Borrador");
  expect(lat.value).toBe(String(original));
  click("Guardar cambios");
  expect(screen.getByText(/Confirma o cancela/)).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
  cleanup();
  expect(destroy).toHaveBeenCalledOnce();
});
it("cancels and confirms inside the dialog without closing or saving", async () => {
  edit();
  await open();
  click("Ampliar mapa");
  click("Colocar pin en el centro");
  click("Cancelar pin");
  expect(sync).toHaveBeenLastCalledWith([-100.31, original]);
  expect(hasUnsavedChanges()).toBe(false);
  click("Colocar pin en el centro");
  click("Usar esta ubicación");
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.queryByText(/Pin provisional/)).toBeNull();
  expect(hasUnsavedChanges()).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect((screen.getByLabelText("Latitud") as HTMLInputElement).value).toBe("25.456790");
  expect(send).not.toHaveBeenCalled();
});
it("releases a failed map and retries inside the same dialog", async () => {
  render(<BranchMap point={[-100, 25]} />);
  await open();
  click("Ampliar mapa");
  act(() => adapter.mock.calls[0]![3].fail());
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("alert")).toBeTruthy();
  expect(destroy).toHaveBeenCalledOnce();
  fireEvent.click(dialog.getByText("Reintentar"));
  await dialog.findByText("Acercar");
  expect(dialog.queryByText("Colocar pin en el centro")).toBeNull();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  click("Cerrar mapa");
  expect(destroy).toHaveBeenCalledTimes(2);
});
it("blocks editing in the portal if access changes and still allows closing", async () => {
  const editor = {
    move: vi.fn(),
    commit: vi.fn(),
    disabled: false,
    warning: false,
    draft: [-99, 24] as [number, number],
  };
  const { rerender } = render(<BranchMap point={null} editor={editor} />);
  await open();
  click("Ampliar mapa");
  rerender(<BranchMap point={null} editor={{ ...editor, disabled: true }} />);
  expect(document.querySelector(".branch-map-view[inert]")).toBeTruthy();
  for (const label of ["Colocar pin en el centro", "Usar esta ubicación", "Cancelar pin"]) {
    expect((screen.getByText(label).closest("button") as HTMLButtonElement).disabled).toBe(true);
    click(label);
  }
  expect(editor.move).not.toHaveBeenCalled();
  expect(editor.commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});
