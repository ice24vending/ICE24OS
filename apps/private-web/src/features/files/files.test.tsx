// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { render, cleanup } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FileObject, FileStatus } from "@ice24/contracts";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { FileTable } from "./file-card";
import { verdictOf, versionsOf } from "./model";
import { FileUploader } from "./uploader";

const id = "11111111-1111-4111-8111-111111111111";
const meta = (status: FileStatus): FileObject => ({
  id,
  ownerAccountId: id,
  fileName: "analisis.pdf",
  mediaType: "application/pdf",
  sizeBytes: 2_621_440,
  sha256: "a".repeat(64),
  purpose: "laboratory_analysis_original",
  relatedResource: { type: "branch", id },
  visibility: "private",
  status,
  audit: {
    createdAt: "2026-10-06T12:00:00.000Z",
    createdBy: id,
    updatedAt: "2026-10-06T12:00:00.000Z",
    rowVersion: 2,
  },
});
const card = (status: FileStatus, disabled = false) =>
  renderToStaticMarkup(
    <FileTable
      files={[{ id, name: "analisis.pdf", status, jobId: null, meta: meta(status) }]}
      disabled={disabled}
      onRefresh={() => undefined}
      onDownload={() => undefined}
    />,
  );
const button = (html: string, label: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  const result = [...root.querySelectorAll("button")].find((item) =>
    item.textContent?.startsWith(label),
  );
  if (!result) throw new Error("Missing action: " + label);
  return result;
};
const downloadButton = (html: string) => button(html, "Descargar");

