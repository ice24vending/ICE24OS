"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink, Card } from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { toFailure, type Failure } from "../../components/system-state/failure";
import { useAccountAccess } from "../account-shell/access-provider";
import { useUnsavedChanges } from "../context/unsaved-changes";
import type { EquipmentClient } from "../equipment/configuration-client";
import { formatCivilDate } from "../shared/operational-time";
import { OPERATION } from "./model";
import type { MachineBranch, MachineDetail } from "./detail-model";

interface EditorProps {
  machine: MachineDetail;
  branches: MachineBranch[];
  disabled: boolean;
  hasMfa: boolean;
  client: EquipmentClient;
  refresh: () => Promise<void>;
}
type Field = "internalName" | "commercialBrand" | "status" | "toBranchId";

/** General data with one «Editar» for name, brand, status and branch (UXD-22). */
export function MachineGeneralData({ canManage, ...props }: EditorProps & { canManage: boolean }) {
  const { machine, disabled, refresh } = props;
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const restoreFocus = useRef(false);
  function close() {
    restoreFocus.current = true;
    setEditing(false);
  }
  const state = machine.operational_status && OPERATION[machine.operational_status].label;
  return (
    <Card
      title="Datos generales"
      actions={
        canManage &&
        !editing && (
          <Button
            ref={(node) => {
              if (!node || !restoreFocus.current) return;
              restoreFocus.current = false;
              node.focus();
            }}
            variant="secondary"
            icon="edit"
            disabled={disabled}
            aria-label="Editar máquina"
            onClick={() => {
              setMessage("");
              setEditing(true);
            }}
          >
            Editar
          </Button>
        )
      }
    >
      {editing ? (
        <MachineEditForm
          {...props}
          onCancel={close}
          onSaved={async () => {
            // The change is stored: a failed reload must not read as a failed save.
            const stale = await refresh().then(
              () => false,
              () => true,
            );
            setMessage(
              stale
                ? "Cambios guardados. No fue posible actualizar la ficha; recarga la página."
                : "Cambios guardados.",
            );
            close();
          }}
        />
      ) : (
        <dl className="machine-detail__facts">
          {[
            ["Nombre", machine.data.internalName || machine.machine_code],
            ["Marca", machine.data.commercialBrand],
            [
              "Estado operativo",
              [state, machine.conditionDates?.operational.reason].filter(Boolean).join(" · "),
            ],
            ["Sucursal", machine.branchName],
            ["Modelo", machine.modelName],
            ["Número de serie", machine.data.serialNumber],
            ["Instalación", formatCivilDate(machine.installed_at)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "Sin registro"}</dd>
            </div>
          ))}
        </dl>
      )}
      <p role="status" className="config-status">
        {message}
      </p>
    </Card>
  );
}

