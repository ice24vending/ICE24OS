"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  Panel,
  FilterTextField,
  SegmentedControl,
  EmptyState,
  StatusTag,
  Table,
  TextArea,
} from "@ice24/ui";
import type { StatusTone } from "@ice24/ui";

import { TransferDetail } from "./transfer-detail";
import { focusPanelRow } from "../navigation/return-focus-panel";

export interface TransferRow {
  id: string;
  row_version: number;
  folio?: string;
  status?: string;
  machine_id?: string;
  created_at?: string;
  executed_at?: string | null;
  data?: Record<string, unknown>;
}

const STATES: Record<string, [StatusTone, string]> = {
  pending: ["warning", "Pendiente"],
  approved: ["info", "Aprobada"],
  executed: ["success", "Ejecutada"],
  rejected: ["danger", "Rechazada"],
  cancelled: ["nodata", "Cancelada"],
};

export function nextAction(row: TransferRow) {
  if (row.status === "pending") return "Espera la aprobación de ICE24";
  if (row.status === "approved") return "Espera la ejecución de ICE24";
  return "Sin acciones pendientes";
}

const active = (row: TransferRow) => row.status === "pending" || row.status === "approved";

/**
 * Transfers sent by the account (UXD-08). «Cancelar» keeps the previous rules: only pending
 * transfers, only for whoever may manage equipment, and it needs the second factor.
 */
