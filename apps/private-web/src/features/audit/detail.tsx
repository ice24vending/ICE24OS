"use client";
import { useRouter } from "next/navigation";
import { ButtonLink, Card, DetailLayout, StatusTag, Table } from "@ice24/ui";
import type { AuditEvent } from "@ice24/contracts";
import type { ReactNode } from "react";
import { ServiceState } from "../../components/system-state/service-state";
import { withReturnFocus } from "../navigation/return-focus";
import { auditLocation, auditReturn } from "./filters";
import {
  ACTOR_TYPES,
  ORIGINS,
  actorLabel,
  auditDate,
  entityHref,
  entityLabel,
  fieldLabel,
  operationLabel,
  valueLabel,
} from "./labels";
import { AuditResult, type InitialFailure } from "./viewer";
import { AuditPageContent } from "./page-frame";
import { TechnicalDetails } from "../../components/technical-details";
import { formatOperationalDate } from "../shared/operational-time";
import { timeZoneLabel } from "../profile/model";

type Values = AuditEvent["newValues"];
function Value({ value }: { value: NonNullable<Values>[string] | undefined }) {
  if (value === undefined) return <>Sin registro</>;
  if (value === null) return <>Vacío</>;
  if (typeof value === "boolean") return <>{value ? "Sí" : "No"}</>;
  if (Array.isArray(value))
    return (
      <ul>
        {value.map((item, index) => (
          <li key={index}>{valueLabel(item)}</li>
        ))}
      </ul>
    );
  return <>{typeof value === "string" ? valueLabel(value) : value}</>;
}
/** Names the viewer is already authorized to see; an ID without a known name says so. */
export interface AuditNames {
  readonly account?: string | undefined;
  readonly branch?: string | undefined;
  readonly machine?: string | undefined;
}
const named = (id: string | null, name: string | undefined) =>
  id ? (name ?? "Nombre no disponible") : null;

export function AuditDetail({
  event,
  failure,
  returnTo,
  global = false,
  names = {},
}: {
  event: AuditEvent | null;
  failure: InitialFailure | null;
  returnTo: string;
  global?: boolean;
  names?: AuditNames;
}) {
  const router = useRouter();
  const back = auditReturn(returnTo);
  const href = event && entityHref(event);
  // The global scope reads in UTC; an account reads its event in the event's own zone.
  const zone = global ? "UTC" : (event?.timeZone ?? "UTC");
  const summary: Record<string, ReactNode> = event
    ? {
        "Qué ocurrió": operationLabel(event.operation),
        Quién:
          event.actorName && event.actorType !== "USER"
            ? `${event.actorName} (${ACTOR_TYPES[event.actorType]})`
            : actorLabel(event),
        Cuándo: (
          <time dateTime={event.occurredAt}>
            {formatOperationalDate(event.occurredAt, zone)} ({timeZoneLabel(zone)})
          </time>
        ),
        Origen: ORIGINS[event.origin],
        Resultado: <AuditResult result={event.result} />,
        Registro: href ? (
          <a className="audit-entity-link" href={href}>
            {entityLabel(event.entityType)}
          </a>
        ) : (
          entityLabel(event.entityType)
        ),
        Cuenta: named(event.accountId, names.account),
        Sucursal: named(event.branchId, names.branch),
        Máquina: named(event.machineId, names.machine),
        Motivo: event.reason ?? "No registrado",
      }
    : {};
  const changes = event
    ? [
        ...new Set([
          ...Object.keys(event.previousValues ?? {}),
          ...Object.keys(event.newValues ?? {}),
        ]),
      ].map((field) => ({
        field,
        before: event.previousValues?.[field],
        after: event.newValues?.[field],
      }))
    : [];
  const correlation = event
    ? new URL(
        auditLocation({
          correlationId: event.correlationId,
          ...(global ? { scope: "global" } : {}),
        }),
        "https://ice24.invalid",
      )
    : null;
  correlation?.searchParams.set("origen", back);
  const unavailable = !event && (!failure || failure.kind === "not_found");
  return (
    <AuditPageContent title="Detalle de auditoría" className="audit-detail" breadcrumbs>
      <DetailLayout
        title="Detalle de auditoría"
        backHref={event ? withReturnFocus(back, `audit-${event.id}`) : back}
        backLabel="Volver a auditoría"
        breadcrumbs={[{ label: "Auditoría", href: back }, { label: "Detalle" }]}
        status={
          unavailable ? (
            <ServiceState
              kind="not_found"
              title="Evento no disponible"
              message="No es posible consultar este evento en el contexto actual."
            />
          ) : failure ? (
            <ServiceState
              {...failure}
              onRetry={
                ["error", "offline"].includes(failure.kind) ? () => router.refresh() : undefined
              }
            />
          ) : undefined
        }
        summary={
          event && (
            <div className="audit-stack">
              <Card title="Resumen del evento">
                <dl className="audit-summary">
                  {Object.entries(summary)
                    .filter(([, value]) => value !== null)
                    .map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                </dl>
              </Card>
              <Card title="Cambios registrados">
                <Table
                  caption="Valores antes y después"
                  rows={changes}
                  getRowId={(row) => row.field}
                  columns={[
                    {
                      id: "field",
                      header: "Campo",
                      mobile: "title",
                      cell: (row) => (
                        <>
                          {fieldLabel(row.field)}
                          {JSON.stringify(row.before) !== JSON.stringify(row.after) && (
                            <StatusTag tone="info" icon="sync">
                              Cambió
                            </StatusTag>
                          )}
                        </>
                      ),
                    },
                    { id: "before", header: "Antes", cell: (row) => <Value value={row.before} /> },
                    { id: "after", header: "Después", cell: (row) => <Value value={row.after} /> },
                  ]}
                  empty={<p>Este evento no registra valores.</p>}
                />
              </Card>
              <Card
                title="Conexión"
                description="Datos técnicos de la conexión; no indican una ubicación geográfica."
              >
                <dl className="audit-summary">
                  <div>
                    <dt>Dirección IP</dt>
                    <dd>{event.ipAddress ?? "No capturada"}</dd>
                  </div>
                  {Object.entries(event.deviceSummary ?? {}).map(([key, value]) => (
                    <div key={key}>
                      <dt>{fieldLabel(key)}</dt>
                      <dd>
                        <Value value={value} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
              {correlation && (
                <ButtonLink
                  href={correlation.pathname + correlation.search}
                  icon="search"
                  variant="secondary"
                  className="audit-correlation"
                >
                  Ver todos los eventos de esta correlación
                </ButtonLink>
              )}
              <TechnicalDetails
                items={[
                  { label: "Identificador del evento", value: event.id },
                  { label: "Correlación", value: event.correlationId },
                  { label: "Identificador de entidad", value: event.entityId },
                  { label: "Identificador del actor", value: event.actorUserId },
                  { label: "Sesión", value: event.contextSessionId },
                  { label: "Cuenta", value: event.accountId, fallback: "Global" },
                  { label: "Sucursal", value: event.branchId },
                  { label: "Máquina", value: event.machineId },
                  { label: "Fecha local", value: auditDate(event.occurredAt, event.timeZone) },
                  { label: "Zona horaria", value: event.timeZone },
                  { label: "Fecha UTC", value: event.occurredAt },
                  { label: "Registrado en UTC", value: event.createdAt },
                  { label: "Versión", value: String(event.eventVersion) },
                ]}
              />
            </div>
          )
        }
      />
    </AuditPageContent>
  );
}
