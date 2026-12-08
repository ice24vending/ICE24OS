"use client";
import { useId, useState, type RefObject } from "react";
import { Button } from "@ice24/ui";

export function FilePicker({
  inputRef,
  accept,
  disabled,
  describedBy,
  photo = false,
  label,
  name: fieldName,
  file,
  onFile,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  accept?: string | undefined;
  disabled: boolean;
  describedBy?: string | undefined;
  photo?: boolean;
  /** Visible label; defaults to the Archivos wording. */
  label?: string | undefined;
  /** Form field name, for forms that read the file with FormData. */
  name?: string | undefined;
  /** File already chosen: a closed and reopened panel keeps showing it. */
  file?: File | null | undefined;
  onFile?: ((file: File | null) => void) | undefined;
}) {
  const id = useId();
  const [name, setName] = useState(file?.name ?? "");
  return (
    <div className="file-picker">
      <label htmlFor={id}>{label ?? (photo ? "Foto de la máquina" : "Archivo a subir")}</label>
      <input
        id={id}
        ref={inputRef}
        name={fieldName}
        type="file"
        className="ids-visually-hidden"
        tabIndex={-1}
        accept={accept}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => {
          const chosen = event.target.files?.[0] ?? null;
          setName(chosen?.name ?? "");
          onFile?.(chosen);
        }}
      />
      <Button
        type="button"
        variant="secondary"
        icon="upload"
        disabled={disabled}
        aria-describedby={`${id}-name${describedBy ? ` ${describedBy}` : ""}`}
        onClick={() => inputRef.current?.click()}
      >
        {photo ? "Seleccionar foto" : "Seleccionar archivo"}
      </Button>
      <p id={`${id}-name`} className="file-hint">
        {name || (photo ? "Ninguna foto seleccionada" : "Ningún archivo seleccionado")}
      </p>
    </div>
  );
}
