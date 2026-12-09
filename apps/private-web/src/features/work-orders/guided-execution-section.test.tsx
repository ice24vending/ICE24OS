// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import type { WorkOrderExecution } from "@ice24/contracts";
import { assessWorkOrderExecution } from "@ice24/domain";
import { demoGuidedExecutionDefinition } from "../../server/demo/work-order-fixtures";
import { GuidedExecutionSection } from "./guided-execution-section";
import { executionSections, executionSectionText } from "./execution-guide";

afterEach(cleanup);
const empty: WorkOrderExecution = {
  checklist: [],
  fields: {},
  diagnosis: "",
  activitiesPerformed: "",
  tests: "",
  recommendation: "",
  evidence: [],
  parts: [],
  result: "conforming",
  followup: "",
};
function Form({ initial }: { initial: WorkOrderExecution }) {
  const [data, setData] = useState(initial);
  return (
    <>
      {executionSections.map(({ key }) => (
        <GuidedExecutionSection
          key={key}
          field={key}
          data={data}
          definition={demoGuidedExecutionDefinition}
          onChange={(patch) => setData({ ...data, ...patch })}
        />
      ))}
      <output aria-label="Registro">{JSON.stringify(data)}</output>
      <output aria-label="Faltantes">
        {JSON.stringify(assessWorkOrderExecution(demoGuidedExecutionDefinition, data).missing)}
      </output>
    </>
  );
}
const recorded = (): WorkOrderExecution =>
  JSON.parse(screen.getByLabelText("Registro").textContent!);
it("requires explicit choices, preserves notes and makes no recommendation exclusive", () => {
  render(
    <Form
      initial={{
        ...empty,
        guided: {
          version: 1,
          diagnosis: [],
          activitiesPerformed: [],
          tests: [],
          recommendation: [],
        },
      }}
    />,
  );
  expect(
    screen.getAllByRole("checkbox").every((element) => !(element as HTMLInputElement).checked),
  ).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: "Sin recomendaciones adicionales" }));
  expect(recorded().guided?.recommendation).toEqual(["__none__"]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Recomendación particular" }));
  fireEvent.change(screen.getByRole("textbox", { name: /^Recomendación/ }), {
    target: { value: "Seguimiento particular" },
  });
  expect(recorded().guided?.recommendation).toEqual(["__other__"]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Sin recomendaciones adicionales" }));
  expect(recorded().guided?.recommendation).toEqual(["__none__"]);
  expect(recorded().recommendation).toBe("Seguimiento particular");
  expect(recorded().parts).toEqual([]);
});
it("does not infer historical choices even when words match an option", () => {
  render(<Form initial={{ ...empty, diagnosis: "Sin obstrucción visible" }} />);
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: /^Diagnóstico/ }), {
    target: { value: "Texto histórico corregido" },
  });
  expect(recorded().guided).toBeUndefined();
  expect(recorded().diagnosis).toBe("Texto histórico corregido");
});
it("keeps legacy and guided sections separate after a conflict and shows frozen labels in history", () => {
  const mixed = {
    ...empty,
    diagnosis: "Texto anterior",
    guided: { version: 1 as const, tests: ["LEAK"] },
    tests: "Fuga observada",
  };
  render(<Form initial={mixed} />);
  expect(screen.queryByRole("checkbox", { name: "Otro diagnóstico" })).toBeNull();
  expect(
    (screen.getByRole("checkbox", { name: "Fuga detectada en la prueba" }) as HTMLInputElement)
      .checked,
  ).toBe(true);
  expect(screen.getByLabelText("Faltantes").textContent).toContain("followup");
  expect(executionSectionText("tests", mixed, demoGuidedExecutionDefinition)).toBe(
    "Fuga detectada en la prueba · Fuga observada",
  );
  expect(executionSectionText("diagnosis", mixed, demoGuidedExecutionDefinition)).toBe(
    "Texto anterior",
  );
});
