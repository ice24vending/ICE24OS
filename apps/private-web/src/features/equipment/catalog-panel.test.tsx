// @vitest-environment jsdom
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { AccountCatalogEntry } from "@ice24/contracts";
import { CatalogPanel } from "./catalog-panel";
import { FailureError } from "../../components/system-state/failure";
import type { EquipmentClient } from "./configuration-client";

const own: AccountCatalogEntry = {
  id: "11111111-1111-4111-8111-111111111111",
  scope: "ACCOUNT",
  kind: "component",
  code: "FICTICIO",
  name: "Filtro ficticio",
  description: "Descripción inicial ficticia",
  unit: null,
  maintenanceActivity: null,
  status: "active",
  version: 2,
  createdAt: "2026-10-20T16:00:00.000Z",
  updatedAt: "2026-10-20T16:00:00.000Z",
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("keeps the draft after a failed write and immediately opens the confirmed version after saving", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
  const user = userEvent.setup();
  let reject = true;
  const send = vi.fn(async () => {
    if (reject)
      throw new FailureError({
        kind: "error",
        status: 503,
        message: "No se recibió el cambio. Conserva tus datos.",
      });
    return {
      ...own,
      version: 3,
      name: "Filtro editado ficticio",
      description: "Descripción editada ficticia",
    };
  });
  // Deliberately return the old list after a confirmed write: it must not replace the response.
  const get = vi.fn(async (path: string) =>
    path === "catalogs" ? [] : { items: [own], page: { nextCursor: null, hasMore: false } },
  );
  const client = { get, send } as unknown as EquipmentClient;
  render(<CatalogPanel client={client} models={[]} canEdit />);
  await user.click(await screen.findByRole("button", { name: "Ver Filtro ficticio" }));
  await user.click(screen.getByRole("button", { name: "Editar componente" }));
  const form = screen.getByRole("dialog", { name: "Editar componente" });
  await user.clear(within(form).getByLabelText("Nombre", { exact: true }));
  await user.type(
    within(form).getByLabelText("Nombre", { exact: true }),
    "Filtro editado ficticio",
  );
  await user.clear(within(form).getByLabelText("Descripción (opcional)"));
  await user.type(
    within(form).getByLabelText("Descripción (opcional)"),
    "Descripción editada ficticia",
  );
  await user.click(within(form).getByRole("button", { name: "Guardar cambios" }));
  await screen.findByText("No se recibió el cambio. Conserva tus datos.");
  expect((within(form).getByLabelText("Nombre", { exact: true }) as HTMLInputElement).value).toBe(
    "Filtro editado ficticio",
  );
  reject = false;
  await user.click(within(form).getByRole("button", { name: "Guardar cambios" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(send.mock.calls).toHaveLength(2);
  const calls = send.mock.calls as unknown as [string, unknown, { version: number; key: string }][];
  expect(calls[0]![2].version).toBe(2);
  expect(calls[0]![2].key).toBe(calls[1]![2].key);
  await user.click(await screen.findByRole("button", { name: "Ver Filtro editado ficticio" }));
  const detail = screen.getByRole("dialog", { name: "Filtro editado ficticio" });
  expect(within(detail).getByText(/Versión 3/)).toBeDefined();
  expect(within(detail).getByText("Descripción editada ficticia")).toBeDefined();
});
