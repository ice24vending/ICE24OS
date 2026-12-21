import type { ExecutionGuide } from "@ice24/contracts";
import { demoIds } from "./fixtures";

export const demoOrderDefinition = {
  code: "MNT-1",
  name: "Revisar filtro de agua",
  category: "maintenance" as const,
  triggerType: "time" as const,
  frequencyDays: 30,
  triggerDescription: "",
  responsibleRole: "TC",
  checklist: [
    { code: "ISOLATE", label: "Desconectar la alimentación", required: true },
    { code: "FILTER", label: "Inspeccionar el filtro y registrar su condición", required: true },
  ],
  fields: [],
  evidenceRules: { required: true, minimumFiles: 2 },
  escalationRules: { afterHours: 24, notifyRole: "OW" },
  criticality: "high" as const,
  procedure:
    "Aislar el equipo, verificar ausencia de energía y revisar el filtro siguiendo el procedimiento técnico de esta versión.",
  plannedParts: [{ code: "FILTER", name: "Filtro de agua", quantity: 1, unit: "pieza" }],
};

// One existing completed order in the default Polar dataset. Never match by folio alone.
export const sanitation = {
  orderId: demoIds.job(2014),
  machineId: demoIds.machine(2),
  recordId: "sanitizacion-015",
  definition: {
    ...demoOrderDefinition,
    code: "SAN-15",
    name: "Sanitización del depósito de hielo",
    category: "sanitation" as const,
    frequencyDays: 4,
    checklist: [
      { code: "CLEAN", label: "Limpieza y sanitización del depósito", required: true },
      { code: "CHECK", label: "Inspección visual final", required: true },
    ],
    procedure: "Ejemplo con datos ficticios. Consulta la evidencia en la bitácora sanitaria.",
    plannedParts: [],
  },
};

/** UXD-25 fictitious choices; no real technical catalog or safety limits are supplied here. */
export const demoExecutionGuide: ExecutionGuide = {
  version: 1,
  diagnosis: [
    { code: "CLEAR", label: "Sin obstrucción visible" },
    { code: "BLOCKED", label: "Obstrucción observada", requiresExplanation: true, anomaly: true },
  ],
  activitiesPerformed: [
    { code: "INSPECT", label: "Inspección visual realizada" },
    { code: "CLEAN", label: "Limpieza realizada" },
  ],
  tests: [
    { code: "FLOW", label: "Comprobación de flujo realizada" },
    {
      code: "LEAK",
      label: "Fuga detectada en la prueba",
      requiresExplanation: true,
      anomaly: true,
    },
  ],
  recommendation: [{ code: "FOLLOW", label: "Programar revisión de seguimiento" }],
  allowNoRecommendation: true,
};
export const demoExecutionDefinition = {
  ...demoOrderDefinition,
  evidenceRules: {
    required: true,
    minimumFiles: 2,
    requirements: [
      {
        code: "before",
        label: "Foto antes",
        type: "before_photo" as const,
        required: true,
        minimum: 1,
      },
      {
        code: "after",
        label: "Foto después",
        type: "after_photo" as const,
        required: true,
        minimum: 1,
      },
      {
        code: "temperature",
        label: "Temperatura de salida",
        type: "reading" as const,
        required: true,
        minimum: 1,
        unit: "°C",
        minimumValue: 0,
        maximumValue: 5,
      },
      { code: "lot", label: "Lote del filtro", type: "lot" as const, required: true, minimum: 1 },
      {
        code: "signature",
        label: "Nombre de quien confirma",
        type: "signature" as const,
        required: true,
        minimum: 1,
      },
    ],
  },
};

export const demoGuidedExecutionDefinition = {
  ...demoExecutionDefinition,
  name: "Revisión guiada del filtro · ejemplo ficticio",
  executionGuide: demoExecutionGuide,
};
