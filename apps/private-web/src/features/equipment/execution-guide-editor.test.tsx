// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { executionGuideSchema, type ExecutionGuide } from "@ice24/contracts";
import { ExecutionGuideEditor } from "./execution-guide-editor";

afterEach(cleanup);
it("authors a strict definition without selected work and keeps stable option codes while editing", () => {
  function Editor() {
    const [value, setValue] = useState<ExecutionGuide>();
    return (
      <>
        <ExecutionGuideEditor value={value} onChange={setValue} disabled={false} />
        <output aria-label="Definición">{JSON.stringify(value)}</output>
      </>
    );
  }
  render(<Editor />);
  fireEvent.click(screen.getByRole("button", { name: "Agregar opciones de ejecución" }));
  fireEvent.click(screen.getByRole("button", { name: "Agregar opción de Diagnóstico" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Respuesta ofrecida" }), {
    target: { value: "Falla observada" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /Es una anomalía/ }));
  const read = () =>
    executionGuideSchema.parse(JSON.parse(screen.getByLabelText("Definición").textContent!));
  const code = read().diagnosis[0]!.code;
  fireEvent.change(screen.getByRole("textbox", { name: "Respuesta ofrecida" }), {
    target: { value: "Fuga observada" },
  });
  expect(read().diagnosis).toEqual([{ code, label: "Fuga observada", anomaly: true }]);
  expect(read().activitiesPerformed).toEqual([]);
  expect(read().allowNoRecommendation).toBeUndefined();
  fireEvent.click(screen.getByRole("checkbox", { name: /Permitir/ }));
  expect(read().allowNoRecommendation).toBe(true);
});
