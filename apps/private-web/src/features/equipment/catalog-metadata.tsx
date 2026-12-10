"use client";

import { useState } from "react";
import { Icon, Select, type IconName } from "@ice24/ui";
import { componentIconSchema, type ComponentIcon } from "@ice24/contracts";

export const COMPONENT_ICONS: Record<ComponentIcon, { label: string; icon: IconName }> = {
  generic: { label: "Genérico", icon: "component" },
  filter: { label: "Filtro", icon: "cartridge" },
  lamp: { label: "Lámpara", icon: "lamp" },
  condenser: { label: "Condensador", icon: "condenser" },
  pump: { label: "Bomba", icon: "pump" },
  valve: { label: "Válvula", icon: "valve" },
  compressor: { label: "Compresor", icon: "compressor" },
  tank: { label: "Depósito", icon: "tank" },
};
export interface CatalogModel {
  id: string;
  name?: string;
  code?: string;
  data?: Record<string, unknown>;
}
export const catalogModelName = (model: CatalogModel) =>
  String(model.data?.name ?? model.name ?? model.code ?? model.id);

export function ComponentIconView({ iconKey }: { iconKey?: unknown }) {
  const key = componentIconSchema.safeParse(iconKey);
  return <Icon name={COMPONENT_ICONS[key.success ? key.data : "generic"].icon} />;
}

export function CatalogMetadataFields({
  data = {},
  models,
}: {
  data?: Record<string, unknown> | undefined;
  models: CatalogModel[];
}) {
  const [icon, setIcon] = useState(String(data.iconKey ?? "generic"));
  const [spare, setSpare] = useState(data.isSparePart === true);
  return (
    <>
      <label>
        Descripción{spare ? "" : " (opcional)"}
        <textarea
          name="description"
          required={spare}
          maxLength={1000}
          defaultValue={String(data.description ?? "")}
        />
      </label>
      <div className="catalog-icon-choice">
        <Select
          label="Ícono"
          name="iconKey"
          value={icon}
          onChange={(event) => setIcon(event.target.value)}
          options={Object.entries(COMPONENT_ICONS).map(([value, item]) => ({
            value,
            label: item.label,
          }))}
        />
        <ComponentIconView iconKey={icon} />
      </div>
      <label className="config-check">
        <input
          name="isSparePart"
          type="checkbox"
          checked={spare}
          onChange={(event) => setSpare(event.target.checked)}
        />
        Disponible como refacción
      </label>
      <fieldset className="catalog-models">
        <legend>Compatibilidad por modelo{spare ? " (elige al menos uno)" : " (opcional)"}</legend>
        <p className="config-hint">Sin modelos seleccionados: compatibilidad sin especificar.</p>
        {models.map((model) => (
          <label className="config-check" key={model.id}>
            <input
              type="checkbox"
              name="compatibleModelIds"
              value={model.id}
              defaultChecked={
                Array.isArray(data.compatibleModelIds) && data.compatibleModelIds.includes(model.id)
              }
            />
            {catalogModelName(model)}
          </label>
        ))}
        {!models.length && <p>No hay modelos disponibles.</p>}
      </fieldset>
      <label>
        Número de parte (opcional)
        <input name="partNumber" maxLength={100} defaultValue={String(data.partNumber ?? "")} />
      </label>
      <label>
        Proveedor (opcional)
        <input name="supplier" maxLength={200} defaultValue={String(data.supplier ?? "")} />
      </label>
    </>
  );
}

export function readCatalogMetadata(form: FormData) {
  const optional = (key: string) => String(form.get(key) ?? "").trim() || undefined;
  return {
    description: optional("description"),
    iconKey: String(form.get("iconKey") ?? "generic"),
    isSparePart: form.has("isSparePart"),
    compatibleModelIds: form.getAll("compatibleModelIds").map(String),
    partNumber: optional("partNumber"),
    supplier: optional("supplier"),
  };
}

export function CatalogMetadataDetails({
  data,
  models = [],
}: {
  data: Record<string, unknown>;
  models?: CatalogModel[];
}) {
  const ids = Array.isArray(data.compatibleModelIds) ? data.compatibleModelIds : [];
  return (
    <div className="catalog-description">
      <p>{String(data.description || "Sin descripción registrada.")}</p>
      {data.isSparePart === true && <p>Refacción</p>}
      <dl className="config-facts">
        <div>
          <dt>Compatibilidad</dt>
          <dd>
            {ids.length
              ? ids
                  .map((id) => {
                    const model = models.find((item) => item.id === id);
                    return model ? catalogModelName(model) : "Modelo no disponible";
                  })
                  .join(", ")
              : "Sin especificar"}
          </dd>
        </div>
        {data.isSparePart === true && (
          <>
            <div>
              <dt>Número de parte</dt>
              <dd>{String(data.partNumber || "Sin registrar")}</dd>
            </div>
            <div>
              <dt>Proveedor</dt>
              <dd>{String(data.supplier || "Sin registrar")}</dd>
            </div>
          </>
        )}
      </dl>
    </div>
  );
}
