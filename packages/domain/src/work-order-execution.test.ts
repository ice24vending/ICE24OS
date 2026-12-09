import { describe, expect, it } from "vitest";
import { assessWorkOrderExecution, validateGuidedExecution } from "./work-order-execution.js";
const definition = {
  checklist: [{ code: "SAFE", label: "Aislar", required: true }],
  fields: [{ code: "hours", label: "Horas", type: "number", required: true }],
  evidenceRules: {
    required: true,
    minimumFiles: 1,
    requirements: [
      { code: "before", label: "Foto antes", type: "before_photo", required: true, minimum: 1 },
      {
        code: "temperature",
        label: "Temperatura",
        type: "reading",
        required: true,
        minimum: 1,
        unit: "°C",
        minimumValue: 0,
        maximumValue: 5,
      },
      { code: "lot", label: "Lote", type: "lot", required: true, minimum: 1 },
      { code: "signature", label: "Firma", type: "signature", required: true, minimum: 1 },
    ],
  },
};
const execution = {
  checklist: ["SAFE"],
  fields: { hours: 3 },
  diagnosis: "Filtro sucio",
  activitiesPerformed: "Cambio de filtro",
  tests: "Caudal verificado",
  recommendation: "Revisar en 30 días",
  result: "conforming",
  followup: "",
  evidence: [
    { type: "photo", requirementCode: "before", fileId: "photo", fileVersionId: "version" },
    { type: "reading", requirementCode: "temperature", value: 2, unit: "°C" },
    { type: "lot", requirementCode: "lot", value: "A1" },
    { type: "signature", requirementCode: "signature", name: "Ana Torres", confirmed: true },
  ],
};
describe("execution requirements frozen on the order", () => {
  it("accepts a complete execution", () =>
    expect(assessWorkOrderExecution(definition, execution).complete).toBe(true));
  it.each(["diagnosis", "activitiesPerformed", "tests", "recommendation"])(
    "blocks missing %s",
    (key) =>
      expect(assessWorkOrderExecution(definition, { ...execution, [key]: "" }).complete).toBe(
        false,
      ),
  );
  it.each(["before", "temperature", "lot", "signature"])("blocks missing evidence %s", (code) =>
    expect(
      assessWorkOrderExecution(definition, {
        ...execution,
        evidence: execution.evidence.filter((e) => e.requirementCode !== code),
      }).complete,
    ).toBe(false),
  );
  it("blocks wrong units, missing steps, duplicate photos and unknown fields", () => {
    expect(assessWorkOrderExecution(definition, { ...execution, checklist: [] }).complete).toBe(
      false,
    );
    expect(
      assessWorkOrderExecution(definition, {
        ...execution,
        fields: { ...execution.fields, injected: true },
      }).complete,
    ).toBe(false);
    expect(
      assessWorkOrderExecution(definition, {
        ...execution,
        evidence: [...execution.evidence, execution.evidence[0]!],
      }).complete,
    ).toBe(false);
    expect(
      assessWorkOrderExecution(definition, {
        ...execution,
        evidence: execution.evidence.map((e) => (e.type === "reading" ? { ...e, unit: "F" } : e)),
      }).complete,
    ).toBe(false);
  });
  it("keeps outliers and requires a nonconforming result with follow-up", () => {
    const outlier = {
      ...execution,
      evidence: execution.evidence.map((e) => (e.type === "reading" ? { ...e, value: 20 } : e)),
    };
    expect(assessWorkOrderExecution(definition, outlier).outOfRange).toEqual(["temperature"]);
    expect(
      assessWorkOrderExecution(definition, { ...outlier, result: "nonconforming" }).complete,
    ).toBe(false);
    expect(
      assessWorkOrderExecution(definition, {
        ...outlier,
        result: "nonconforming",
        followup: "Reemplazar termostato y repetir prueba.",
      }).complete,
    ).toBe(true);
  });
});

