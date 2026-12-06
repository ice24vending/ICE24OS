// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { expectNoAxeViolations } from "./axe.test-utils.js";
import { Button } from "./button.js";
import { Panel, type PanelProps } from "./panel.js";

let wide = true;
beforeEach(() => {
  wide = true;
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      get matches() {
        return wide;
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Example(props: Partial<PanelProps>) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <main>
      <ul aria-label="Archivos">
        {["contrato.pdf", "factura.xml"].map((name) => (
          <li key={name}>
            {name} <Button onClick={() => setOpen(name)}>Detalles de {name}</Button>
          </li>
        ))}
      </ul>
      <Panel
        mode="consulta"
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ?? ""}
        description="Datos y versiones del archivo."
        headerActions={<a href="/files/1">Abrir página</a>}
        {...props}
      >
        <p>Versión 2</p>
      </Panel>
    </main>
  );
}

describe("Panel", () => {
  it("consultation: non-modal on wide screens, list stays usable and focus is not trapped", async () => {
    const user = userEvent.setup();
    const { container } = render(<Example />);
    await user.click(screen.getByRole("button", { name: "Detalles de contrato.pdf" }));
    const panel = screen.getByRole("region", { name: "contrato.pdf" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "contrato.pdf" }));
    expect(container.inert).toBeFalsy();
    expect(screen.getByRole("link", { name: "Abrir página" })).toBeTruthy();
    // The list is still operable: another file replaces the content without closing.
    await user.click(screen.getByRole("button", { name: "Detalles de factura.xml" }));
    expect(panel.textContent).toContain("factura.xml");
    await expectNoAxeViolations(container);
  });

  it("closes with Escape or «Cerrar» and returns focus only when it was inside the panel", async () => {
    const user = userEvent.setup();
    render(<Example />);
    const opener = screen.getByRole("button", { name: "Detalles de contrato.pdf" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "contrato.pdf" })).toBeNull();
    expect(document.activeElement).toBe(opener);
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(document.activeElement).toBe(opener);
    // Focus moved to the list: closing does not pull it back.
    await user.click(opener);
    const other = screen.getByRole("button", { name: "Detalles de factura.xml" });
    other.focus();
    await user.click(screen.getByRole("button", { name: "Cerrar" }));
    other.focus();
    expect(document.activeElement).toBe(other);
  });

  it("does not let Escape or «Cerrar» interrupt a running operation", async () => {
    const user = userEvent.setup();
    render(<Example dismissible={false} />);
    await user.click(screen.getByRole("button", { name: "Detalles de contrato.pdf" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("region", { name: "contrato.pdf" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull();
  });

  it("consultation becomes a full-width modal panel on narrow screens", async () => {
    wide = false;
    const user = userEvent.setup();
    const { container } = render(<Example />);
    await user.click(screen.getByRole("button", { name: "Detalles de contrato.pdf" }));
    const dialog = screen.getByRole("dialog", { name: "contrato.pdf" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.classList.contains("ids-dialog--side")).toBe(true);
    expect(container.inert).toBe(true);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Detalles de contrato.pdf" }),
    );
  });

  it("task: always modal, focus inside and the page inert, even on wide screens", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Example mode="tarea" footer={<Button>Subir</Button>} title="Subir archivo" />,
    );
    await user.click(screen.getByRole("button", { name: "Detalles de contrato.pdf" }));
    const dialog = screen.getByRole("dialog", { name: "Subir archivo" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(container.inert).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Subir" }));
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});
