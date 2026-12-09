import type { WorkOrder, WorkOrderExecution } from "@ice24/contracts";

export const executionSections = [
  {
    key: "diagnosis",
    label: "Diagnóstico",
    other: "Otro diagnóstico",
    help: "Registra lo que encontraste al revisar el equipo.",
  },
  {
    key: "activitiesPerformed",
    label: "Actividades realizadas",
    other: "Otra actividad",
    help: "Confirma únicamente el trabajo que realizaste.",
  },
  {
    key: "tests",
    label: "Pruebas realizadas",
    other: "Otra prueba",
    help: "Registra las comprobaciones y conserva las lecturas reales con sus unidades.",
  },
  {
    key: "recommendation",
    label: "Recomendación",
    other: "Recomendación particular",
    help: "Indica qué debe hacerse después de esta intervención.",
  },
] as const;
export type ExecutionSection = (typeof executionSections)[number]["key"];

/** Labels always come from the order's frozen definition, never the current template. */
export function executionSectionText(
  field: ExecutionSection,
  data: WorkOrderExecution,
  definition: WorkOrder["definition"],
): string {
  const labels =
    data.guided?.[field]?.map((code) =>
      code === "__other__"
        ? (executionSections.find((section) => section.key === field)?.other ?? "Otro")
        : code === "__none__"
          ? "Sin recomendaciones adicionales"
          : (definition.executionGuide?.[field].find((option) => option.code === code)?.label ??
            code),
    ) ?? [];
  return [...labels, data[field]].filter(Boolean).join(" · ");
}
