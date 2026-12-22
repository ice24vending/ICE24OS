// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DictationButton, DictationNotice } from "./dictation";
import { ExecutionSignature } from "./execution-signature";
import type { ExecutionEvidence } from "@ice24/contracts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function Receipt() {
  const [entry, setEntry] = useState<Extract<ExecutionEvidence, { type: "signature" }>>();
  return (
    <ExecutionSignature
      code="receiver"
      label="Firma de quien recibe"
      machineId="demo"
      contextId="demo"
      csrfToken="demo"
      value={entry}
      onChange={setEntry}
      onInvalidate={() => setEntry(undefined)}
      onPending={() => {}}
      disabled={false}
    />
  );
}
it("confirms by keyboard data only and invalidates both identity fields", () => {
  render(<Receipt />);
  const name = screen.getByLabelText("Nombre de quien recibe"),
    job = screen.getByLabelText("Puesto de quien recibe");
  const confirm = () => screen.getByRole("button", { name: "Confirmar sin dibujo" });
  expect(confirm().getAttribute("aria-disabled")).toBe("true");
  screen.getByText("Escribe el nombre y el puesto de quien recibe.");
  fireEvent.click(confirm());
  expect(screen.queryByText(/Firmado por/)).toBeNull();
  fireEvent.change(name, { target: { value: "Luz Prado" } });
  expect(confirm().getAttribute("aria-disabled")).toBe("true");
  screen.getByText("Escribe el puesto de quien recibe.");
  fireEvent.change(job, { target: { value: "Encargada" } });
  expect(confirm().hasAttribute("aria-disabled")).toBe(false);
  expect(confirm().classList.contains("ids-button--primary")).toBe(true);
  fireEvent.click(confirm());
  expect(screen.getByRole("status").textContent).toMatch(
    /^Firmado por Luz Prado, Encargada · \d\d:\d\d$/,
  );
  fireEvent.change(name, { target: { value: "Paz Prado" } });
  screen.getByText(/La firma ya no es válida/);
  expect(screen.queryByText(/Firmado por/)).toBeNull();
  fireEvent.click(confirm());
  screen.getByText(/Firmado por Paz Prado, Encargada/);
  fireEvent.change(job, { target: { value: "Supervisora" } });
  screen.getByText(/La firma ya no es válida/);
  expect(screen.queryByText("Guardar firma dibujada")).toBeNull();
});
it("replaces the pad with a receipt and returns focus to a fresh confirmation", () => {
  render(<Receipt />);
  fireEvent.change(screen.getByLabelText("Nombre de quien recibe"), {
    target: { value: "Luz Prado" },
  });
  fireEvent.change(screen.getByLabelText("Puesto de quien recibe"), {
    target: { value: "Encargada" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirmar sin dibujo" }));
  const resign = screen.getByRole("button", { name: "Volver a firmar" });
  expect(document.activeElement).toBe(resign);
  expect(resign.classList.contains("ids-button--secondary")).toBe(true);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("Borrar firma")).toBeNull();
  screen.getByText(/Confirmación sin dibujo/);
  fireEvent.click(resign);
  expect(screen.getByRole("status").textContent).toMatch(/Firma anterior retirada/);
  screen.getByDisplayValue("Luz Prado");
  screen.getByDisplayValue("Encargada");
  screen.getByRole("img", { name: /Dibujo opcional/ });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Confirmar sin dibujo" }));
});
class Speech {
  static last: Speech;
  constructor() {
    Speech.last = this;
  }
  lang = "";
  interimResults = true;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  onerror!: (event: { error: string }) => void;
  onend!: () => void;
  onresult!: (event: { results: { transcript: string }[][]; resultIndex: number }) => void;
  emit(text: string) {
    act(() => this.onresult({ results: [[{ transcript: text }]], resultIndex: 0 }));
  }
}
function Notes({ write = true, limit = 8000 }: { write?: boolean; limit?: number }) {
  const [value, set] = useState("Nota");
  return (
    <>
      <DictationNotice />
      <textarea value={value} onChange={(e) => set(e.target.value)} />
      {write && <DictationButton label="Diagnóstico" value={value} onChange={set} limit={limit} />}
    </>
  );
}
function click() {
  fireEvent.click(screen.getByRole("button"));
}
it("keeps typing available without support, connectivity or microphone permission", () => {
  render(<Notes />);
  click();
  screen.getByText(/no admite dictado/);
  vi.stubGlobal("webkitSpeechRecognition", Speech);
  vi.spyOn(navigator, "onLine", "get").mockReturnValueOnce(false);
  click();
  screen.getByText(/Sin conexión para dictar/);
  click();
  act(() => Speech.last.onerror({ error: "not-allowed" }));
  screen.getByText(/Sin permiso/);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Escrito" } });
  Speech.last.emit("Tardío");
  screen.getByDisplayValue("Escrito");
});
it("starts on demand, stops and appends final speech to the latest typing within the limit", () => {
  const create = vi.fn(function () {
    return new Speech();
  });
  vi.stubGlobal("SpeechRecognition", create);
  render(<Notes limit={14} />);
  expect(create).not.toHaveBeenCalled();
  click();
  const session = Speech.last;
  expect(session.lang).toBe("es-MX");
  expect(session.interimResults).toBe(false);
  expect(session.start).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Nota editada" } });
  click();
  expect(session.stop).toHaveBeenCalledOnce();
  session.emit("lista");
  screen.getByDisplayValue("Nota editada l");
  screen.getByText(/Límite de caracteres/);
  act(() => session.onend());
  session.emit("después");
  screen.getByDisplayValue("Nota editada l");
});
it("aborts on loss of write access, offline or unmount and ignores stale results", () => {
  vi.stubGlobal("SpeechRecognition", Speech);
  const view = render(<Notes />);
  click();
  const initial = Speech.last;
  view.rerender(<Notes write={false} />);
  expect(initial.abort).toHaveBeenCalledOnce();
  view.rerender(<Notes />);
  click();
  initial.emit("tardío");
  screen.getByDisplayValue("Nota");
  act(() => window.dispatchEvent(new Event("offline")));
  expect(Speech.last.abort).toHaveBeenCalledOnce();
  click();
  const last = Speech.last;
  last.emit("nueva");
  screen.getByDisplayValue("Nota nueva");
  view.unmount();
  expect(last.abort).toHaveBeenCalledOnce();
  last.emit("descartado");
});
