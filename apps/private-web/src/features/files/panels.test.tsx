// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FileObject, FileStatus } from "@ice24/contracts";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { hasUnsavedChanges } from "../context/unsaved-changes";
import { FileUploader } from "./uploader";

const branch = "b0000000-0000-4000-8000-000000000001";
const uuid = (n: number) => `f0000000-0000-4000-8000-00000000000${n}`;
const file = (n: number, status: FileStatus): FileObject => ({
  id: uuid(n),
  ownerAccountId: branch,
  fileName: `archivo-${n}.pdf`,
  mediaType: "application/pdf",
  sizeBytes: 12345,
  purpose: "document_original",
  relatedResource: { type: "branch", id: branch },
  visibility: "private",
  status,
  audit: {
    createdAt: "2026-10-06T12:00:00.000Z",
    createdBy: branch,
    updatedAt: "2026-10-06T12:00:00.000Z",
    rowVersion: 1,
  },
});
const show = (
  files: FileObject[],
  mode: "ACTIVE" | "READ_ONLY" = "ACTIVE",
  nextCursor: string | null = null,
) =>
  render(
    <AccessProvider initialMode={mode} initialNotice={readOnlyNotice(null, true)} billingOwner>
      <FileUploader
        contextId="c"
        csrfToken="t"
        resources={[{ type: "branch", id: branch, label: "Sucursal Centro" }]}
        initialFiles={files}
        nextCursor={nextCursor}
        enhancedControls
        panels
      />
    </AccessProvider>,
  );
const row = (n: number) => screen.getByRole("row", { name: new RegExp(`archivo-${n}\\.pdf`, "u") });

/** Storage PUT held until the test answers it. */
let finishUpload: (status: number) => void;
class HeldUpload {
  upload = {};
  status = 0;
  onload = () => undefined;
  open() {}
  setRequestHeader() {}
  send() {
    finishUpload = (status) => {
      this.status = status;
      this.onload();
    };
  }
}
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal("XMLHttpRequest", HeldUpload);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const choose = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Subir archivo" }));
  const dialog = screen.getByRole("dialog", { name: "Subir archivo privado" });
  const chosen = new File(["x"], "foto.png", { type: "image/png" });
  // jsdom files lack arrayBuffer in some versions; the hash only needs bytes.
  Object.defineProperty(chosen, "arrayBuffer", { value: async () => new Uint8Array([1]).buffer });
  await user.selectOptions(within(dialog).getByLabelText("Propósito"), "equipment_evidence");
  await user.upload(within(dialog).getByLabelText("Archivo a subir"), chosen);
  return dialog;
};