export function TransfersTable({
  rows,
  contextId,
  machineNames,
  canCancel,
  hasMfa,
  cancel,
}: {
  rows: TransferRow[];
  contextId: string;
  machineNames: ReadonlyMap<string, string>;
  canCancel: boolean;
  hasMfa: boolean;
  cancel: (row: TransferRow, reason: string, key: string) => Promise<unknown>;
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!toolbar.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCompact(entry.contentRect.width < 920);
    });
    observer.observe(toolbar.current);
    return () => observer.disconnect();
  }, []);
  const [search, setSearch] = useState(() => window.location.search);
  useEffect(() => {
    const restore = () => setSearch(window.location.search);
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function update(name: string, value: string, push = false) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
    if (push) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
    setSearch(url.search);
  }
  const params = new URLSearchParams(search);
  const history = params.get("envios") === "historial";
  const query = params.get("buscarEnvio") ?? "";
  const term = query.trim().toLocaleLowerCase("es");
  const count = rows.filter(active).length;
  const visible = rows.filter(
    (row) =>
      active(row) !== history &&
      (!term ||
        [row.folio, machineNames.get(row.machine_id ?? "")].some((text) =>
          text?.toLocaleLowerCase("es").includes(term),
        )),
  );
  const folio = params.get("transferencia");
  const selected = rows.find((row) => row.folio === folio);
  const previous = useRef(folio);
  useEffect(() => {
    if (folio === null && previous.current !== null)
      focusPanelRow("envio-" + previous.current, "transfer-search");
    previous.current = folio;
  }, [folio, history]);
  const [target, setTarget] = useState<TransferRow>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const key = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target || pending || !hasMfa || !canCancel || target.status !== "pending") return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    setPending(true);
    setMessage("");
    try {
      await cancel(target, reason, key.current);
      const url = new URL(window.location.href);
      url.searchParams.delete("transferencia");
      url.searchParams.set("envios", "historial");
      window.history.replaceState(null, "", url);
      previous.current = target.folio ?? null;
      setSearch(url.search);
      setTarget(undefined);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No fue posible cancelar.");
    } finally {
      setPending(false);
    }
  }
  function cancelButton(row: TransferRow) {
    return (
      canCancel &&
      row.status === "pending" && (
        <Button
          variant="secondary"
          icon="close"
          disabled={!hasMfa}
          aria-label={`Cancelar transferencia ${row.folio ?? ""}`}
          onClick={() => {
            key.current = crypto.randomUUID();
            setMessage("");
            setTarget(row);
          }}
        >
          Cancelar
        </Button>
      )
    );
  }
  function status(row: TransferRow) {
    const [tone, label] = STATES[row.status ?? ""] ?? ["nodata", "Sin estado"];
    return <StatusTag tone={tone}>{label}</StatusTag>;
  }
  return (
    <>
      <div ref={toolbar} className="transfer-tools">
        <SegmentedControl
          label="Transferencias enviadas por tu cuenta"
          options={[
            { value: "curso", label: `En curso (${count})` },
            { value: "historial", label: `Historial (${rows.length - count})` },
          ]}
          value={history ? "historial" : "curso"}
          onChange={(value) => update("envios", value, true)}
        />
        <FilterTextField
          id="transfer-search"
          label="Buscar por folio o máquina"
          type="search"
          placeholder="Ej. TRF-PN-0001 o Juárez"
          value={query}
          onValueChange={(value) => update("buscarEnvio", value)}
        />
      </div>
      {rows.length >= 200 && (
        <p>
          Se muestran las 200 transferencias más recientes. La búsqueda se limita a estos envíos.
        </p>
      )}
      <Table
        className="transfer-table"
        view={compact ? "bloques" : undefined}
        caption="Transferencias enviadas"
        captionHidden
        rows={visible}
        getRowId={(row) => row.id}
        getRowLabel={(row) => row.folio ?? "Transferencia"}
        getRowLinkId={(row) => "envio-" + row.folio}
        rowLinkLabel="Ver detalle"
        getRowHref={(row) => {
          const next = new URLSearchParams(search);
          next.set("pestana", "transferencias");
          next.set("transferencia", row.folio ?? "");
          return "/account?" + next;
        }}
        onRowLinkClick={(row, event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          )
            return;
          event.preventDefault();
          update("transferencia", row.folio ?? "", true);
        }}
        defaultSort={{ columnId: "created", direction: "descending" }}
        empty={
          <EmptyState
            title={
              term ? "Sin resultados" : history ? "Sin historial" : "Sin transferencias en curso"
            }
            description={
              term
                ? "Prueba con otro folio o nombre de máquina."
                : history
                  ? "Aquí aparecerán las transferencias ejecutadas, rechazadas o canceladas."
                  : "Aquí aparecerán las solicitudes pendientes o aprobadas."
            }
          />
        }
        columns={[
          {
            id: "folio",
            header: "Folio",
            mono: true,
            mobile: "title",
            cell: (row) => row.folio,
            sortValue: (row) => row.folio,
          },
          {
            id: "machine",
            header: "Máquina",
            cell: (row) => machineNames.get(row.machine_id ?? "") ?? "Ya no pertenece a la cuenta",
          },
          {
            id: "destination",
            header: "Destino",
            cell: () => "Otra cuenta",
          },
          {
            id: "status",
            header: "Estado",
            cell: status,
            sortValue: (row) => STATES[row.status ?? ""]?.[1],
          },
          {
            id: "created",
            header: "Solicitada",
            cell: (row) =>
              row.created_at
                ? new Intl.DateTimeFormat("es-MX", {
                    dateStyle: "medium",
                    timeZone: "America/Mexico_City",
                  }).format(new Date(row.created_at))
                : "",
            sortValue: (row) => row.created_at,
          },
          {
            id: "action",
            header: "Siguiente acción",
            cell: nextAction,
          },
        ]}
        rowActions={canCancel && !history ? cancelButton : undefined}
      />
      {folio !== null && !target && (
        <Panel
          mode="tarea"
          open
          title={selected ? "Transferencia " + selected.folio : "No encontrada"}
          closeLabel="Cerrar detalle"
          onClose={() => update("transferencia", "")}
          footer={selected && cancelButton(selected)}
        >
          {selected && (
            <TransferDetail
              key={selected.id}
              row={selected}
              machine={machineNames.get(selected.machine_id ?? "")}
              contextId={contextId}
              state={status(selected)}
              action={nextAction(selected)}
            />
          )}
        </Panel>
      )}
      <Dialog
        open={Boolean(target)}
        onClose={() => !pending && setTarget(undefined)}
        title={`Cancelar transferencia ${target?.folio ?? ""}`}
        description="La máquina se queda en tu cuenta. La cancelación queda registrada en la auditoría."
      >
        <form onSubmit={submit} className="transfer-cancel">
          <TextArea label="Motivo" name="reason" required minLength={10} maxLength={2000} />
          <Checkbox
            name="confirmation"
            required
            label="Confirmo que revisé los datos y deseo cancelar la transferencia"
          />
          {message && (
            <p role="alert" className="transfer-cancel__error">
              {message}
            </p>
          )}
          <div className="account-summary__actions">
            <Button variant="danger" type="submit" loading={pending}>
              Cancelar transferencia
            </Button>
            <Button variant="secondary" onClick={() => setTarget(undefined)} disabled={pending}>
              Volver
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
