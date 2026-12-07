"use client";
import { useState } from "react";
import type { MachineAttention } from "@ice24/contracts";
import { Button, ButtonLink, Card, EmptyState, StatusTag } from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { SECTION_PARAM } from "../machines/detail-model";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { formatOperationalDate } from "../shared/operational-time";

/** Machines shown per group before «Ver las N máquinas». */
const GROUP_ROWS = 4;

/** Each machine appears once: overdue work or an urgent ticket outranks what is about to expire. */
export function attentionGroups(rows: readonly MachineAttention[]) {
  const urgent = (row: MachineAttention) => Boolean(row.overdue || row.urgentTickets);
  return {
    urgent: rows.filter(urgent),
    upcoming: rows.filter((row) => !urgent(row) && row.upcoming),
  };
}
const day = (value: string | null, zone: string) =>
  value ? formatOperationalDate(value, zone, { dateOnly: true }) : "";
export function attentionCauses(row: MachineAttention): string[] {
  const { overdue, upcoming, urgentTickets: tickets } = row;
  return [
    ...(overdue
      ? [
          overdue === 1
            ? `1 actividad vencida el ${day(row.overdueSince, row.timezone)}`
            : `${overdue} actividades vencidas, la primera el ${day(row.overdueSince, row.timezone)}`,
        ]
      : []),
    ...(tickets
      ? [`${tickets} ${tickets === 1 ? "ticket" : "tickets"} de prioridad alta o crítica`]
      : []),
    ...(upcoming
      ? [
          upcoming === 1
            ? `1 actividad vence el ${day(row.nextDueAt, row.timezone)}`
            : `${upcoming} actividades por vencer, la primera el ${day(row.nextDueAt, row.timezone)}`,
        ]
      : []),
  ];
}

function Group({
  title,
  tone,
  empty,
  rows,
}: {
  title: string;
  tone: "danger" | "warning";
  empty: string;
  rows: readonly MachineAttention[];
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="summary-attention__group" aria-label={title}>
      <h3>
        {title} <StatusTag tone={rows.length ? tone : "nodata"}>{rows.length}</StatusTag>
      </h3>
      {rows.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {(all ? rows : rows.slice(0, GROUP_ROWS)).map((row) => (
            <li key={row.id}>
              <div>
                <strong>{row.name}</strong>
                <p>
                  {row.machine_code} · {row.branchName}
                </p>
                {attentionCauses(row).map((cause) => (
                  <p key={cause}>{cause}</p>
                ))}
              </div>
              <ButtonLink
                id={rowLinkId(row.id)}
                data-row-link
                variant="secondary"
                size="sm"
                href={withOrigin(
                  `/machines/${row.id}${row.overdue || row.upcoming ? `?${SECTION_PARAM}=frequencies` : ""}`,
                  "/summary",
                )}
              >
                Ver máquina<span className="ids-visually-hidden"> {row.name}</span>
              </ButtonLink>
            </li>
          ))}
        </ul>
      )}
      {rows.length > GROUP_ROWS && (
        <Button variant="tertiary" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver las ${rows.length} máquinas`}
        </Button>
      )}
    </section>
  );
}

export function MachinesAttention({ rows }: { rows: readonly MachineAttention[] | null }) {
  const groups = rows && attentionGroups(rows);
  return (
    <Card
      title="Máquinas que requieren atención"
      titleAs="h2"
      icon="warning"
      className="summary-attention"
    >
      {!groups ? (
        <ServiceState
          kind="error"
          message="No fue posible consultar las máquinas que requieren atención."
        />
      ) : !groups.urgent.length && !groups.upcoming.length ? (
        <EmptyState
          title="Ninguna máquina requiere atención"
          description="Sin actividades vencidas o por vencer ni tickets de prioridad alta o crítica."
        />
      ) : (
        <div className="summary-attention__groups">
          <Group
            title="Urgentes"
            tone="danger"
            empty="Sin actividades vencidas ni tickets de prioridad alta o crítica."
            rows={groups.urgent}
          />
          <Group
            title="Próximas"
            tone="warning"
            empty="Ninguna otra máquina tiene actividades por vencer según su aviso anticipado."
            rows={groups.upcoming}
          />
        </div>
      )}
    </Card>
  );
}
