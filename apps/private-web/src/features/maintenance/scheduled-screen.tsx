"use client";
import { useState, useSyncExternalStore } from "react";
import {
  Button,
  ButtonLink,
  Banner,
  DateField,
  ListLayout,
  PageWidth,
  Select,
  StatusTag,
  SystemState,
  Table,
  type TableColumn,
  type SystemStateKind,
} from "@ice24/ui";
import {
  maintenanceQuerySchema,
  type ScheduledActivity,
  type MaintenanceQuery,
} from "@ice24/contracts";
import { MaintenanceMachineFilter } from "./machine-filter";
import { MaintenanceCalendar } from "./maintenance-calendar";
import { MaintenanceMachineLink } from "./machine-link";
import { MaintenanceNavigation } from "./maintenance-navigation";
import {
  MAINTENANCE_LABELS,
  maintenanceTone as tone,
  assignableActivity,
} from "./maintenance-status";
export { MAINTENANCE_LABELS } from "./maintenance-status";
import { useAccountAccess } from "../account-shell/access-provider";

const subscribe = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

const date = (row: ScheduledActivity) =>
  row.dueAt
    ? new Intl.DateTimeFormat("es-MX", { timeZone: row.timezone, dateStyle: "medium" }).format(
        new Date(row.dueAt),
      )
    : "Por uso o condición";
const columns = (canReadMachines: boolean): readonly TableColumn<ScheduledActivity>[] => [
  {
    id: "machine",
    header: "Máquina",
    cell: (r) => (
      <div className="maintenance-machine-cell">
        <MaintenanceMachineLink item={r} canRead={canReadMachines} />
        <span>Sucursal: {r.branchName}</span>
      </div>
    ),
    mobile: "title",
  },
  { id: "activity", header: "Actividad", cell: (r) => r.name },
  { id: "date", header: "Vencimiento local", cell: date },
  {
    id: "status",
    header: "Estado",
    cell: (r) => <StatusTag tone={tone(r.state)}>{MAINTENANCE_LABELS[r.state]}</StatusTag>,
  },
  {
    id: "assignee",
    header: "Responsable",
    cell: (r) => (r.assigneeId ? (r.assigneeName ?? "Responsable no disponible") : "Sin asignar"),
  },
];

