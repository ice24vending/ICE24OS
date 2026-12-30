import { useState, useEffect, type ReactNode } from "react";
import { auditPageSchema, type AuditPage } from "@ice24/contracts";
import { auditLocation, auditDetailHref } from "../audit/filters";
import { auditDate, OUTCOMES } from "../audit/labels";
import type { TransferRow } from "./transfers-table";

const operations: Record<string, string> = {
  TRANSFER_REQUESTED: "Solicitud",
  TRANSFER_APPROVED: "Aprobación",
  TRANSFER_EXECUTED: "Ejecución",
  TRANSFER_REJECTED: "Rechazo",
  TRANSFER_CANCELLED: "Cancelación",
};

function TransferHistory({ id, contextId }: { id: string; contextId: string }) {
  const [result, setResult] = useState<AuditPage | string>();
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      const params = new URLSearchParams({ entityId: id, limit: "50" });
      const response = await fetch(`/api/audit?${params}`, {
        headers: { "x-ice24-workspace-context": contextId },
        cache: "no-store",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 403) {
        setResult("No tienes permiso para consultar Auditoría.");
        return;
      }
      if (!response.ok) throw new Error();
      const page = auditPageSchema.parse(await response.json());
      if (!controller.signal.aborted) setResult(page);
    }
    void read().catch(() => {
      if (!controller.signal.aborted) setResult("No se pudo consultar Auditoría.");
    });
    return () => controller.abort();
  }, [id, contextId]);
  if (!result) return <p role="status">Consultando Auditoría…</p>;
  const events =
    typeof result === "string"
      ? []
      : result.items.filter((e) => e.entityId === id && Object.hasOwn(operations, e.operation));
  if (typeof result === "string" || !events.length)
    return (
      <p role="status">
        {typeof result === "string" ? result : "No hay eventos visibles en Auditoría."} Solo se
        muestran los datos de la transferencia.
      </p>
    );
  const origin = auditLocation({ entityId: id });
  return (
    <>
      <ol className="transfer-events">
        {events.map((event) => (
          <li key={event.id}>
            <a href={auditDetailHref(event.id, origin, false)}>{operations[event.operation]}</a> ·{" "}
            {OUTCOMES[event.result]}
            <br />
            <time dateTime={event.occurredAt}>
              {auditDate(event.occurredAt, result.timeZone ?? event.timeZone)}
            </time>
            {event.reason && <p>{event.reason}</p>}
          </li>
        ))}
      </ol>
      {result.page.hasMore && <a href={origin}>Ver más en Auditoría</a>}
    </>
  );
}

export function TransferDetail({
  row,
  machine,
  contextId,
  state,
  action,
}: {
  row: TransferRow;
  machine: string | undefined;
  contextId: string;
  state: ReactNode;
  action: string;
}) {
  const commercial = row.data?.commercialDataTransfer;
  const fields: Record<string, ReactNode> = {
    Máquina:
      machine && row.machine_id ? (
        <a href={`/machines/${encodeURIComponent(row.machine_id)}`}>{machine}</a>
      ) : (
        "Ya no pertenece a la cuenta"
      ),
    Origen: "Tu cuenta",
    Destino: "Otra cuenta",
    Estado: state,
    Solicitud: row.created_at ? auditDate(row.created_at, "America/Mexico_City") : "Sin fecha",
    ...(row.executed_at ? { Ejecución: auditDate(row.executed_at, "America/Mexico_City") } : {}),
    Motivo: String(row.data?.reason ?? "No registrado"),
    "Transferencia de datos comerciales solicitada":
      commercial && typeof commercial === "object"
        ? Object.values(commercial).includes(true)
          ? "Sí"
          : "No"
        : "Sin información",
    "Siguiente acción": action,
  };
  return (
    <div className="transfer-detail">
      <dl>
        {Object.entries(fields).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Historial de la transferencia</h3>
      <TransferHistory id={row.id} contextId={contextId} />
    </div>
  );
}
