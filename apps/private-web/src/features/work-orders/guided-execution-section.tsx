import type { ReactNode } from "react";
import type { WorkOrder, WorkOrderExecution } from "@ice24/contracts";
import { executionSections, type ExecutionSection } from "./execution-guide";

export function GuidedExecutionSection({
  field,
  data,
  definition,
  onChange,
  dictation,
  children,
}: {
  field: ExecutionSection;
  data: WorkOrderExecution;
  definition: WorkOrder["definition"];
  onChange: (patch: Partial<WorkOrderExecution>) => void;
  dictation?: ReactNode;
  children?: ReactNode;
}) {
  const index = executionSections.findIndex((section) => section.key === field);
  const section = executionSections[index]!;
  const guide = definition.executionGuide;
  const selected = data.guided?.[field];
  const guided = guide !== undefined && selected !== undefined;
  const options = guided
    ? [
        ...guide[field],
        { code: "__other__", label: section.other, requiresExplanation: true },
        ...(field === "recommendation" && guide.allowNoRecommendation
          ? [{ code: "__none__", label: "Sin recomendaciones adicionales" }]
          : []),
      ]
    : [];
  const explanationRequired =
    !guided ||
    options.some(
      (option) =>
        selected.includes(option.code) &&
        (option.requiresExplanation || ("anomaly" in option && option.anomaly)),
    );
  return (
    <section className="execution-guided-section" aria-labelledby={`section-${field}`}>
      <h2 id={`section-${field}`}>
        {index + 1}. {section.label}
      </h2>
      <p>{section.help}</p>
      {guided && (
        <div className="execution-options">
          {options.map((option, index) => (
            <label className="execution-check" key={option.code}>
              <input
                type="checkbox"
                id={index === 0 ? `guided-${field}` : undefined}
                aria-label={option.label}
                aria-describedby={
                  "anomaly" in option && option.anomaly
                    ? `${field}-${option.code}-warning`
                    : undefined
                }
                checked={selected.includes(option.code)}
                onChange={(event) => {
                  const values = event.target.checked
                    ? option.code === "__none__"
                      ? [option.code]
                      : [...selected.filter((code) => code !== "__none__"), option.code]
                    : selected.filter((code) => code !== option.code);
                  onChange({ guided: { ...data.guided, version: 1, [field]: values } });
                }}
              />
              <span>
                {option.label}
                {"anomaly" in option && option.anomaly && (
                  <small id={`${field}-${option.code}-warning`}>
                    Requiere explicación y seguimiento
                  </small>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
      <label htmlFor={field}>
        {section.label}
        {explanationRequired ? " *" : " · Detalle adicional (opcional)"}
        <textarea
          id={field}
          value={data[field]}
          maxLength={8000}
          aria-describedby={guided ? `${field}-help` : undefined}
          onChange={(event) => onChange({ [field]: event.target.value })}
        />
      </label>
      {dictation}
      {guided && (
        <p id={`${field}-help`} className="execution-help">
          {explanationRequired
            ? "Explica la excepción o anomalía con al menos 5 caracteres."
            : selected.length
              ? "Las opciones elegidas quedan registradas. Agrega texto sólo si necesitas precisar algo."
              : "Selecciona las respuestas que correspondan. Agrega texto si necesitas precisar algo."}
        </p>
      )}
      {children}
    </section>
  );
}
