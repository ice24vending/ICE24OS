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
    return { sync, destroy, center: () => events.move([-100, 25.4567899]), zoom: vi.fn() };
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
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