describe("Archivos panels (UXD-24)", () => {
  it("restarts the cursor on every filter, pages the same query and ignores old results", async () => {
    let slow!: (response: Response) => void;
    const fetcher = vi.fn((path: string) => {
      if (path === "/api/files?mediaType=application%2Fpdf")
        return new Promise<Response>((resolve) => {
          slow = resolve;
        });
      const more = path.includes("cursor=next");
      return Promise.resolve(
        Response.json({
          items: [file(more ? 3 : 2, "available")],
          nextCursor: more ? null : "next",
        }),
      );
    });
    vi.stubGlobal("fetch", fetcher);
    show([file(1, "pending")], "ACTIVE", "old");
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Tipo"), "application/pdf");
    await user.selectOptions(screen.getByLabelText("Alcance"), "branch");
    slow(Response.json({ items: [file(1, "pending")], nextCursor: "old" }));
    await user.selectOptions(screen.getByLabelText("Estado"), "available");
    await user.type(screen.getByLabelText("Buscar por nombre"), "archivo{Enter}");
    const query =
      "/api/files?mediaType=application%2Fpdf&scope=branch&status=available&name=archivo";
    expect(fetcher.mock.calls.map(([path]) => path)).toEqual([
      "/api/files?mediaType=application%2Fpdf",
      "/api/files?mediaType=application%2Fpdf&scope=branch",
      "/api/files?mediaType=application%2Fpdf&scope=branch&status=available",
      query,
    ]);
    expect(screen.queryByText("archivo-1.pdf")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ver más archivos" }));
    expect(fetcher.mock.calls.at(-1)?.[0]).toBe(query + "&cursor=next");
    expect(row(2)).toBeTruthy();
    expect(row(3)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(fetcher.mock.calls.at(-1)?.[0]).toBe("/api/files");
  });

  it("offers the status check only where the status can still change", () => {
    const statuses = ["available", "pending", "processing", "quarantined", "rejected"] as const;
    show(statuses.map((status, index) => file(index + 1, status)));
    expect(
      statuses.map((_, index) =>
        within(row(index + 1))
          .getAllByRole("button")
          .map((button) => button.textContent!.split(/ (?:de )?archivo/u)[0]),
      ),
    ).toEqual([
      ["Ver detalles", "Descargar"],
      ["Ver detalles", "Consultar estado"],
      ["Ver detalles", "Consultar estado"],
      ["Ver detalles", "Consultar estado"],
      ["Ver detalles"],
    ]);
    // Nothing takes focus just by loading the page.
    expect(document.activeElement).toBe(document.body);
  });

  it("shows each result next to its own file, or in its open panel", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ message: "No disponible en la demostración." }, { status: 503 }),
      ),
    );
    show([file(1, "available"), file(2, "available")]);
    const user = userEvent.setup();
    await user.click(within(row(1)).getByRole("button", { name: /^Descargar/u }));
    await within(row(1)).findByText("No disponible en la demostración.");
    expect(within(row(2)).queryByText("No disponible en la demostración.")).toBeNull();
    await user.click(within(row(1)).getByRole("button", { name: /^Ver detalles/u }));
    const panel = screen.getByRole("region", { name: "archivo-1.pdf" });
    expect(within(panel).getByText("No disponible en la demostración.")).toBeTruthy();
    expect(screen.getAllByText("No disponible en la demostración.")).toHaveLength(1);
    await user.click(within(row(2)).getByRole("button", { name: /^Ver detalles/u }));
    expect(screen.queryByRole("region", { name: "archivo-1.pdf" })).toBeNull();
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(
      within(row(2)).getByRole("button", { name: /^Ver detalles/u }),
    );
  });

  it("keeps the chosen file when the panel closes and protects it", async () => {
    show([]);
    const user = userEvent.setup();
    await choose(user);
    expect(hasUnsavedChanges()).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Subir archivo" }));
    await user.click(screen.getByRole("button", { name: "Subir archivo" }));
    expect(within(screen.getByRole("dialog")).getByText("foto.png")).toBeTruthy();
    expect(within(screen.getByRole("dialog")).getByLabelText("Propósito")).toHaveProperty(
      "value",
      "equipment_evidence",
    );
  });

  it.each([
    ["confirmed", 200, "En verificación (cuarentena)"],
    ["without an answer", 503, "Pendiente de carga"],
    ["refused", 422, "Rechazado"],
  ] as const)("cannot close while uploading; %s → %s", async (_, status, label) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith("/upload-sessions")
          ? Response.json({
              fileId: uuid(9),
              uploadUrl: "https://storage.example.test/upload",
              method: "PUT",
              uploadToken: "a".repeat(43),
              maximumSizeBytes: 10_485_760,
              requiredHeaders: {},
              expiresAt: "2026-10-06T12:05:00.000Z",
            })
          : status === 200
            ? Response.json({
                id: uuid(8),
                type: "file_processing",
                status: "queued",
                createdAt: "2026-10-06T12:00:00.000Z",
                links: { self: "/jobs/8" },
              })
            : Response.json({ message: "Sin confirmar." }, { status }),
      ),
    );
    show([]);
    const user = userEvent.setup();
    const dialog = await choose(user);
    await user.click(within(dialog).getByRole("button", { name: "Subir archivo" }));
    await within(dialog).findByText(/Subiendo al almacenamiento privado/u);
    expect(within(dialog).queryByRole("button", { name: "Cerrar" })).toBeNull();
    expect(within(dialog).getByText(/No puedes cerrar este panel/u)).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBe(dialog);
    finishUpload(200);
    await within(dialog).findByText(status === 200 ? /Quedó en cuarentena/u : "Sin confirmar.");
    await waitFor(() => expect(hasUnsavedChanges()).toBe(status !== 200));
    await user.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /^Consultar estado/u })).toBeTruthy();
  });

  it("explains a blocked upload on its button and keeps downloads", () => {
    show([file(1, "available")], "READ_ONLY");
    const trigger = screen.getByRole("button", { name: "Subir archivo" });
    expect(trigger.getAttribute("aria-disabled")).toBe("true");
    expect(
      screen.getByText(/Las descargas de archivos aprobados siguen disponibles/u),
    ).toBeTruthy();
    expect(within(row(1)).getByRole("button", { name: /^Descargar/u })).toHaveProperty(
      "disabled",
      false,
    );
  });
});
