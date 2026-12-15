"use client";
import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  ButtonLink,
  Banner,
  DateField,
  FilterRange,
  ListLayout,
  LiveRegion,
  MoreFilters,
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
  type MaintenancePage,
  type ScheduledActivity,
  type MaintenanceQuery,
} from "@ice24/contracts";
import { MaintenanceMachineFilter } from "./machine-filter";
import { MetricLinks } from "../navigation/metric-links";
import { SECTION_PARAM } from "../machines/detail-model";
import { Unassigned } from "../shared/unassigned";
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
  {
    id: "activity",
    header: "Actividad",
    cell: (r) => (
      <div className="maintenance-machine-cell">
        {r.name}
        {r.componentName && <span>Componente: {r.componentName}</span>}
        {canReadMachines && (
          <a
            className="maintenance-machine-link"
            href={`/machines/${r.machineId}?${SECTION_PARAM}=frequencies`}
          >
            Ver frecuencia
            <span className="ids-visually-hidden">
              {" "}
              de {r.name}, {r.machineCode}
            </span>
          </a>
        )}
      </div>
    ),
  },
  { id: "date", header: "Vencimiento local", cell: date },
  {
    id: "status",
    header: "Estado",
    cell: (r) => <StatusTag tone={tone(r.state)}>{MAINTENANCE_LABELS[r.state]}</StatusTag>,
  },
  {
    id: "assignee",
    header: "Responsable",
    cell: (r) =>
      r.assigneeId ? (
        (r.assigneeName ?? "Responsable no disponible")
      ) : r.state === "completed" || r.state === "cancelled" ? (
        "Sin asignar"
      ) : (
        <Unassigned />
      ),
  },
];

