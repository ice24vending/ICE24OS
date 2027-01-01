"use client";
import type { ReactNode } from "react";
import type { MachineAttention } from "@ice24/contracts";
import { Icon, StatusTag } from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import { SECTION_PARAM } from "../machines/detail-model";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { formatOperationalDate } from "../shared/operational-time";

const PREVIEW_ROWS = 3;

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

export function AttendLabel() {
  return (
    <>
      Atender
      <Icon name="chevron-right" size={16} />
    </>
  );
}
export function SummaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="summary-link" href={href}>
      {children}
      <Icon name="chevron-right" size={16} />
    </a>
  );
}
function Group({
  title,
  tone,
  empty,
  rows,
  expanded,
}: {
  expanded: boolean;
  title: string;
  tone: "danger" | "warning";
  empty: string;
  rows: readonly MachineAttention[];
}) {
  if (!rows.length && !expanded) return null;
  return (
    <section className="summary-attention__group" aria-label={title}>
      <h3 className={expanded ? undefined : "ids-visually-hidden"}>
        {title}{" "}
        {expanded && <StatusTag tone={rows.length ? tone : "nodata"}>{rows.length}</StatusTag>}
      </h3>
      {rows.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.id} className="summary-row" data-urgent={tone === "danger" || undefined}>
              <Icon name={tone === "danger" ? "machine" : "calendar"} size={20} />
              <div>
                <strong>{row.name}</strong>
                <p>
                  {expanded && row.machine_code + " · "}
                  {row.branchName}
                </p>
                {attentionCauses(row)
                  .slice(0, expanded ? undefined : 1)
                  .map((cause) => (
                    <p key={cause}>{cause}</p>
                  ))}
              </div>
              <span className="summary-priority">{tone === "danger" ? "Urgente" : "Próxima"}</span>
              <a
                className="summary-attend"
                id={rowLinkId(row.id)}
                data-row-link

                href={withOrigin(
                  `/machines/${row.id}${row.overdue || row.upcoming ? `?${SECTION_PARAM}=frequencies` : ""}`,
                  expanded ? "/summary?pendientes=todos" : "/summary",
                )}
              >
                <AttendLabel />
                <span className="ids-visually-hidden"> {row.name}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function MachinesAttention({
  rows,
  expanded = false,
  pinnedCount = 0,
  children,
  alertsFailed = false,
  denied = false,
}: {
  rows: readonly MachineAttention[] | null;
  expanded?: boolean;
  pinnedCount?: number;
  children?: ReactNode;
  alertsFailed?: boolean;
  denied?: boolean;
}) {
  const groups = attentionGroups(rows ?? []);
  const limit = expanded ? Infinity : Math.max(0, PREVIEW_ROWS - pinnedCount);
  const count = pinnedCount + groups.urgent.length + groups.upcoming.length;
  const incomplete = alertsFailed || (!denied && !rows);
  if (denied && !children) return null;
  return (
    <section className="summary-attention" aria-labelledby="summary-next">
      <div className="summary-heading">
        <Icon name="warning" />
        <h2 id="summary-next">Lo que sigue</h2>
        {!incomplete && (
          <span
            className="summary-count"
            data-urgent={Boolean(pinnedCount || groups.urgent.length) || undefined}
          >
            {count}
          </span>
        )}
      </div>
      {children}
      {!denied && !rows && (
        <ServiceState
          kind="error"
          message="No fue posible consultar las máquinas que requieren atención."
        />
      )}
      {!count && !incomplete && <p className="summary-clear">Todo al día. No hay pendientes.</p>}
      <div className="summary-attention__groups">
        <Group
          title="Urgentes"
          tone="danger"
          empty="Sin actividades vencidas ni tickets de prioridad alta o crítica."
          expanded={expanded && !denied && Boolean(rows)}
          rows={groups.urgent.slice(0, limit)}
        />
        <Group
          title="Próximas"
          tone="warning"
          empty="Ninguna otra máquina tiene actividades por vencer según su aviso anticipado."
          expanded={expanded && !denied && Boolean(rows)}
          rows={groups.upcoming.slice(0, Math.max(0, limit - groups.urgent.length))}
        />
      </div>
      {(expanded || count > 0) && (
        <SummaryLink href={expanded ? "/summary" : "/summary?pendientes=todos"}>
          {expanded ? "Volver a Resumen" : "Ver pendientes"}
        </SummaryLink>
      )}
    </section>
  );
}
