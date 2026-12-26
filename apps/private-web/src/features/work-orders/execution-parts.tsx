import { useLayoutEffect, useRef } from "react";
import type { WorkOrderExecution, WorkOrderExecutionDetail } from "@ice24/contracts";
import { Button, Checkbox, Select, TextField } from "@ice24/ui";

type Parts = WorkOrderExecution["parts"];

export function ExecutionParts({
  parts,
  catalog,
  onChange,
  note,
  disabled,
  offline,
}: {
  parts: Parts;
  catalog: WorkOrderExecutionDetail["partCatalog"];
  onChange: (parts: Parts) => void;
  note: string | undefined;
  disabled: boolean;
  offline: boolean;
}) {
  const added = useRef(false);
  const lastSelect = useRef<HTMLSelectElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (added.current) {
      added.current = false;
      lastSelect.current?.focus();
    }
  }, [parts.length]);

  const byId = new Map(catalog?.map((entry) => [entry.id, entry]));
  const groups = [true, false].map((onMachine) => ({
    label: onMachine ? "Ya está en esta máquina" : "Otros compatibles",
    options: (catalog ?? [])
      .filter((entry) => !!entry.onMachine === onMachine)
      .map((entry) => ({
        value: entry.id,
        label: `${entry.name} · ${entry.code} · ${entry.scope === "OFFICIAL" ? "Oficial" : "Propio"}`,
      })),
  }));
  return (
    <section>
      <h2>Refacciones utilizadas</h2>
      {parts.map((part, index) => {
        const number = index + 1;
        const linked = !!part.componentCatalogId;
        const missing = part.componentCatalogId && !byId.has(part.componentCatalogId);
        const update = (patch: Partial<Parts[number]>) =>
          onChange(parts.map((old, i) => (i === index ? { ...old, ...patch } : old)));
        return (
          <section key={index} className="execution-part" aria-label={`Refacción ${number}`}>
            <header>
              <h3>Refacción {number}</h3>
              <Button
                icon="close"
                variant="tertiary"
                aria-label={`Quitar refacción ${number}`}
                onClick={() => {
                  addButton.current?.focus();
                  onChange(parts.filter((_, i) => i !== index));
                }}
              >
                Quitar
              </Button>
            </header>
            <Select
              ref={index === parts.length - 1 ? lastSelect : undefined}
              label="Componente del catálogo"
              value={part.componentCatalogId ?? ""}
              optionsAfterGroups
              groups={groups}
              options={[
                ...(missing
                  ? [
                      {
                        value: part.componentCatalogId!,
                        label: `${part.name} · No disponible`,
                        disabled: true,
                      },
                    ]
                  : []),
                { value: "", label: "Otra pieza (no está en el catálogo)" },
              ]}
              onChange={(event) => {
                const component = byId.get(event.target.value);
                update({
                  componentCatalogId: component?.id,
                  code: component?.code.slice(0, 80) ?? "",
                  name: component?.name.slice(0, 160) ?? "",
                  installed: false,
                });
              }}
            />
            <div className="execution-part-identity">
              <TextField
                label="Código"
                value={part.code}
                maxLength={80}
                placeholder="Ej. FILTRO-10"
                readOnly={linked}
                onChange={(event) => update({ code: event.target.value })}
              />
              <TextField
                label="Nombre"
                value={part.name}
                maxLength={160}
                placeholder="Ej. Filtro de agua"
                readOnly={linked}
                onChange={(event) => update({ name: event.target.value })}
              />
            </div>
            <div className="execution-part-usage">
              <TextField
                label="Cantidad"
                type="number"
                min={0.001}
                step="any"
                value={part.quantity || ""}
                onChange={(event) => update({ quantity: Number(event.target.value) })}
              />
              <TextField
                label="Unidad"
                value={part.unit}
                maxLength={40}
                placeholder="Ej. pieza"
                onChange={(event) => update({ unit: event.target.value })}
              />
              <TextField
                label="Lote"
                value={part.lot}
                maxLength={160}
                placeholder="Ej. UV-26-04"
                onChange={(event) => update({ lot: event.target.value })}
              />
            </div>
            <Checkbox
              label="Se instaló en el equipo"
              checked={!!part.installed}
              disabled={disabled || !linked}
              onChange={(event) => update({ installed: event.target.checked })}
              help={
                linked
                  ? undefined
                  : offline && !catalog
                    ? "Esta descarga no incluye el catálogo. Puedes registrar el consumo sin vincular."
                    : "Vincula un componente del catálogo para marcar la instalación."
              }
            />
          </section>
        );
      })}
      <Button
        ref={addButton}
        variant="secondary"
        icon="plus"
        disabled={parts.length >= 100}
        onClick={() => {
          added.current = true;
          onChange([...parts, { code: "", name: "", quantity: 1, unit: "pieza", lot: "" }]);
        }}
      >
        Agregar refacción
      </Button>
      {note && <p className="execution-help">{note}</p>}
    </section>
  );
}