export interface ScheduledScreenProps {
  today: string;
  canAssign?: boolean;
  canReadMachines?: boolean;
  machineOptions?: readonly { value: string; label: string }[];
  branchOptions?: readonly { value: string; label: string }[];
  assigneeOptions?: readonly { value: string; label: string }[];
  activityOptions?: readonly string[];
  /** Open work of the chosen branch and machine; absent when the query failed. */
  totals?: MaintenancePage["totals"];
  validationError?: string | undefined;
  items: readonly ScheduledActivity[];
  filters: MaintenanceQuery;
  calendar: boolean;
  nextCursor: string | null;
  failure?: SystemStateKind | undefined;
  correlationId?: string | undefined;
  readOnly?: boolean;
  lockedMachineId?: string | undefined;
  lockedBranchId?: string | undefined;
  queryString?: string;
  onFiltersChange?: (query: URLSearchParams) => void;
  filtering?: boolean;
}
/** Keep the Next router outside the component catalog. */
export function RoutedScheduledScreen(props: ScheduledScreenProps) {
  const router = useRouter();
  const params = useSearchParams();
  const [filtering, startTransition] = useTransition();
  return (
    <ScheduledScreen
      {...props}
      queryString={params.toString()}
      filtering={filtering}
      onFiltersChange={(query) =>
        startTransition(() => router.replace(`/maintenance?${query}`, { scroll: false }))
      }
    />
  );
}
const DUE_LABELS: Record<string, string> = {
  overdue: "Vencidas (incluye críticas)",
  upcoming: "Próximas a vencer",
  unassigned: "Pendientes sin asignar",
};
const PERIOD_LABELS: Record<string, string> = {
  today: "Hoy",
  next7days: "Próximos 7 días",
  next30days: "Próximos 30 días",
  month: "Este mes",
  custom: "Rango personalizado",
};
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
  activityOptions = [],
  totals,
  validationError,
  canAssign,
  canReadMachines = false,
  today,
  lockedMachineId,
  lockedBranchId,
  queryString,
  onFiltersChange,
  filtering = false,
}: ScheduledScreenProps) {
  const { online } = useAccountAccess();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const appliedQuery = new URLSearchParams(queryString);
  for (const key of Object.keys(maintenanceQuerySchema.shape)) appliedQuery.delete(key);
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined) appliedQuery.set(key, String(value));
  appliedQuery.set("view", calendar ? "calendar" : "list");
  const source = appliedQuery.toString();
  const [pending, setPending] = useState({ source, query: source });
  if (pending.source !== source) setPending({ source, query: source });
  const query = new URLSearchParams(pending.source === source ? pending.query : source);
  const dateSource = `${filters.period ?? ""}:${filters.from ?? ""}:${filters.to ?? ""}`;
  const [range, setRange] = useState({
    source: dateSource,
    period: filters.period ?? "",
    from: filters.from ?? "",
    to: filters.to ?? "",
  });
  const [rangeError, setRangeError] = useState(validationError);
  if (range.source !== dateSource) {
    setRange({
      source: dateSource,
      period: filters.period ?? "",
      from: filters.from ?? "",
      to: filters.to ?? "",
    });
    setRangeError(validationError);
  }
  const machines = machineOptions ?? [
    ...new Map(
      items.map((r) => [
        r.machineId,
        { value: r.machineId, label: `${r.machineCode} · ${r.machineName}` },
      ]),
    ).values(),
  ];
  const branches = branchOptions ?? [
    ...new Map(items.map((r) => [r.branchId, { value: r.branchId, label: r.branchName }])).values(),
  ];
  const apply = (next: URLSearchParams) => {
    next.delete("cursor");
    if (lockedMachineId) next.set("machineId", lockedMachineId);
    if (lockedBranchId) next.set("branchId", lockedBranchId);
    setPending({ source, query: next.toString() });
    if (next.toString() !== query.toString()) onFiltersChange?.(next);
  };
  const changeFilter = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    apply(next);
  };
  // One field for both: `due` groups by date (with the critical ones); `state` is a single state.
  const changeState = (value: string) => {
    const next = new URLSearchParams(query);
    next.delete("state");
    next.delete("due");
    if (value) next.set(value in DUE_LABELS ? "due" : "state", value);
    apply(next);
  };
  const changeRange = (patch: Partial<Pick<typeof range, "period" | "from" | "to">>) => {
    const nextRange = { ...range, ...patch };
    setRange(nextRange);
    setRangeError(undefined);
    // Choosing custom is a request for two date inputs, not a request for an incomplete range.
    if (nextRange.period === "custom" && (!nextRange.from || !nextRange.to)) return;
    const next = new URLSearchParams(query);
    for (const key of ["period", "from", "to"]) next.delete(key);
    if (nextRange.period) next.set("period", nextRange.period);
    if (nextRange.period === "custom") {
      next.set("from", nextRange.from);
      next.set("to", nextRange.to);
    }
    next.delete("cursor");
    const parsed = maintenanceQuerySchema.safeParse(Object.fromEntries(next));
    if (!parsed.success) {
      setRangeError(parsed.error.issues[0]?.message ?? "Revisa el rango de fechas.");
      return;
    }
    apply(next);
  };
  const clearFilters = () => {
    const next = new URLSearchParams(query);
    for (const key of [
      "state",
      "due",
      "machineId",
      "branchId",
      "assigneeId",
      "activity",
      "period",
      "from",
      "to",
    ])
      next.delete(key);
    setRange({ source: dateSource, period: "", from: "", to: "" });
    setRangeError(undefined);
    apply(next);
  };
  const people = [...assigneeOptions];
  if (
    query.get("assigneeId") &&
    query.get("assigneeId") !== "unassigned" &&
    !people.some((person) => person.value === query.get("assigneeId"))
  )
    people.push({ value: query.get("assigneeId")!, label: "Responsable no disponible" });
  const chips = [
    ...(query.get("state")
      ? [
          {
            id: "state",
            label: `Estado: ${MAINTENANCE_LABELS[query.get("state") as keyof typeof MAINTENANCE_LABELS]}`,
          },
        ]
      : []),
    ...(query.get("due") ? [{ id: "due", label: `Estado: ${DUE_LABELS[query.get("due")!]}` }] : []),
    ...(query.get("machineId") && !lockedMachineId
      ? [
          {
            id: "machineId",
            label: `Máquina: ${machines.find((option) => option.value === query.get("machineId"))?.label ?? "Máquina seleccionada"}`,
          },
        ]
      : []),
    ...(query.get("branchId") && !lockedBranchId
      ? [
          {
            id: "branchId",
            label: `Sucursal: ${branches.find((option) => option.value === query.get("branchId"))?.label ?? "Sucursal seleccionada"}`,
          },
        ]
      : []),
    ...(query.get("assigneeId")
      ? [
          {
            id: "assigneeId",
            label: `Responsable: ${query.get("assigneeId") === "unassigned" ? "Sin asignar" : (people.find((option) => option.value === query.get("assigneeId"))?.label ?? "Responsable no disponible")}`,
          },
        ]
      : []),
    ...(query.get("activity")
      ? [{ id: "activity", label: `Actividad o componente: ${query.get("activity")}` }]
      : []),
    ...(query.get("period")
      ? [
          {
            id: "period",
            label: `Periodo: ${query.get("period") === "custom" ? `${query.get("from")} al ${query.get("to")}` : PERIOD_LABELS[query.get("period")!]}`,
          },
        ]
      : []),
  ].map((chip) => ({
    ...chip,
    onRemove: () =>
      chip.id === "period"
        ? changeRange({ period: "", from: "", to: "" })
        : changeFilter(chip.id, ""),
  }));
  const metric = (id: string, label: string, value: number | undefined) => {
    const key = id in DUE_LABELS ? "due" : "state";
    const current = query.get(key) === id;
    const next = new URLSearchParams(query);
    // A total counts the branch and machine only: leaving another filter on would not match it.
    for (const name of ["state", "due", "assigneeId", "activity", "period", "from", "to", "cursor"])
      next.delete(name);
    if (!current) next.set(key, id);
    return {
      id,
      label,
      value,
      current,
      href: `/maintenance?${next}`,
      onSelect: () => {
        setRange({ source: dateSource, period: "", from: "", to: "" });
        setRangeError(undefined);
        apply(next);
      },
    };
  };
  const activeFilters = chips.length;
  if (!online) failure = "offline";
  const href = (view: string) => {
    const next = new URLSearchParams(query);
    next.delete("cursor");
    next.set("view", view);
    return `/maintenance?${next}`;
  };
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="maintenance-screen"
      aria-busy={filtering || undefined}
      data-page-ready={ready ? "true" : undefined}
    >
      <ListLayout
        title={calendar ? "Calendario de mantenimiento" : "Actividades programadas"}
        description="Consulta las actividades y sus fechas locales en cada sucursal."
        activeFilters={activeFilters}
        filterChips={chips}
        onClearFilters={clearFilters}
        navigation={
          <MaintenanceNavigation
            current={calendar ? "calendar" : "list"}
            calendarHref={href("calendar")}
            listHref={href("list")}
          />
        }
        summary={
          !failure && (
            <MetricLinks
              label="Resumen de actividades"
              action="Ver actividades"
              items={[
                metric("overdue", "Vencidas", totals?.overdue),
                metric("upcoming", "Próximas a vencer", totals?.upcoming),
                metric("in_progress", "En atención", totals?.inProgress),
                metric("unassigned", "Sin asignar", totals?.unassigned),
              ]}
            />
          )
        }
        filters={
          <form
            className="maintenance-filters"
            aria-label="Filtrar mantenimiento"
            aria-busy={filtering}
            onSubmit={(event) => {
              event.preventDefault();
              changeRange({});
            }}
          >
            <input type="hidden" name="view" value={calendar ? "calendar" : "list"} />
            <input type="hidden" name="limit" value={filters.limit} />
            <Select
              label="Estado"
              name="state"
              disabled={!ready}
              value={query.get("due") ?? query.get("state") ?? ""}
              onChange={(event) => changeState(event.target.value)}
              options={[
                { value: "", label: "Todos" },
                ...Object.entries({ ...MAINTENANCE_LABELS, ...DUE_LABELS }).map(
                  ([value, label]) => ({ value, label }),
                ),
              ]}
            />
            <MaintenanceMachineFilter
              value={query.get("machineId") ?? ""}
              onValueChange={(value) => changeFilter("machineId", value)}
              readOnly={Boolean(lockedMachineId)}
              options={machines}
            />
            <Select
              label="Sucursal"
              name="branchId"
              disabled={!ready}
              readOnly={Boolean(lockedBranchId)}
              value={query.get("branchId") ?? ""}
              onChange={(event) => changeFilter("branchId", event.target.value)}
              options={[{ value: "", label: "Todas" }, ...branches]}
            />
            <MoreFilters
              active={["activity", "assigneeId", "period"].filter((key) => query.get(key)).length}
            >
              <Select
                label="Actividad o componente"
                name="activity"
                disabled={!ready}
                value={query.get("activity") ?? ""}
                onChange={(event) => changeFilter("activity", event.target.value)}
                options={[
                  { value: "", label: "Todas" },
                  ...[
                    ...new Set([
                      ...activityOptions,
                      ...(query.get("activity") ? [query.get("activity")!] : []),
                    ]),
                  ].map((name) => ({ value: name, label: name })),
                ]}
              />
              <Select
                label="Responsable"
                name="assigneeId"
                disabled={!ready}
                value={query.get("assigneeId") ?? ""}
                onChange={(event) => changeFilter("assigneeId", event.target.value)}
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
                value={range.period}
                onChange={(event) => changeRange({ period: event.target.value })}
                options={[
                  { value: "", label: "Todas las fechas" },
                  { value: "today", label: "Hoy" },
                  { value: "next7days", label: "Próximos 7 días" },
                  { value: "next30days", label: "Próximos 30 días" },
                  { value: "month", label: "Este mes" },
                  { value: "custom", label: "Rango personalizado" },
                ]}
              />
              {range.period === "custom" && (
                <FilterRange>
                  <DateField
                    name="from"
                    label="Desde"
                    value={range.from}
                    onChange={(event) => changeRange({ from: event.target.value })}
                    required
                    help={null}
                  />
                  <DateField
                    name="to"
                    label="Hasta"
                    value={range.to}
                    onChange={(event) => changeRange({ to: event.target.value })}
                    required
                    help={null}
                    error={rangeError}
                  />
                </FilterRange>
              )}
              {range.period === "custom" && chips.length === 0 && (
                <Button variant="tertiary" icon="close" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              )}
            </MoreFilters>
          </form>
        }
      >
        <LiveRegion>
          {filtering
            ? "Actualizando actividades…"
            : range.period === "custom" && (!range.from || !range.to)
              ? `Falta elegir ${range.from ? "la fecha «Hasta»" : range.to ? "la fecha «Desde»" : "las fechas «Desde» y «Hasta»"} para aplicar el rango.`
              : ""}
        </LiveRegion>
        {(lockedMachineId || lockedBranchId) && (
          <p>La sucursal o máquina está fijada por el contexto activo.</p>
        )}
        {rangeError && (
          <Banner tone="danger" title="Revisa el rango de fechas" role="alert">
            {rangeError}
          </Banner>
        )}
        <p className="maintenance-summary">
          {items.length} {items.length === 1 ? "actividad" : "actividades"} en esta página, primero
          las de fecha más antigua.{" "}
          {activeFilters > 0 &&
            `${activeFilters} ${activeFilters === 1 ? "filtro activo" : "filtros activos"}. `}
          {filters.period === "custom"
            ? "Sólo las fechas elegidas, completas y en la hora de cada sucursal."
            : filters.period
              ? "Incluye también los atrasos pendientes."
              : "Todas las fechas."}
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
        ) : validationError ? null : !items.length ? (
          <SystemState
            kind="empty"
            message={
              activeFilters
                ? "No hay actividades con estos filtros en tu contexto."
                : "Todavía no hay actividades programadas en tu contexto."
            }
            action={
              activeFilters > 0 ? (
                <Button variant="secondary" icon="close" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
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
              // Keyboard only: on a mouse press the scroll moved the link before the release and
              // the click landed on the cell (UXD-28).
              if (event.target instanceof HTMLElement && event.target.matches(":focus-visible"))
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