export interface ScheduledScreenProps {
  today: string;
  canAssign?: boolean;
  canReadMachines?: boolean;
  machineOptions?: readonly { value: string; label: string }[];
  branchOptions?: readonly { value: string; label: string }[];
  assigneeOptions?: readonly { value: string; label: string }[];
  validationError?: string | undefined;
  items: readonly ScheduledActivity[];
  filters: MaintenanceQuery;
  calendar: boolean;
  nextCursor: string | null;
  failure?: SystemStateKind | undefined;
  correlationId?: string | undefined;
  readOnly?: boolean;
}
export function ScheduledScreen({
  items,
  filters,
  calendar,
  nextCursor,
  failure,
  correlationId,
  readOnly,
  machineOptions,
  branchOptions,
  assigneeOptions = [],
  validationError,
  canAssign,
  canReadMachines = false,
  today,
}: ScheduledScreenProps) {
  const { online } = useAccountAccess();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [period, setPeriod] = useState(filters.period ?? "");
  const [rangeError, setRangeError] = useState(validationError);
  const activeFilters = [
    filters.state,
    filters.machineId,
    filters.branchId,
    filters.assigneeId,
    filters.period,
  ].filter(Boolean).length;
  const clearHref = `/maintenance?view=${calendar ? "calendar" : "list"}`;
  const people = [...assigneeOptions];
  if (
    filters.assigneeId &&
    filters.assigneeId !== "unassigned" &&
    !people.some((person) => person.value === filters.assigneeId)
  )
    people.push({ value: filters.assigneeId, label: "Responsable no disponible" });
  if (!online) failure = "offline";
  const query = new URLSearchParams(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
  query.delete("cursor");
  const href = (view: string) => `/maintenance?${query}&view=${view}`;
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="maintenance-screen"
      data-page-ready={ready ? "true" : undefined}
    >
      <ListLayout
        title={calendar ? "Calendario de mantenimiento" : "Actividades programadas"}
        eyebrow="Mantenimiento"
        description="Consulta las actividades y sus fechas locales en cada sucursal."
        activeFilters={activeFilters}
        actions={
          <MaintenanceNavigation
            current={calendar ? "calendar" : "list"}
            calendarHref={href("calendar")}
            listHref={href("list")}
          />
        }
        filters={
          <form
            action="/maintenance"
            method="get"
            className="maintenance-filters"
            aria-label="Filtrar mantenimiento"
            onSubmit={(event) => {
              const data = Object.fromEntries(
                [...new FormData(event.currentTarget)].filter(
                  ([key, value]) => key !== "view" && value !== "",
                ),
              );
              const parsed = maintenanceQuerySchema.safeParse(data);
              if (!parsed.success) {
                event.preventDefault();
                setRangeError(parsed.error.issues[0]?.message ?? "Revisa los filtros.");
              } else setRangeError(undefined);
            }}
          >
            <input type="hidden" name="view" value={calendar ? "calendar" : "list"} />
            <input type="hidden" name="limit" value={filters.limit} />
            <Select
              label="Estado"
              name="state"
              defaultValue={filters.state ?? ""}
              options={[
                { value: "", label: "Todos los estados" },
                ...Object.entries(MAINTENANCE_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />
            <MaintenanceMachineFilter
              defaultValue={filters.machineId ?? ""}
              options={
                machineOptions ?? [
                  ...new Map(
                    items.map((r) => [
                      r.machineId,
                      { value: r.machineId, label: `${r.machineCode} · ${r.machineName}` },
                    ]),
                  ).values(),
                ]
              }
            />
            <Select
              label="Sucursal"
              name="branchId"
              defaultValue={filters.branchId ?? ""}
              options={[
                { value: "", label: "Todas las sucursales" },
                ...(branchOptions ?? [
                  ...new Map(
                    items.map((r) => [r.branchId, { value: r.branchId, label: r.branchName }]),
                  ).values(),
                ]),
              ]}
            />
            <Select
              label="Responsable"
              name="assigneeId"
              defaultValue={filters.assigneeId ?? ""}
              options={[
                { value: "", label: "Todos" },
                { value: "unassigned", label: "Sin asignar" },
                ...people,
              ]}
            />
            <Select
              label="Periodo"
              name="period"
              disabled={!ready}
              value={period}
              onChange={(event) => {
                setPeriod(event.target.value);
                setRangeError(undefined);
              }}
              options={[
                { value: "", label: "Todas las fechas" },
                { value: "today", label: "Hoy" },
                { value: "next7days", label: "Próximos 7 días" },
                { value: "next30days", label: "Próximos 30 días" },
                { value: "month", label: "Este mes" },
                { value: "custom", label: "Rango personalizado" },
              ]}
            />
            {period === "custom" && (
              <>
                <DateField
                  name="from"
                  label="Desde"
                  defaultValue={filters.from ?? ""}
                  required
                  help="Fecha local de cada sucursal"
                />
                <DateField
                  name="to"
                  label="Hasta"
                  defaultValue={filters.to ?? ""}
                  required
                  help="Incluye todo el día final"
                  error={rangeError}
                />
              </>
            )}
            <div className="maintenance-filters__actions">
              <Button type="submit" variant="secondary" icon="filter" disabled={!ready}>
                Aplicar filtros
              </Button>
              <ButtonLink variant="tertiary" icon="close" href={clearHref}>
                Limpiar filtros
              </ButtonLink>
            </div>
          </form>
        }
      >
        {rangeError && (
          <Banner tone="danger" title="Revisa el rango de fechas" role="alert">
            {rangeError}
          </Banner>
        )}
        <p className="maintenance-summary">
          {items.length} actividades en esta página ·{" "}
          {items.filter((item) => item.state === "critical" || item.state === "overdue").length}{" "}
          requieren atención.{" "}
          {activeFilters > 0 &&
            `${activeFilters} ${activeFilters === 1 ? "filtro activo" : "filtros activos"}. `}
          {filters.period === "custom"
            ? "El rango incluye solo las fechas elegidas; excluye atrasos fuera del rango."
            : filters.period
              ? "Este periodo conserva los atrasos pendientes que cumplen los demás filtros."
              : "Se muestran todas las fechas que cumplen los filtros."}
        </p>
        {readOnly && <SystemState kind="read_only" />}
        {failure ? (
          <SystemState
            kind={failure}
            correlationId={correlationId}
            action={
              <ButtonLink
                variant="secondary"
                icon="refresh"
                href={href(calendar ? "calendar" : "list")}
              >
                Actualizar
              </ButtonLink>
            }
          />
        ) : rangeError ? null : !items.length ? (
          <SystemState
            kind="empty"
            message={
              activeFilters
                ? "No hay actividades con estos filtros en tu contexto."
                : "Todavía no hay actividades programadas en tu contexto."
            }
            action={
              activeFilters > 0 ? (
                <ButtonLink variant="secondary" icon="close" href={clearHref}>
                  Limpiar filtros
                </ButtonLink>
              ) : undefined
            }
          />
        ) : calendar ? (
          <MaintenanceCalendar
            items={items}
            today={today}
            canAssign={Boolean(canAssign && !readOnly && online)}
            canReadMachines={canReadMachines}
            partial={Boolean(nextCursor)}
          />
        ) : (
          <div
            onFocusCapture={(event) => {
              // Reveal the whole action cell, including padding, in a local horizontal scroll.
              if (event.target instanceof HTMLElement)
                event.target
                  .closest("td")
                  ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
            }}
          >
            <p className="maintenance-table-hint">
              Desplaza la tabla horizontalmente para ver todas las columnas.
            </p>
            <Table
              className="maintenance-activities-table"
              density="compact"
              columns={
                canAssign
                  ? [
                      ...columns(canReadMachines),
                      {
                        id: "assign",
                        header: "Orden",
                        cell: (r: ScheduledActivity) =>
                          assignableActivity(r.state) && !r.assigneeId && !readOnly ? (
                            <ButtonLink
                              variant="secondary"
                              icon="user-plus"
                              href={`/maintenance/work-orders/new?sourceType=activity&sourceId=${r.id}`}
                            >
                              Asignar técnico
                            </ButtonLink>
                          ) : (
                            <span>{r.assigneeId ? "Asignada" : "Sin acciones pendientes"}</span>
                          ),
                      },
                    ]
                  : columns(canReadMachines)
              }
              rows={items}
              getRowId={(r) => r.id}
              caption="Actividades de mantenimiento del contexto activo"
            />
          </div>
        )}
        {nextCursor && (
          <ButtonLink
            variant="secondary"
            icon="chevron-right"
            href={`${href(calendar ? "calendar" : "list")}&cursor=${nextCursor}`}
          >
            Siguiente página
          </ButtonLink>
        )}
      </ListLayout>
    </PageWidth>
  );
}
