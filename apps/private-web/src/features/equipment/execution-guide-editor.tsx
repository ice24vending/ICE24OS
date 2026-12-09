import type { ExecutionGuide, ExecutionGuideOption } from "@ice24/contracts";
import { Button } from "@ice24/ui";

const sections = [
  ["diagnosis", "Diagnóstico"],
  ["activitiesPerformed", "Actividades realizadas"],
  ["tests", "Pruebas"],
  ["recommendation", "Recomendación"],
] as const;

/** Edits only the unpublished copy; publishing uses the existing versioned template command. */
export function ExecutionGuideEditor({
  value,
  onChange,
  disabled,
}: {
  value: ExecutionGuide | undefined;
  onChange: (guide: ExecutionGuide) => void;
  disabled: boolean;
}) {
  if (!value)
    return (
      <Button
        type="button"
        variant="secondary"
        disabled={disabled}
        onClick={() =>
          onChange({
            version: 1,
            diagnosis: [],
            activitiesPerformed: [],
            tests: [],
            recommendation: [],
          })
        }
      >
        Agregar opciones de ejecución
      </Button>
    );
  return (
    <fieldset disabled={disabled} className="execution-guide-editor">
      <legend>Opciones de ejecución de esta nueva versión</legend>
      <p>
        Estas opciones se ofrecerán sin marcar. Las órdenes existentes conservarán su definición.
        «Otro» siempre permite explicar una excepción. Las mediciones y evidencias siguen siendo
        obligatorias según la actividad.
      </p>
      {sections.map(([key, title]) => (
        <fieldset key={key}>
          <legend>{title}</legend>
          {value[key].map((option, index) => {
            const change = (patch: Partial<ExecutionGuideOption>) =>
              onChange({
                ...value,
                [key]: value[key].map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
              });
            return (
              <fieldset key={option.code}>
                <legend>
                  {title} · Opción {index + 1}
                </legend>
                <label>
                  Respuesta ofrecida
                  <input
                    value={option.label}
                    maxLength={200}
                    required
                    onChange={(event) => change({ label: event.target.value })}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!option.requiresExplanation}
                    onChange={(event) => change({ requiresExplanation: event.target.checked })}
                  />{" "}
                  Requiere explicación
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!option.anomaly}
                    onChange={(event) => change({ anomaly: event.target.checked })}
                  />{" "}
                  Es una anomalía: exige explicación, resultado con incidencia y seguimiento
                </label>
                <Button
                  type="button"
                  variant="tertiary"
                  icon="close"
                  onClick={() =>
                    onChange({ ...value, [key]: value[key].filter((_, i) => i !== index) })
                  }
                >
                  Quitar opción {index + 1} de {title}
                </Button>
              </fieldset>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            icon="plus"
            disabled={value[key].length >= 100}
            onClick={() =>
              onChange({
                ...value,
                [key]: [
                  ...value[key],
                  {
                    code: `OPT_${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`,
                    label: "",
                  },
                ],
              })
            }
          >
            Agregar opción de {title}
          </Button>
        </fieldset>
      ))}
      <label>
        <input
          type="checkbox"
          checked={!!value.allowNoRecommendation}
          onChange={(event) => onChange({ ...value, allowNoRecommendation: event.target.checked })}
        />
        Permitir «Sin recomendaciones adicionales»
      </label>
    </fieldset>
  );
}