describe("private file states (quarantine, approved, rejected)", () => {
  it.each([
    ["processing", false],
    ["uploaded", false],
    ["quarantined", false],
    ["available", true],
    ["rejected", false],
  ] as const)("%s → download enabled: %s", (status, enabled) => {
    const html = card(status);
    expect(downloadButton(html).disabled).toBe(!enabled);
  });
  it("labels each verdict with text, not only color", () => {
    expect(verdictOf("processing").label).toBe("En cuarentena");
    expect(verdictOf("available").label).toBe("Aprobado");
    expect(verdictOf("rejected").label).toBe("Rechazado");
    expect(card("quarantined")).toContain("Centro de trabajos");
    expect(card("rejected")).toContain("sus bytes se eliminaron");
  });
  it("lists the FIL-004 versions and never offers a derivative that does not exist", () => {
    expect(versionsOf("available").map((v) => [v.name, v.available])).toEqual([
      ["original", true],
      ["optimized", false],
      ["public", false],
    ]);
    expect(versionsOf("processing").every((version) => !version.available)).toBe(true);
    const html = card("available");
    expect(html).toContain("Versiones de «analisis.pdf»");
    expect(html).toContain("cada descarga queda auditada");
  });
  it("shows metadata but never a storage location or URL", () => {
    const html = card("available");
    expect(html).toContain("2.5 MB");
    expect(html).not.toMatch(/https?:\/\//u);
    expect(html).not.toContain("quarantine/");
  });
  it("N6 names the bound resource, never a shared UUID prefix, with an explicit fallback", () => {
    const machine = (suffix: string, name?: string): FileObject => ({
      ...meta("available"),
      id: `c0000000-0000-4000-8000-00000000000${suffix}`,
      relatedResource: { type: "machine", id: `c0000000-0000-4000-8000-00000000000${suffix}` },
      ...(name ? { relatedResourceName: name } : {}),
    });
    const files = [
      machine("1", "ICE24-MTY-0001 · Despachadora Juárez"),
      machine("2", "ICE24-MTY-0002 · Fábrica Centro"),
      machine("3"),
    ];
    const html = renderToStaticMarkup(
      <FileTable
        files={files.map((file) => ({
          id: file.id,
          name: file.fileName,
          status: file.status,
          jobId: null,
          meta: file,
        }))}
        disabled={false}
        onRefresh={() => undefined}
        onDownload={() => undefined}
        timeZone="America/Mexico_City"
      />,
    );
    expect(html).toContain("Máquina ICE24-MTY-0001 · Despachadora Juárez");
    expect(html).toContain("Máquina ICE24-MTY-0002 · Fábrica Centro");
    expect(html).toContain("Máquina no disponible");
    expect(html).not.toContain("Máquina c0000000");
    // Full ID stays as technical support data.
    expect(html).toContain("c0000000-0000-4000-8000-000000000003");
  });
  it("N7 shows the upload in the account zone and keeps the UTC instant", () => {
    const html = renderToStaticMarkup(
      <FileTable
        files={[
          {
            id,
            name: "analisis.pdf",
            status: "available",
            jobId: null,
            meta: {
              ...meta("available"),
              audit: { ...meta("available").audit, createdAt: "2026-12-01T02:00:00.000Z" },
            },
          },
        ]}
        disabled={false}
        onRefresh={() => undefined}
        onDownload={() => undefined}
        timeZone="America/Mexico_City"
      />,
    );
    expect(html).toContain("30 nov 2026, 20:00 · Ciudad de México");
    expect(html).toContain("01/12/26, 02:00 UTC");
    expect(html).toContain('dateTime="2026-12-01T02:00:00.000Z"');
    expect(card("available")).toContain("06/10/26, 12:00 UTC");
  });
  it("lists files as table rows with name, link, status and verdict columns", () => {
    const html = card("available");
    for (const header of ["Archivo", "Vinculado a", "Acceso permitido", "Estado y verificación"])
      expect(html).toContain(`>${header}</th>`);
    expect(html).toContain("Privado: sólo personas con permiso");
    expect(html).toContain("PDF · ");
    expect(html).toContain('<span class="ids-visually-hidden"> de analisis.pdf</span></summary>');
  });
  it("expands the details of a file opened from a link", () => {
    const html = renderToStaticMarkup(
      <FileTable
        files={[
          { id, name: "analisis.pdf", status: "available", jobId: null, meta: meta("available") },
        ]}
        openId={id}
        disabled={false}
        onRefresh={() => undefined}
        onDownload={() => undefined}
      />,
    );
    expect(html).toContain('<details class="file-details" open="">');
    expect(card("available")).toContain('<details class="file-details">');
  });
  it("disables actions while offline", () => {
    expect(button(card("available", true), "Consultar estado").disabled).toBe(true);
  });
});

describe("uploader with the account access mode", () => {
  it("retains the legacy markup and table title unless enhanced controls are requested", () => {
    const props = {
      contextId: "context",
      csrfToken: "csrf",
      resources: [{ type: "machine" as const, id, label: "Máquina" }],
      initialFile: meta("available"),
    };
    const original = renderToStaticMarkup(<FileUploader {...props} />);
    const explicitLegacy = renderToStaticMarkup(
      <FileUploader {...props} enhancedControls={false} />,
    );
    expect(explicitLegacy).toBe(original);
    expect(original).toContain("Archivos cargados en esta sesión");
    expect(original).not.toContain("Seleccionar archivo");
    const enhanced = renderToStaticMarkup(<FileUploader {...props} enhancedControls />);
    expect(enhanced).toContain("Seleccionar archivo");
    expect(enhanced).toContain("Documentos y evidencias de la cuenta");
  });
  const uploader = (mode: "ACTIVE" | "READ_ONLY", file?: FileObject) =>
    renderToStaticMarkup(
      <AccessProvider initialMode={mode} initialNotice={readOnlyNotice(null, true)} billingOwner>
        <FileUploader
          contextId="c"
          csrfToken="t"
          resources={[{ type: "branch", id, label: "Sucursal Centro" }]}
          initialFile={file}
        />
      </AccessProvider>,
    );
  it("blocks uploads in read-only mode from the start and keeps downloads", () => {
    const html = uploader("READ_ONLY", meta("available"));
    expect(button(html, "Subir archivo").disabled).toBe(true);
    expect(html).toContain("Las descargas de archivos aprobados siguen disponibles");
    expect(downloadButton(html).disabled).toBe(false);
  });
  it("allows uploads in active accounts and shows the size and type limits first", () => {
    const html = uploader("ACTIVE");
    // Server-rendered controls wait for their handlers; the active account can upload once ready.
    expect(button(html, "Subir archivo").disabled).toBe(true);
    const view = render(
      <AccessProvider initialMode="ACTIVE" initialNotice={readOnlyNotice(null, true)} billingOwner>
        <FileUploader
          contextId="c"
          csrfToken="t"
          resources={[{ type: "branch", id, label: "Sucursal Centro" }]}
        />
      </AccessProvider>,
    );
    expect(
      (view.getByRole("button", { name: "Subir archivo" }) as HTMLButtonElement).disabled,
    ).toBe(false);
    cleanup();
    expect(html).toContain("Máximo 10.0 MB");
    expect(html).toContain("Aún no has cargado archivos");
  });
  it("shows an empty state when there is nothing to link files to", () => {
    const html = renderToStaticMarkup(<FileUploader contextId="c" csrfToken="t" resources={[]} />);
    expect(html).toContain("Sin recursos para vincular archivos");
    expect(html).not.toContain("Subir archivo");
  });
});