describe("UXD-25 guided execution and legacy compatibility", () => {
  const guide = {
    version: 1,
    diagnosis: [{ code: "FOUND", label: "Condición ficticia observada" }],
    activitiesPerformed: [{ code: "DONE", label: "Actividad ficticia realizada" }],
    tests: [
      { code: "TEST", label: "Prueba ficticia realizada" },
      { code: "FAIL", label: "Anomalía ficticia", anomaly: true },
    ],
    recommendation: [{ code: "FOLLOW", label: "Acción particular", requiresExplanation: true }],
    allowNoRecommendation: true,
  };
  const frozen = { ...definition, executionGuide: guide };
  const captured = {
    ...execution,
    diagnosis: "",
    activitiesPerformed: "",
    tests: "",
    recommendation: "",
    guided: {
      version: 1,
      diagnosis: ["FOUND"],
      activitiesPerformed: ["DONE"],
      tests: ["TEST"],
      recommendation: ["__none__"],
    },
  };
  it("accepts explicit choices without redundant narratives, while retaining all legacy evidence requirements", () => {
    expect(assessWorkOrderExecution(frozen, captured).complete).toBe(true);
    expect(assessWorkOrderExecution(frozen, { ...captured, evidence: [] }).complete).toBe(false);
    expect(assessWorkOrderExecution(frozen, { ...captured, checklist: [] }).complete).toBe(false);
    expect(
      assessWorkOrderExecution(frozen, { ...captured, guided: { ...captured.guided, tests: [] } })
        .complete,
    ).toBe(false);
    expect(
      assessWorkOrderExecution(frozen, {
        ...captured,
        tests: "Un texto no sustituye la respuesta guiada",
        guided: { ...captured.guided, tests: [] },
      }).missing,
    ).toContainEqual({
      field: "guided-tests",
      message: "Selecciona una opción en pruebas.",
    });
  });
  it("preserves historical text and mixed conflict sections without inferring choices", () => {
    expect(assessWorkOrderExecution(frozen, execution).complete).toBe(true);
    expect(
      assessWorkOrderExecution(frozen, {
        ...execution,
        guided: { version: 1, diagnosis: ["FOUND"] },
        diagnosis: "",
      }).complete,
    ).toBe(true);
    expect(assessWorkOrderExecution(definition, captured).complete).toBe(false);
  });
  it("validates membership and exclusivity before saving an incomplete draft", () => {
    expect(validateGuidedExecution(frozen, { guided: { version: 1, diagnosis: [] } })).toEqual([]);
    for (const guided of [
      { version: 2, diagnosis: [] },
      { version: 1, diagnosis: ["UNKNOWN"] },
      { version: 1, tests: ["TEST", "TEST"] },
      { version: 1, diagnosis: ["__none__"] },
      { version: 1, recommendation: ["__none__", "FOLLOW"] },
    ])
      expect(validateGuidedExecution(frozen, { guided }).length).toBeGreaterThan(0);
    expect(
      validateGuidedExecution(
        { ...frozen, executionGuide: { ...guide, allowNoRecommendation: false } },
        captured,
      ).length,
    ).toBeGreaterThan(0);
  });
  it("requires explanations for Other and configured choices and follow-up for anomalies", () => {
    const other = { ...captured, guided: { ...captured.guided, diagnosis: ["__other__"] } };
    expect(assessWorkOrderExecution(frozen, other).complete).toBe(false);
    expect(
      assessWorkOrderExecution(frozen, { ...other, diagnosis: "Hallazgo particular ficticio" })
        .complete,
    ).toBe(true);
    const anomaly = { ...captured, guided: { ...captured.guided, tests: ["FAIL"] } };
    expect(assessWorkOrderExecution(frozen, anomaly).missing.map((v) => v.field)).toEqual(
      expect.arrayContaining(["tests", "result", "followup"]),
    );
    expect(
      assessWorkOrderExecution(frozen, {
        ...anomaly,
        tests: "Anomalía ficticia explicada",
        result: "observations",
        followup: "Seguimiento ficticio previsto",
      }).complete,
    ).toBe(true);
    expect(
      assessWorkOrderExecution(frozen, {
        ...captured,
        guided: { ...captured.guided, recommendation: ["FOLLOW"] },
      }).complete,
    ).toBe(false);
  });
});