function MachineEditForm({
  machine,
  branches,
  disabled,
  hasMfa,
  client,
  refresh,
  onCancel,
  onSaved,
}: EditorProps & { onCancel: () => void; onSaved: () => Promise<void> }) {
  const hint = useId();
  const ref = useRef<HTMLFormElement>(null);
  // Only what the person touched: after a conflict the rest follows the reloaded record.
  const [draft, setDraft] = useState<Partial<Record<Field, string>>>({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const [reloaded, setReloaded] = useState(false);
  const last = useRef({ serialized: "", key: "" });
  const { markReadOnly } = useAccountAccess();

  const current: Record<Field, string> = {
    internalName: machine.data.internalName ?? "",
    commercialBrand: machine.data.commercialBrand ?? "",
    status: machine.operational_status ?? "",
    toBranchId: machine.branch_id,
  };
  const options: Record<"status" | "toBranchId", [string, string][]> = {
    status: Object.entries(OPERATION)
      .filter(([state]) => state !== "retired")
      .map(([state, look]) => [state, look.label]),
    toBranchId: branches
      .filter((row) => row.status === "active" || row.id === machine.branch_id)
      .map((row) => [row.id, row.data.name]),
  };
  // The recorded value is always listed, even without a record or outside the person's branches.
  if (!options.status.some(([value]) => value === current.status))
    options.status.unshift([current.status, "Sin registro"]);
  if (!options.toBranchId.some(([value]) => value === current.toBranchId))
    options.toBranchId.unshift([current.toBranchId, machine.branchName || "Sucursal actual"]);
  const values = { ...current, ...draft };
  // A branch archived meanwhile is no longer a choice.
  if (!options.toBranchId.some(([value]) => value === values.toBranchId))
    values.toBranchId = current.toBranchId;
  const changes = Object.fromEntries(
    (Object.keys(current) as Field[])
      .map((field) => [field, values[field].trim()] as const)
      .filter(([field, value]) => value !== current[field].trim()),
  ) as Partial<Record<Field, string>>;
  const dirty = Object.keys(changes).length > 0;
  const sensitive = "status" in changes || "toBranchId" in changes;
  useUnsavedChanges(dirty);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || pending || !dirty) return;
    const data = new FormData(event.currentTarget);
    const body = {
      ...changes,
      ...(sensitive
        ? {
            reason: String(data.get("reason") ?? "").trim(),
            confirmation: data.has("confirmation"),
          }
        : {}),
    };
    // Same input and version, same key: a retry after a lost answer never applies twice.
    const serialized = JSON.stringify([body, machine.row_version]);
    if (last.current.serialized !== serialized)
      last.current = { serialized, key: crypto.randomUUID() };
    setPending(true);
    setFailure(undefined);
    try {
      await client.send(`machines/${machine.id}`, body, {
        method: "PATCH",
        version: machine.row_version,
        key: last.current.key,
      });
      await onSaved();
    } catch (error) {
      const next = toFailure(error, "No fue posible guardar los cambios.");
      if (next.kind === "read_only") markReadOnly();
      setFailure(next);
    } finally {
      setPending(false);
    }
  }
  async function reload() {
    setPending(true);
    try {
      await refresh();
      setFailure(undefined);
      setReloaded(true);
    } catch (error) {
      // Still on the old version: keep the conflict so «Actualizar datos» stays available.
      setFailure({
        ...toFailure(error, "No fue posible actualizar los datos."),
        kind: "conflict",
      });
    } finally {
      setPending(false);
    }
  }
  const control = (field: Field) => ({
    name: field,
    value: values[field],
    "aria-describedby": reloaded && field in changes ? `${hint}-${field}` : undefined,
    onChange: (event: { target: { value: string } }) =>
      setDraft({ ...draft, [field]: event.target.value }),
  });
  // After a conflict, each edited field says what is stored now.
  const stored = (field: Field) =>
    reloaded &&
    field in changes && (
      <p id={`${hint}-${field}`} className="config-hint">
        Valor guardado:{" "}
        {(field === "status" || field === "toBranchId"
          ? options[field].find(([value]) => value === current[field])?.[1]
          : current[field]) || "Sin registro"}
      </p>
    );
  const choices = (field: "status" | "toBranchId") =>
    options[field].map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ));
  return (
    <form
      ref={ref}
      onSubmit={(event) => void submit(event)}
      className="machine-detail__form"
      aria-label="Editar máquina"
    >
      <fieldset disabled={disabled || pending}>
        <label>
          Nombre
          <input
            {...control("internalName")}
            required={Boolean(current.internalName)}
            pattern=".*\S.*"
            maxLength={200}
          />
        </label>
        {stored("internalName")}
        <label>
          Marca
          <input {...control("commercialBrand")} maxLength={200} />
        </label>
        {stored("commercialBrand")}
        <label>
          Estado operativo
          <select {...control("status")}>{choices("status")}</select>
        </label>
        {stored("status")}
        <label>
          Sucursal
          <select {...control("toBranchId")} disabled={!hasMfa}>
            {choices("toBranchId")}
          </select>
        </label>
        {stored("toBranchId")}
        {!hasMfa && (
          <p className="config-hint">
            Cambiar de sucursal requiere verificar tu segundo factor.{" "}
            <ButtonLink href="/access/mfa" variant="tertiary">
              Verificar segundo factor
            </ButtonLink>
          </p>
        )}
        {sensitive && (
          <>
            <label>
              Motivo del cambio
              <textarea name="reason" required minLength={10} maxLength={2000} />
            </label>
            <label className="config-check">
              <input type="checkbox" name="confirmation" required />
              Confirmo que revisé los datos y deseo aplicar este cambio
            </label>
          </>
        )}
      </fieldset>
      {failure && (
        <ServiceState
          {...failure}
          {...(failure.kind === "conflict"
            ? { onRetry: () => void reload(), retrying: pending, retryLabel: "Actualizar datos" }
            : {})}
        />
      )}
      <p role="status" className="config-status">
        {reloaded && !failure ? "Datos actualizados. Revisa tus cambios y guárdalos de nuevo." : ""}
      </p>
      <div className="config-actions">
        <Button
          variant="primary"
          type="submit"
          icon="save"
          disabled={disabled || pending || !dirty}
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </Button>
        <Button variant="tertiary" type="button" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
