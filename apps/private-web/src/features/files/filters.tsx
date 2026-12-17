import { useState } from "react";
import {
  fileMediaTypeSchema,
  fileStatusSchema,
  fileEntityTypeSchema,
  type FileListFilters,
} from "@ice24/contracts";
import { FilterPanel, FilterTextField, Select } from "@ice24/ui";
import { fileStatusLabels } from "./model";

const types = { "application/pdf": "PDF", "image/jpeg": "Imagen JPG", "image/png": "Imagen PNG" };
const resources = { account: "Cuenta", branch: "Sucursal", machine: "Máquina" };
const labels = { name: "Nombre", mediaType: "Tipo", scope: "Alcance", status: "Estado" };

export function FileFilters({
  value,
  disabled,
  onChange,
}: {
  value: FileListFilters;
  disabled: boolean;
  onChange: (filters: FileListFilters) => void;
}) {
  const [reset, setReset] = useState(0);
  function change(key: keyof FileListFilters, next: string) {
    const filters = { ...value };
    if (!next) delete filters[key];
    else if (key === "name") filters.name = next;
    else if (key === "status") filters.status = fileStatusSchema.parse(next);
    else if (key === "scope") filters.scope = fileEntityTypeSchema.parse(next);
    else filters.mediaType = fileMediaTypeSchema.parse(next);
    onChange(filters);
  }
  const chipValues = {
    name: value.name,
    mediaType: value.mediaType && types[value.mediaType],
    scope: value.scope && resources[value.scope],
    status: value.status && fileStatusLabels[value.status],
  };
  const chips = (Object.keys(chipValues) as (keyof FileListFilters)[])
    .filter((key) => chipValues[key])
    .map((key) => ({
      id: key,
      label: labels[key] + ": " + chipValues[key],
      onRemove: () => change(key, ""),
    }));
  return (
    <FilterPanel
      chips={chips}
      onClear={() => {
        setReset((n) => n + 1);
        onChange({});
      }}
    >
      <FilterTextField
        label="Buscar por nombre"
        disabled={disabled}
        placeholder="Nombre del archivo"
        maxLength={120}
        value={value.name ?? ""}
        resetKey={reset}
        onValueChange={(name) => change("name", name.trim())}
      />
      {(["mediaType", "scope", "status"] as const).map((key) => (
        <Select
          key={key}
          disabled={disabled}
          label={labels[key]}
          value={value[key] ?? ""}
          onChange={(event) => change(key, event.target.value)}
          placeholder="Todos"
          options={Object.entries(
            { mediaType: types, scope: resources, status: fileStatusLabels }[key],
          ).map(([value, label]) => ({ value, label }))}
        />
      ))}
    </FilterPanel>
  );
}
