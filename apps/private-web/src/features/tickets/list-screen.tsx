"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ticketPageSchema,
  ticketQuerySchema,
  type Ticket,
  type TicketPage,
} from "@ice24/contracts";
import {
  Button,
  ButtonLink,
  DateField,
  FilterRange,
  FilterTextField,
  ListLayout,
  MoreFilters,
  PageWidth,
  Select,
  StatusTag,
  Table,
  ViewSwitcher,
  type TableColumn,
} from "@ice24/ui";
import { request, toFailure, type Failure } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { useAccountAccess } from "../account-shell/access-provider";
import { MaintenanceNavigation } from "../maintenance/maintenance-navigation";
import { listOrigin, rowLinkId } from "../navigation/return-focus";
import { withOrigin } from "../navigation/deep-links";
import { MetricLinks } from "../navigation/metric-links";
import { Unassigned } from "../shared/unassigned";
import { CompactListNote } from "../navigation/compact-list-note";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import {
  FILTER_KEYS,
  LIST_PATH,
  METRICS,
  PRIORITIES,
  STATE_FILTERS,
  changeFilters,
  listHref,
  ticketAge,
  ticketQuery,
  ticketState,
  type TicketsAccess,
} from "./model";

type Totals = Partial<Record<keyof typeof METRICS, number | undefined>>;

// The API summary is global. With location or date filters, ask each destination
// for its authorized total, independent of its cursor and the visible rows.
function metricScope(query: string) {
  const params = new URLSearchParams(query);
  for (const key of ["metric", "state", "priority", "folio", "cursor", "limit", "sort"])
    params.delete(key);
  return params.toString();
}

