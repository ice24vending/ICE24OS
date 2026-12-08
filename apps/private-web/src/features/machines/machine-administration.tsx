"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, ButtonLink, Card, LiveRegion } from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { toFailure, type Failure } from "../../components/system-state/failure";
import { useAccountAccess } from "../account-shell/access-provider";
import { useUnsavedChanges } from "../context/unsaved-changes";
import { ConfirmDialog } from "../equipment/configuration-ui";
import type { EquipmentClient } from "../equipment/configuration-client";
import type { MachineDetail, MachineTransfer } from "./detail-model";

const TITLES = {
  retire: "Retiro definitivo",
  transfer: "Transferencia a otra cuenta",
};
/** The opener names the action; the dialog that follows confirms it. */
const OPENERS = { retire: "Retirar máquina", transfer: "Transferir máquina" };
type Action = keyof typeof TITLES;
/** Definitive retirement and transfer, apart from «Editar», each with its confirmation (UXD-22). */
export function MachineSensitiveActions({
  machine,
  transfers,
  canManage,
  disabled,
  hasMfa,
  client,
  refresh,
}: {
  machine: MachineDetail;
  transfers: MachineTransfer[];
  canManage: boolean;
  disabled: boolean;
  hasMfa: boolean;
  client: EquipmentClient;
  refresh: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Action>();
  const [message, setMessage] = useState("");
  const openers = useRef(new Map<Action, HTMLButtonElement>());
  const pending = transfers.filter((row) => ["pending", "approved"].includes(row.status));
  const values: Record<Action, string> = {
    retire:
      machine.operational_status === "retired"
        ? "Retirada definitivamente"
        : "Sin retiro definitivo",
    transfer: pending.length
      ? pending
          .map((row) => `${row.folio} · ${row.status === "approved" ? "Aprobada" : "Pendiente"}`)
          .join(", ")
      : "Sin solicitudes en curso",
  };
  function close(action: Action) {
    setEditing(undefined);
    openers.current.get(action)?.focus();
  }
  return (
    <Card title="Acciones delicadas">
      {canManage && !hasMfa && (
        <p>
          Estas acciones requieren verificar tu segundo factor.{" "}
          <ButtonLink href="/access/mfa" variant="tertiary">
            Verificar segundo factor
          </ButtonLink>
        </p>
      )}
      <div className="machine-detail__administration">
        {(Object.keys(TITLES) as Action[]).map((action) => {
          const blocked = disabled || !hasMfa || (action === "transfer" && pending.length > 0);
          return (
            <section key={action} aria-label={TITLES[action]} className="machine-detail__admin-row">
              <div className="machine-detail__row-heading">
                <div>
                  <h3>{TITLES[action]}</h3>
                  <p>{values[action]}</p>
                </div>
                {canManage && (
                  <Button
                    ref={(node) => {
                      if (node) openers.current.set(action, node);
                      else openers.current.delete(action);
                    }}
                    variant="secondary"
                    disabled={blocked}
                    onClick={() => {
                      setMessage("");
                      setEditing(action);
                    }}
                  >
                    {OPENERS[action]}
                  </Button>
                )}
              </div>
              {editing === action && (
                <AdministrationForm
                  key={`${action}:${machine.row_version}`}
                  action={action}
                  machine={machine}
                  disabled={blocked}
                  client={client}
                  onCancel={() => close(action)}
                  onSaved={async () => {
                    await refresh();
                    setMessage("Cambio guardado.");
                    close(action);
                  }}
                />
              )}
            </section>
          );
        })}
      </div>
      <LiveRegion>{message}</LiveRegion>
    </Card>
  );
}

function AdministrationForm({
  action,
  machine,
  disabled,
  client,
  onCancel,
  onSaved,
}: {
  action: Action;
  machine: MachineDetail;
  disabled: boolean;
  client: EquipmentClient;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const [confirmation, setConfirmation] = useState<{
    body: Record<string, unknown>;
    key: string;
  }>();
  const last = useRef({ serialized: "", key: "" });
  const { markReadOnly } = useAccountAccess();
  useUnsavedChanges(dirty);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input,select,textarea")?.focus();
  }, []);
  async function save(body: Record<string, unknown>, key: string) {
    if (disabled || pending) return;
    setPending(true);
    setFailure(undefined);
    try {
      await client.send(
        action === "transfer" ? "machine-transfers" : `machines/${machine.id}/retire`,
        body,
        { version: machine.row_version, key },
      );
      setDirty(false);
      setConfirmation(undefined);
      await onSaved();
    } catch (error) {
      const next = toFailure(error, "No fue posible guardar el cambio.");
      if (next.kind === "read_only") markReadOnly();
      setFailure(next);
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || pending) return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    let body: Record<string, unknown> = {
      reason: text("reason"),
      confirmation: data.has("confirmation"),
    };
    if (action === "transfer")
      body = {
        ...body,
        machineId: machine.id,
        toAccountId: text("toAccountId"),
        toBranchId: text("toBranchId"),
        commercialDataTransfer: { sales: false, customers: false, recharges: false, orders: false },
        authorizationFileIds: [],
      };
    const serialized = JSON.stringify(body);
    if (last.current.serialized !== serialized)
      last.current = { serialized, key: crypto.randomUUID() };
    setConfirmation({ body, key: last.current.key });
  }
  return (
    <>
      <form
        ref={ref}
        onSubmit={submit}
        onInput={() => setDirty(true)}
        className="machine-detail__form"
        aria-label={TITLES[action]}
      >
        <fieldset disabled={disabled || pending}>
          <legend>{TITLES[action]}</legend>
          {action === "transfer" && (
            <>
              <label>
                Cuenta destino
                <input name="toAccountId" required />
              </label>
              <label>
                Sucursal destino
                <input name="toBranchId" required />
              </label>
            </>
          )}
          <label>
            Motivo del cambio
            <textarea name="reason" required minLength={10} maxLength={2000} />
          </label>
          <label className="config-check">
            <input type="checkbox" name="confirmation" required />
            Confirmo que revisé los datos y deseo aplicar este cambio
          </label>
          <div className="config-actions">
            <Button variant="primary" type="submit">
              {pending ? "Guardando…" : "Continuar"}
            </Button>
            <Button
              variant="tertiary"
              type="button"
              onClick={() => {
                setDirty(false);
                onCancel();
              }}
            >
              Cancelar
            </Button>
          </div>
        </fieldset>
        {failure && <ServiceState {...failure} />}
      </form>
      {confirmation && (
        <ConfirmDialog
          title={action === "retire" ? "Confirmar retiro definitivo" : "Confirmar transferencia"}
          acknowledgement={
            action === "retire"
              ? "Entiendo que el retiro es definitivo"
              : "Confirmo la cuenta y la sucursal de destino"
          }
          confirmLabel={action === "retire" ? "Retirar máquina" : "Solicitar transferencia"}
          onConfirm={() => {
            const value = confirmation;
            setConfirmation(undefined);
            void save(value.body, value.key);
          }}
          onCancel={() => setConfirmation(undefined)}
        >
          <p>
            {machine.data.internalName} · {machine.machine_code}
          </p>
          <p>
            {action === "retire"
              ? "La máquina dejará de operar. Se cancelarán las actividades futuras y las transferencias pendientes; el historial se conserva."
              : "Se solicitará transferir la máquina a otra cuenta. La solicitud requiere aprobación; el historial técnico se conserva."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
