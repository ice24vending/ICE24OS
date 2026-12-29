"use client";
import { LiveRegion } from "@ice24/ui";
import { useCallback, useState, useSyncExternalStore } from "react";
import {
  ButtonLink,
  Card,
  KpiCard,
  Icon,
  PageWidth,
  OperationalChart,
  EmptyState,
  OPERATIONAL_STATES,
  StatusTag,
  Table,
  type KpiCardProps,
  type TableColumn,
} from "@ice24/ui";

import { useAccountAccess } from "../account-shell/access-provider";
import { AlertCard, useAlertActions } from "../notifications/center";
import { filterHref } from "../notifications/filters";
import { request, toFailure, type Failure } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { Unassigned } from "../shared/unassigned";
import { MachinesAttention } from "./attention";
import type { MaintenanceTask } from "./maintenance-tasks";
import { machineColumns } from "../machines/machine-columns";
import {
  type loadOperationalSummary,
  operationalCounts,
  summaryDay,
  loadUrgentAlerts,
} from "./load-operational-summary";
const subscribeReady = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

/** Rows of the quick view; the full list lives in «Máquinas». */
const QUICK_VIEW_ROWS = 5;

export interface SummaryScreenProps {
  readonly userName?: string | null;
  readonly showDetail?: boolean;
  readonly canReport?: boolean;
  readonly canRegister?: boolean;
  readonly canCalendar?: boolean;
  readonly canOrders?: boolean;
  readonly expanded?: boolean;
  readonly data: Awaited<ReturnType<typeof loadOperationalSummary>>;
  readonly now: number;
  readonly notificationTimeZone?: string | null;
  readonly maintenanceDisabled?: boolean;
  readonly tasksHref?: string;
  readonly contextId: string;
  readonly csrfToken: string;
}
const PRIORITIES: Record<string, string> = {
  low: "Baja",
  normal: "Normal",
  high: "Alta",
  critical: "Crítica",
};
const TASK_COLUMNS: readonly TableColumn<MaintenanceTask>[] = [
  {
    id: "activity",
    header: "Actividad",
    mobile: "title",
    cell: (t) => (
      <>
        {t.label}
        <span className="ids-visually-hidden">, {t.machine}</span>
      </>
    ),
  },
  {
    id: "kind",
    header: "Tipo y responsable",
    cell: (t) => (
      <>
        {t.kind === "order" ? "Orden de trabajo" : "Actividad programada"}
        <span className="summary-task__assignee">{t.assignee ?? <Unassigned />}</span>
      </>
    ),
  },
  { id: "machine", header: "Máquina", cell: (t) => t.machine },
  { id: "branch", header: "Sucursal", cell: (t) => t.branch },
  {
    id: "priority",
    header: "Prioridad",
    cell: (t) => (
      <StatusTag
        tone={t.priority === "critical" ? "danger" : t.priority === "high" ? "warning" : "info"}
      >
        {t.priority === "medium" ? "Media" : (PRIORITIES[t.priority ?? ""] ?? "Sin prioridad")}
      </StatusTag>
    ),
  },
  {
    id: "date",
    header: "Fecha",
    cell: (t) =>
      t.dueAt
        ? new Intl.DateTimeFormat("es-MX", {
            dateStyle: "medium",
            timeZone: "America/Mexico_City",
          }).format(new Date(t.dueAt))
        : "Sin fecha",
  },
];
export function SummaryScreen({
  data,
  userName,
  showDetail = false,
  canReport,
  canRegister,
  canCalendar,
  canOrders,
  now,
  notificationTimeZone = null,
  maintenanceDisabled = false,
  expanded = false,
  tasksHref = "/maintenance?view=list",
  contextId,
  csrfToken,
}: SummaryScreenProps) {
  const { online, canWrite } = useAccountAccess();
  const hydrated = useSyncExternalStore(subscribeReady, clientReady, serverReady);
  const { machines, tasks: maintenanceTasks } = data;
  const maintenanceAllowed = !data.activities.denied;
  const alertsAllowed = !data.alerts.denied;
  const [alerts, setAlerts] = useState(data.alerts.data);
  const pinned = alerts?.pinned;
  const alertPlace = (alert: NonNullable<typeof pinned>[number]) => {
    const resource = alert.relatedResource;
    const machine =
      resource?.type === "machine" ? machines?.find((item) => item.id === resource.id) : undefined;
    return machine ? machine.name + " · " + machine.branchName : (alert.place ?? "Toda la cuenta");
  };
  const [alertFailure, setAlertFailure] = useState<Failure | null>(null),
    [message, setMessage] = useState(""),
    [openId, setOpenId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await loadUrgentAlerts(
        (path) =>
          request(
            path,
            { cache: "no-store", headers: { "x-ice24-workspace-context": contextId } },
            "No fue posible consultar los avisos.",
          ),
        "/api/notifications",
      );
      setAlerts(result.data);
      if (result.data === null) throw new Error("No fue posible consultar los avisos.");
      setAlertFailure(null);
    } catch (cause) {
      setAlerts(null);
      setAlertFailure(toFailure(cause, "No fue posible consultar los avisos."));
    }
  }, [contextId]);

  const { act, pending, busy, actionFailure, setActionFailure } = useAlertActions({
    contextId,
    csrfToken,
    refresh,
    onStart: () => setMessage(""),
    onDone: (updated) => setMessage(`«${updated.title}»: el cambio quedó auditado.`),
  });

  const total = machines?.length;
  const branches = new Set(machines?.map((m) => m.branch_id)).size;
  const counts = operationalCounts(
    machines,
    data.tickets.data,
    data.activities.data,
    data.orders.data,
    now,
    data.timeZone,
  );
  const today = data.tickets.day;
  const location = data.locationQuery ? "&" + data.locationQuery : "";
  const kpis: KpiCardProps[] = [
    ...(maintenanceAllowed
      ? [
          {
            label: "Actividades vencidas",
            href: "/maintenance?view=list&due=overdue" + location,
            value: data.activityTotals?.overdue ?? null,
            period: "Ahora",
            context: "Incluye críticas",
            className: (data.activityTotals?.overdue ?? 0) > 0 ? "summary-urgent" : undefined,
          } satisfies KpiCardProps,
        ]
      : []),
    ...(alertsAllowed
      ? [
          {
            label: "Avisos urgentes",
            href: filterHref("urgentes-sin-enterado"),
            value: alerts?.total ?? null,
            period: "Ahora",
            context: "Alta y crítica sin enterado",
            className:
              (!maintenanceAllowed || !data.activityTotals?.overdue) && (alerts?.total ?? 0) > 0
                ? "summary-urgent"
                : undefined,
          } satisfies KpiCardProps,
        ]
      : []),
    ...(maintenanceAllowed
      ? [
          {
            label: "Próximas a vencer",
            href: "/maintenance?view=list&due=upcoming" + location,
            value: data.activityTotals?.upcoming ?? null,
            period: "Según su aviso",
            context: "Actividades programadas",
          } satisfies KpiCardProps,
        ]
      : []),
    ...(!data.tickets.denied
      ? [
          {
            label: "Tickets abiertos hoy",
            href: today
              ? "/maintenance/tickets?metric=open&from=" + today + "&to=" + today + location
              : undefined,
            value: data.tickets.openToday,
            period: "Hoy",
            context: "Pendientes y en atención",
          } satisfies KpiCardProps,
        ]
      : []),
    {
      label: "Máquinas disponibles",
      href: "/machines?estado=available",
      value: machines ? counts.available + " de " + total : null,
      period: "Ahora",
    },
  ];

  const firstName = userName?.trim().split(/\s+/u)[0];
  const date = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: data.timeZone,
  }).format(now);
  const writable = canWrite && online;
  const shortcuts = [
    {
      label: "Reportar una falla",
      icon: "warning",
      href: "/maintenance/tickets/new",
      allowed: writable && canReport && !data.tickets.denied,
    },
    {
      label: "Ver calendario",
      icon: "calendar",
      href: "/maintenance",
      allowed: canCalendar && maintenanceAllowed,
    },
    {
      label: "Órdenes de trabajo",
      icon: "tool",
      href: "/maintenance/work-orders",
      allowed: canOrders && !data.orders.denied,
    },
    {
      label: "Nueva lectura sanitaria",
      icon: "drop",
      href: "/sanitario/bitacora",
      allowed: writable && canRegister && Boolean(machines?.length),
    },
  ] as const;
  const visibleShortcuts = shortcuts.filter((item) => item.allowed && !maintenanceDisabled);
  const dayLabels = Array.from({ length: 8 }, (_, i) => summaryDay(now + i * 86400000));
  const ticketItems = counts.today
    ? [
        ...(
          [
            ["pending_assignment", "Pendiente de asignación"],
            ["in_progress", "En atención"],
            ["completed", "Resuelto"],
            ["cancelled", "Cancelado"],
          ] as const
        ).map(([state, label]) => ({
          label,
          group: "Por estado",
          value: counts.today!.filter((t) => (t.displayState ?? t.state) === state).length,
        })),
        ...Object.entries(PRIORITIES).map(([priority, label]) => ({
          label,
          group: "Por prioridad",
          value: counts.today!.filter((t) => t.priority === priority).length,
        })),
      ]
    : null;
  const failureSource = [
    data.machineSource,
    data.branchSource,
    data.alerts,
    data.tickets,
    data.activities,
    data.orders,
    data.attention,
  ].find((source) => source.data === null && !source.denied);

  const cardFailure =
    actionFailure &&
    (actionFailure.failure.kind === "conflict" || actionFailure.failure.kind === "error") &&
    pinned?.some((n) => n.id === actionFailure.notificationId)
      ? actionFailure
      : null;

  return (
    <PageWidth
      as="main"
      id="main-content"
      data-page-ready={String(hydrated)}
      className="summary-screen"
    >
      <header className="summary-hero">
        <div className="summary-heading">
          <Icon name="home" />
          <div>
            <p className="summary-date">Inicio · {date}</p>
            <h1>{firstName ? "Hola, " + firstName : "Resumen"}</h1>
            <p>
              {data.locationQuery
                ? "Datos de la selección actual y avisos de la cuenta."
                : "Tus prioridades de hoy."}
            </p>
          </div>
        </div>
        <section aria-label="Indicadores" className="summary-kpis">
          <h2 className="ids-visually-hidden">Indicadores</h2>
          {kpis.map((item) => (
            <KpiCard key={item.label} {...item} />
          ))}
        </section>
      </header>
      <div className="summary-screen__board" role="region" aria-label="Tablero operativo">
        <MachinesAttention
          rows={data.attention.data}
          denied={data.attention.denied}
          expanded={expanded}
          pinnedCount={alerts?.pinnedCount ?? 0}
          alertsFailed={alertsAllowed && !alerts}
        >
          {alertsAllowed && (
            <>
              <LiveRegion
                role="status"
                className="alert-message"
                data-announcement="summary-action"
              >
                {message}
              </LiveRegion>
              {alertFailure && (
                <ServiceState
                  kind={alertFailure.kind}
                  message={alertFailure.message}
                  onRetry={() => void refresh()}
                  retryLabel="Reintentar consulta"
                />
              )}
              {actionFailure && !cardFailure && (
                <ServiceState
                  kind={actionFailure.failure.kind}
                  message={actionFailure.failure.message}
                  onRetry={() => {
                    setActionFailure(null);
                    void refresh();
                  }}
                  retryLabel="Actualizar vista"
                />
              )}
              {pinned && pinned.length > 0 && (
                <section aria-labelledby="summary-pinned" className="alert-section">
                  <h2 id="summary-pinned" className="ids-visually-hidden">
                    Avisos críticos sin enterado
                  </h2>
                  <ul className="alert-list">
                    {pinned.map((notification) => (
                      <li key={notification.id}>
                        <details>
                          <summary className="summary-row" data-urgent>
                            <Icon name="bell" size={20} />
                            <span>
                              <strong>{alertPlace(notification)}</strong>
                              <span>{notification.title}</span>
                            </span>
                            <span className="summary-priority">Urgente</span>
                            <b>Atender</b>
                          </summary>
                          <AlertCard
                            as="article"
                            notification={notification}
                            timeZone={notificationTimeZone}
                            now={now}
                            busy={busy}
                            pending={pending?.id === notification.id ? pending.action : null}
                            online={online}
                            failure={
                              cardFailure?.notificationId === notification.id ? cardFailure : null
                            }
                            onAction={(n, a) => void act(n, a)}
                            onOpen={(n) => {
                              const opening = openId !== n.id;
                              setOpenId(opening ? n.id : null);
                              // Opening an alert marks it read, never acknowledged (UI/UX 26.2).
                              if (opening && n.status === "unread") void act(n, "read");
                            }}
                            onRefresh={() => {
                              setActionFailure(null);
                              void refresh();
                            }}
                            open={openId === notification.id}
                          />
                        </details>
                      </li>
                    ))}
                  </ul>
                  {expanded && alerts && alerts.pinnedCount > pinned.length && (
                    <ButtonLink variant="tertiary" href={filterHref("urgentes-sin-enterado")}>
                      Ver todos los avisos urgentes
                    </ButtonLink>
                  )}
                </section>
              )}
            </>
          )}
        </MachinesAttention>
        {failureSource && (
          <div className="summary-screen__notice">
            <ServiceState
              kind={online ? "error" : "offline"}
              message="No fue posible consultar todos los datos del resumen."
              correlationId={failureSource.correlationId}
            />
          </div>
        )}
        {visibleShortcuts.length > 0 && (
          <section aria-labelledby="summary-shortcuts">
            <div className="summary-heading">
              <Icon name="tool" />
              <h2 id="summary-shortcuts">Accesos rápidos</h2>
            </div>
            <div className="summary-actions">
              {visibleShortcuts.map((item) => (
                <ButtonLink key={item.href} icon={item.icon} variant="secondary" href={item.href}>
                  {item.label}
                </ButtonLink>
              ))}
            </div>
          </section>
        )}
        <section aria-labelledby="summary-machines">
          <div className="summary-heading">
            <Icon name="machine" />
            <h2 id="summary-machines">Tus máquinas</h2>
            <ButtonLink variant="tertiary" href="/machines">
              Ver todas
            </ButtonLink>
          </div>
          {!machines ? (
            <p>Sin datos</p>
          ) : !machines.length ? (
            <p>Tu cuenta todavía no tiene máquinas.</p>
          ) : (
            <div className="summary-states">
              {Object.entries(OPERATIONAL_STATES).map(([state, look]) => {
                const count = machines.filter((m) => m.operational_status === state).length;
                return count || ["available", "maintenance", "out_of_service"].includes(state) ? (
                  <a key={state} href={"/machines?estado=" + state}>
                    <strong>{count}</strong>
                    {look.label}
                  </a>
                ) : null;
              })}
            </div>
          )}
        </section>
        <Card title="Tareas por atender" titleAs="h2" icon="tool" className="summary-screen__tasks">
          {maintenanceDisabled ? (
            <EmptyState
              title="Mantenimiento deshabilitado"
              description="Las órdenes y actividades de mantenimiento aparecerán aquí cuando se active ese módulo."
            />
          ) : !maintenanceAllowed ? (
            <EmptyState
              title="Tareas no disponibles en este contexto"
              description="Revisa el contexto y tus permisos de consulta."
            />
          ) : maintenanceTasks === null ? (
            <ServiceState
              kind="error"
              message="No fue posible consultar las tareas de mantenimiento."
            />
          ) : !maintenanceTasks.length ? (
            <EmptyState
              title="No hay tareas por atender"
              description="No hay órdenes ni actividades pendientes."
            />
          ) : (
            <>
              <Table
                caption="Tareas por atender"
                captionHidden
                density="compact"
                columns={TASK_COLUMNS}
                rows={maintenanceTasks}
                getRowId={(t) => t.id}
                getRowLabel={(t) => t.label}
                getRowHref={(t) => t.href}
              />
              <ButtonLink icon="list" variant="tertiary" href={tasksHref}>
                Ver todas las tareas
              </ButtonLink>
            </>
          )}
        </Card>

        <details className="summary-detail" open={showDetail}>
          <summary>Más detalle</summary>
          <Card
            title="Vista rápida de máquinas"
            titleAs="h2"
            icon="machine"
            padding="flush"
            className="summary-screen__machines"
            actions={
              <ButtonLink icon="list" href="/machines" variant="tertiary" size="sm">
                Ver todas
              </ButtonLink>
            }
            footer={
              machines && machines.length > 0
                ? `Mostrando ${Math.min(QUICK_VIEW_ROWS, machines.length)} de ${total} · ${branches} ${branches === 1 ? "sucursal" : "sucursales"}`
                : undefined
            }
          >
            {machines === null ? (
              <ServiceState
                kind="error"
                message="No fue posible cargar las máquinas. Recarga la página para intentar de nuevo."
              />
            ) : machines.length === 0 ? (
              <EmptyState
                title="Sin máquinas"
                description="Cuando ICE24 dé de alta tus máquinas aparecerán aquí."
              />
            ) : (
              <Table
                caption="Vista rápida de máquinas"
                density="compact"
                captionHidden
                columns={machineColumns}
                rows={machines.slice(0, QUICK_VIEW_ROWS)}
                getRowId={(m) => m.id}
                getRowLabel={(m) => m.name}
                getRowHref={(m) =>
                  withOrigin(
                    `/machines/${m.id}?origen=vista`,
                    expanded ? "/summary?pendientes=todos" : "/summary",
                  )
                }
                getRowLinkId={(m) => rowLinkId("vista-" + m.id)}
                rowLinkLabel="Ver máquina"
              />
            )}
          </Card>

          <div className="summary-screen__charts">
            {!data.tickets.denied && (
              <OperationalChart
                title="Tickets de hoy por estado y prioridad"
                summary={
                  counts.today
                    ? `${counts.openToday} abiertos de ${counts.today.length} reportados hoy`
                    : "No fue posible consultar los tickets"
                }
                items={ticketItems}
                total={counts.today?.length}
                hidePlotWhenEmpty
                emptyMessage="Sin tickets reportados hoy"
              />
            )}
            {maintenanceAllowed && (
              <OperationalChart
                title="Actividades programadas para los próximos 7 días"
                variant="columns"
                summary={
                  counts.next && counts.overdue
                    ? `${counts.next.length} programadas en 7 días y ${counts.overdue.length} vencidas por atender`
                    : "No fue posible consultar los mantenimientos"
                }
                items={
                  counts.next && counts.overdue
                    ? [
                        {
                          label: "Vencidas",
                          value: counts.overdue.length,
                          tone: "danger",
                          highlighted: true,
                        },
                        ...dayLabels.map((day) => ({
                          label: new Intl.DateTimeFormat("es-MX", {
                            day: "numeric",
                            month: "short",
                            timeZone: "America/Mexico_City",
                          }).format(new Date(day + "T12:00:00Z")),
                          value: counts.next!.filter((a) => a.dueAt && summaryDay(a.dueAt) === day)
                            .length,
                        })),
                      ]
                    : null
                }
              />
            )}
            {!data.orders.denied && (
              <OperationalChart
                title="Órdenes por responsable"
                summary={
                  counts.activeOrders === null
                    ? "No fue posible consultar las órdenes"
                    : `${counts.activeOrders} órdenes activas; hasta 5 responsables con más pendientes`
                }
                items={counts.assignees}
                hidePlotWhenEmpty
                emptyMessage="Sin órdenes activas"
              />
            )}
          </div>
        </details>
      </div>
    </PageWidth>
  );
}
