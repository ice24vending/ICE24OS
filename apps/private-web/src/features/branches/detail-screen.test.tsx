// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ScheduledActivity } from "@ice24/contracts";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn() }),
}));
import { BranchDetailScreen } from "./detail-screen";
import { branch } from "./test-fixture";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("shows details immediately and offers no editing without permission", async () => {
  render(
    <BranchDetailScreen
      detail={{
        branch,
        machines: [
          {
            id: "60000000-0000-4000-8000-000000000001",
            machine_code: "ICE24-001",
            internal_name: "Despachadora Centro",
            operational_status: "available",
          },
        ],
      }}
      create={false}
      canEdit={false}
      loading={false}
      client={{ get: vi.fn().mockResolvedValue({ items: [], nextCursor: null }), send: vi.fn() }}
      refresh={vi.fn()}
    />,
  );
  expect(screen.getByText("Juárez 1200")).toBeTruthy();
  expect(screen.getByText("Acceso lateral")).toBeTruthy();
  expect(
    screen.getByText("25.68, -100.31").closest("section")?.querySelector("h2")?.textContent,
  ).toBe("Ubicación");
  expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
  expect(screen.getByRole("link", { name: "Volver a Sucursales" }).getAttribute("href")).toContain(
    "volverA=fila-",
  );
  // A machine opens its record and can come back to this branch, which keeps its own list.
  const machine = new URL(
    screen.getByRole("link", { name: "Ver máquina Despachadora Centro" }).getAttribute("href")!,
    "http://local",
  );
  expect(machine.pathname).toBe("/machines/60000000-0000-4000-8000-000000000001");
  expect(machine.searchParams.get("desde")).toBe(`/branches/${branch.id}?desde=%2Fbranches`);
  expect(screen.queryByText(branch.data.timezone)).toBeNull();
  expect(await screen.findByText("Sin mantenimientos próximos")).toBeTruthy();
  // N10: the card title is the only visible heading; the table keeps its accessible name.
  const machines = screen.getByRole("table", { name: "Máquinas de la sucursal" });
  expect(machines.querySelector("caption")?.className).toContain("ids-visually-hidden");
});

it.each([
  [25.746599999999997, -100.40610000000001, "25.7466, -100.4061"],
  [0, -100, "0, -100"],
  [-12.3456789, 45.1234561, "-12.345679, 45.123456"],
  [null, null, "Ubicación pendiente"],
])("shows coordinates %s, %s as %s", async (latitude, longitude, expected) => {
  const data = { ...branch.data, latitude, longitude };
  render(
    <BranchDetailScreen
      detail={{ branch: { ...branch, data }, machines: [] }}
      create={false}
      canEdit={false}
      loading={false}
      client={{ get: vi.fn().mockResolvedValue({ items: [], nextCursor: null }), send: vi.fn() }}
      refresh={vi.fn()}
    />,
  );
  expect(screen.getByText(expected)).toBeTruthy();
  expect(await screen.findByText("Sin mantenimientos próximos")).toBeTruthy();
});

it("keeps the branch's upcoming card future-only across pages that also contain backlog", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-20T16:00:00Z"));
  const activity = (
    name: string,
    dueAt: string,
    state: ScheduledActivity["state"],
  ): ScheduledActivity => ({
    id: "50000000-0000-4000-8000-000000000001",
    branchId: branch.id,
    machineId: "60000000-0000-4000-8000-000000000001",
    machineCode: "ICE24-001",
    machineName: "Centro",
    branchName: branch.data.name,
    activityCode: "LIMPIAR",
    name,
    state,
    dueAt,
    alertAt: null,
    timezone: branch.data.timezone,
    assigneeId: null,
    rowVersion: 1,
  });
  const cursor = "70000000-0000-4000-8000-000000000001";
  const get = vi
    .fn()
    .mockResolvedValueOnce({
      items: [activity("Vencida antigua", "2026-10-01T16:00:00Z", "overdue")],
      nextCursor: cursor,
    })
    .mockResolvedValueOnce({
      items: [
        activity("Límite de ahora", "2026-10-20T16:00:00Z", "critical"),
        activity("Revisión futura", "2026-10-22T16:00:00Z", "upcoming"),
      ],
      nextCursor: null,
    });
  render(
    <BranchDetailScreen
      detail={{ branch, machines: [] }}
      create={false}
      canEdit={false}
      loading={false}
      client={{ get, send: vi.fn() }}
      refresh={vi.fn()}
    />,
  );
  expect(await screen.findByText("Revisión futura")).toBeTruthy();
  expect(screen.queryByText("Vencida antigua")).toBeNull();
  expect(screen.queryByText("Límite de ahora")).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
  const query = new URL(get.mock.calls[1]![0], "http://test").searchParams;
  expect(query.get("branchId")).toBe(branch.id);
  expect(query.get("period")).toBe("next7days");
  expect(query.get("cursor")).toBe(cursor);
});