export function TicketsListScreen({ contextId, permissions, demoOffline = false }: TicketsAccess) {
  const params = useSearchParams();
  const change = useFilterQuery(LIST_PATH);
  const { online, canWrite } = useAccountAccess();
  const { view, changeView } = useViewPreference("tickets", true, change);
  const listParams = new URLSearchParams(params);
  // Preserve bookmarked legacy UUID pages; new web visits use the recent order explicitly.
  if (!listParams.has("sort") && !listParams.has("cursor")) listParams.set("sort", "recent");
  listParams.set("vista", view);
  const origin = listOrigin(LIST_PATH, listParams);
  const query = ticketQuery(listParams).toString();
  const [result, setResult] = useState<{ query: string; data?: TicketPage; failure?: Failure }>();
  const [attempt, setAttempt] = useState(0);
  const scope = metricScope(query);
  const [scoped, setScoped] = useState<{ scope: string; attempt: number; totals: Totals }>();
  useEffect(() => {
    if (!scope || demoOffline) return;
    const controller = new AbortController();
    const readTotal = async (metric: string) => {
      const response = await request(
        `/api/tickets?${scope}&metric=${metric}&limit=1`,
        { headers: { "x-ice24-workspace-context": contextId }, signal: controller.signal },
        "No fue posible consultar el indicador.",
      );
      return ticketPageSchema.parse(await response.json()).total;
    };
    void Promise.all(
      Object.keys(METRICS).map(
        async (key) => [key, await readTotal(key).catch(() => undefined)] as const,
      ),
    ).then((entries) => {
      if (!controller.signal.aborted)
        setScoped({ scope, attempt, totals: Object.fromEntries(entries) });
    });
    return () => controller.abort();
  }, [contextId, scope, attempt, demoOffline]);
  const [pending, setPending] = useState(true);
  const loading = !demoOffline && (pending || result?.query !== query);
  const data = result?.query === query ? result.data : undefined;
  const totals = scope
    ? scoped?.scope === scope && scoped.attempt === attempt
      ? scoped.totals
      : undefined
    : data?.summary;
  const filterOptions = result?.data?.filters;
  const failure: Failure | undefined = demoOffline
    ? { kind: "offline", message: "Necesitas conexión para consultar los tickets.", status: 0 }
    : result?.query === query
      ? result.failure
      : undefined;
  const table = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (demoOffline) return;
    const controller = new AbortController();
    request(
      `/api/tickets?${query}`,
      { headers: { "x-ice24-workspace-context": contextId }, signal: controller.signal },
      "No fue posible consultar los tickets.",
    )
      .then((response) => response.json())
      .then(ticketPageSchema.parse)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ query, data });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setResult({ query, failure: toFailure(cause, "No fue posible consultar los tickets.") });
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false);
      });
    return () => controller.abort();
  }, [contextId, query, attempt, demoOffline]);
  useEffect(() => {
    if (!table.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setCompact((entry?.contentRect.width ?? 0) < 960),
    );
    observer.observe(table.current);
    return () => observer.disconnect();
  }, [loading, view, data]);
  const refresh = () => {
    setPending(true);
    setAttempt((value) => value + 1);
  };
  const active = FILTER_KEYS.filter((key) => params.get(key));
  const dateSource = `${params.get("from") ?? ""}|${params.get("to") ?? ""}`;
  const [dates, setDates] = useState({
    source: dateSource,
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
  });
  if (dates.source !== dateSource)
    setDates({ source: dateSource, from: params.get("from") ?? "", to: params.get("to") ?? "" });
  const rangeError =
    dates.from && dates.to && dates.from > dates.to
      ? "La fecha inicial debe ser anterior o igual a la final."
      : undefined;
  const changeDate = (key: "from" | "to", value: string, incomplete: boolean) => {
    const next = { ...dates, [key]: value };
    setDates(next);
    // Tickets supports open-ended dates; an incomplete native input or inverted range never navigates.
    if (
      !incomplete &&
      ticketQuerySchema.safeParse({ from: next.from || undefined, to: next.to || undefined })
        .success
    )
      change({ from: next.from, to: next.to });
  };
  const [resetFolio, setResetFolio] = useState(0);
  const clear = () => {
    setResetFolio((value) => value + 1);
    setDates({ source: dateSource, from: "", to: "" });
    change(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])));
  };
  const columns: TableColumn<Ticket>[] = [
    { id: "folio", header: "Folio", mobile: "title", mono: true, cell: (row) => row.folio },
    { id: "machine", header: "Máquina", cell: (row) => row.machineCode },
    { id: "branch", header: "Sucursal", cell: (row) => row.branchName ?? "Sin registro" },
    { id: "system", header: "Sistema", cell: (row) => row.systemName },
    {
      id: "priority",
      header: "Prioridad",
      cell: (row) => (
        <StatusTag family="priority" tone={PRIORITIES[row.priority].tone}>
          {PRIORITIES[row.priority].label}
        </StatusTag>
      ),
    },
    {
      id: "state",
      header: "Estado",
      cell: (row) => (
        <StatusTag family="status" tone={ticketState(row).tone}>
          {ticketState(row).label}
        </StatusTag>
      ),
    },
    {
      id: "reporter",
      header: "Reportado por",
      cell: (row) => row.reportedBy?.name ?? "Sin registro",
    },
    {
      id: "age",
      header: "Antigüedad",
      cell: (row) => (data?.summary ? ticketAge(row.createdAt, data.summary.asOf) : "Sin dato"),
    },
    {
      id: "assigned",
      header: "Responsable",
      cell: (row) =>
        row.assignedTo?.name.trim() ||
        (row.workOrderId || row.assignedTo ? (
          "Responsable no disponible"
        ) : ["completed", "cancelled"].includes(row.state) ? (
          "Sin asignar"
        ) : (
          <Unassigned />
        )),
    },
  ];
  const selectedMachine = params.get("machineId");
  const machineName = filterOptions?.machines.find((item) => item.id === selectedMachine)?.name;
  const metric = params.get("metric");
  const filterLabels: Record<(typeof FILTER_KEYS)[number], string> = {
    folio: `Folio: ${params.get("folio")}`,
    state: `Estado: ${STATE_FILTERS[params.get("state") ?? ""] ?? params.get("state")}`,
    priority: `Prioridad: ${PRIORITIES[params.get("priority") as keyof typeof PRIORITIES]?.label ?? params.get("priority")}`,
    branchId: `Sucursal: ${filterOptions?.branches.find((item) => item.id === params.get("branchId"))?.name ?? "seleccionada"}`,
    machineId: `Máquina: ${machineName ?? "seleccionada"}`,
    from: `Desde: ${params.get("from")}`,
    to: `Hasta: ${params.get("to")}`,
    metric: `Indicador: ${METRICS[metric as keyof typeof METRICS] ?? metric}`,
  };
  return (
    <PageWidth
      as="main"
      id="main-content"
      aria-label="Tickets de mantenimiento"
      data-page-ready={String(!loading)}
      className="uxd-tickets"
    >
      <ListLayout
        title="Tickets de mantenimiento"
        description="Consulta las fallas, su prioridad y quién las está atendiendo."
        actions={
          <>
            {permissions.includes("maintenance.tickets-create") && canWrite && online && (
              <ButtonLink
                id={rowLinkId("new-ticket")}
                data-row-link
                icon="plus"
                href={withOrigin(`${LIST_PATH}/new`, origin)}
              >
                Reportar una falla
              </ButtonLink>
            )}
            <Button icon="refresh" variant="secondary" onClick={refresh} loading={loading}>
              Actualizar
            </Button>
          </>
        }
        navigation={<MaintenanceNavigation current="tickets" />}
        summary={
          <div className="uxd-tickets__overview">
            <MetricLinks
              label="Resumen de tickets"
              action="Ver tickets"
              loading={loading || (!!scope && !totals && !failure)}
              items={Object.entries(METRICS).map(([key, label]) => {
                const values = {
                  metric: metric === key ? "" : key,
                  state: "",
                  priority: "",
                  folio: "",
                };
                return {
                  id: key,
                  label,
                  value: failure ? undefined : totals?.[key as keyof typeof METRICS],
                  current: metric === key,
                  href: changeFilters(new URLSearchParams(params), values),
                  onSelect: () => change(values),
                };
              })}
            />
            <p className="uxd-tickets__hint">
              {scope
                ? "Totales de la selección de sucursal, máquina y fechas."
                : "Totales de todos tus tickets."}{" "}
              «Alta prioridad» incluye los críticos.
            </p>
          </div>
        }
        filters={
          <>
            <FilterTextField
              type="search"
              name="folio"
              label="Buscar por folio"
              maxLength={80}
              value={params.get("folio") ?? ""}
              resetKey={resetFolio}
              onValueChange={(value) => change({ folio: value.trim() })}
            />
            <Select
              label="Estado"
              value={params.get("state") ?? ""}
              onChange={(event) => change({ state: event.target.value, metric: "" })}
              options={[
                { value: "", label: "Todos" },
                ...Object.entries(STATE_FILTERS).map(([value, label]) => ({ value, label })),
              ]}
            />
            <Select
              label="Prioridad"
              value={params.get("priority") ?? ""}
              onChange={(event) => change({ priority: event.target.value, metric: "" })}
              options={[
                { value: "", label: "Todas" },
                ...Object.entries(PRIORITIES).map(([value, item]) => ({
                  value,
                  label: item.label,
                })),
              ]}
            />
            <Select
              label="Sucursal"
              value={params.get("branchId") ?? ""}
              onChange={(event) => change({ branchId: event.target.value, machineId: "" })}
              options={[
                { value: "", label: "Todas" },
                ...(filterOptions?.branches ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
            />
            <MoreFilters
              active={["machineId", "from", "to"].filter((key) => params.get(key)).length}
            >
              <Select
                label="Máquina"
                value={selectedMachine ?? ""}
                onChange={(event) => change({ machineId: event.target.value })}
                options={[
                  { value: "", label: "Todas" },
                  ...(selectedMachine && !machineName
                    ? [{ value: selectedMachine, label: "Máquina seleccionada" }]
                    : []),
                  ...(filterOptions?.machines ?? [])
                    .filter(
                      (item) => !params.get("branchId") || item.branchId === params.get("branchId"),
                    )
                    .map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
              <FilterRange label="Fecha de reporte">
                <DateField
                  label="Reportado desde"
                  help={null}
                  value={dates.from}
                  onChange={(event) =>
                    changeDate("from", event.target.value, event.target.validity.badInput)
                  }
                />
                <DateField
                  label="Reportado hasta"
                  help={null}
                  value={dates.to}
                  error={rangeError}
                  onChange={(event) =>
                    changeDate("to", event.target.value, event.target.validity.badInput)
                  }
                />
              </FilterRange>
            </MoreFilters>
            {rangeError && active.length === 0 && (
              <Button variant="tertiary" onClick={clear}>
                Limpiar filtros
              </Button>
            )}
          </>
        }
        filterChips={active.map((key) => ({
          id: key,
          label: filterLabels[key],
          onRemove: () => change({ [key]: "" }),
        }))}
        onClearFilters={clear}
        status={
          loading ? (
            <ServiceState kind="loading" title="Cargando tickets" skeleton="list" />
          ) : failure ? (
            <ServiceState {...failure} onRetry={refresh} />
          ) : undefined
        }
        pagination={
          data?.nextCursor && (
            <nav aria-label="Paginación de tickets">
              <ButtonLink
                variant="secondary"
                href={listHref(
                  new URLSearchParams({
                    ...Object.fromEntries(listParams),
                    cursor: data.nextCursor,
                  }),
                )}
              >
                Más tickets
              </ButtonLink>
            </nav>
          )
        }
      >
        <div className="uxd-tickets__toolbar">
          <p>
            {data?.total !== undefined
              ? `${data.total} ${data.total === 1 ? "ticket encontrado" : "tickets encontrados"} · `
              : ""}
            {data ? `${data.items.length} en esta página` : "Sin datos de tickets"}
          </p>
          {compact && view === "lista" && <CompactListNote />}
          <ViewSwitcher label="Vista de tickets" value={view} onChange={changeView} />
        </div>
        {data?.items.length ? (
          <div ref={table}>
            <Table
              caption="Tickets"
              density="compact"
              columns={columns}
              rows={data.items}
              getRowId={(row) => row.id}
              getRowLabel={(row) => row.folio}
              getRowHref={(row) => withOrigin(`${LIST_PATH}/${row.id}`, origin)}
              getRowLinkId={(row) => rowLinkId(row.id)}
              rowLinkLabel="Ver ticket"
              view={view === "bloques" || compact ? "bloques" : "lista"}
            />
          </div>
        ) : (
          <ServiceState
            kind="empty"
            title="Sin tickets"
            message={
              active.length
                ? "No hay tickets que coincidan con estos filtros."
                : "Los reportes de las máquinas autorizadas aparecerán aquí."
            }
          />
        )}
      </ListLayout>
    </PageWidth>
  );
}
