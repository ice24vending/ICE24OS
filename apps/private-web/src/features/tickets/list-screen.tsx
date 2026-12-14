"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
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
  Icon,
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
import { CompactListNote } from "../navigation/compact-list-note";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import {
  FILTER_KEYS,
  LIST_PATH,
  METRICS,
  PRIORITIES,
  TICKET_STATES,
  changeFilters,
  listHref,
  ticketAge,
  ticketQuery,
  ticketState,
  type TicketsAccess,
} from "./model";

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
  const [pending, setPending] = useState(true);
  const loading = !demoOffline && (pending || result?.query !== query);
  const data = result?.query === query ? result.data : undefined;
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
  const clear = () => {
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
        <StatusTag tone={PRIORITIES[row.priority].tone}>{PRIORITIES[row.priority].label}</StatusTag>
      ),
    },
    {
      id: "state",
      header: "Estado",
      cell: (row) => <StatusTag tone={ticketState(row).tone}>{ticketState(row).label}</StatusTag>,
    },
    {
      id: "reporter",
      header: "Reportado por",
      cell: (row) => row.reportedBy?.name ?? "Sin registro",
    },
    {
      id: "age",
      header: "Antigüedad",
      cell: (row) => ticketAge(row.createdAt, data?.summary?.asOf ?? row.createdAt),
    },
    { id: "assigned", header: "Asignado a", cell: (row) => row.assignedTo?.name ?? "Sin asignar" },
  ];
  const selectedMachine = params.get("machineId");
  const machineName = filterOptions?.machines.find((item) => item.id === selectedMachine)?.name;
  const metric = params.get("metric");
  const filterLabels: Record<(typeof FILTER_KEYS)[number], string> = {
    state: `Estado: ${TICKET_STATES[params.get("state") as keyof typeof TICKET_STATES]?.label ?? params.get("state")}`,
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
            <section aria-label="Resumen de tickets" className="uxd-tickets__metrics">
              {Object.entries(METRICS).map(([key, label]) => (
                <Link
                  key={key}
                  href={changeFilters(new URLSearchParams(params), {
                    metric: metric === key ? "" : key,
                    state: "",
                    priority: "",
                  })}
                  scroll={false}
                  replace
                  onClick={(event) => {
                    if (
                      event.defaultPrevented ||
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.altKey ||
                      event.shiftKey
                    )
                      return;
                    event.preventDefault();
                    change({ metric: metric === key ? "" : key, state: "", priority: "" });
                  }}
                  aria-current={metric === key ? "true" : undefined}
                  className="uxd-tickets__metric"
                >
                  <span>{label}</span>
                  <strong>
                    {loading ? "…" : (data?.summary?.[key as keyof typeof METRICS] ?? "—")}
                  </strong>
                  <span className="uxd-tickets__metric-action">
                    <span className={metric === key ? undefined : "ids-visually-hidden"}>
                      {metric === key ? "Quitar filtro" : "Ver tickets"}
                    </span>
                    <Icon name={metric === key ? "close" : "chevron-right"} size={20} />
                  </span>
                </Link>
              ))}
            </section>
            <p className="uxd-tickets__hint">
              Totales de todos tus tickets, sin filtros. «Alta prioridad» incluye los críticos.
            </p>
          </div>
        }
        filters={
          <>
            <Select
              label="Estado"
              value={params.get("state") ?? ""}
              onChange={(event) => change({ state: event.target.value, metric: "" })}
              options={[
                { value: "", label: "Todos" },
                ...Object.entries(TICKET_STATES).map(([value, item]) => ({
                  value,
                  label: item.label,
                })),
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
            {data?.total !== undefined ? `${data.total} tickets encontrados · ` : ""}
            {data ? `${data.items.length} en esta página` : "Sin datos de tickets"}
          </p>
          <ViewSwitcher label="Vista de tickets" value={view} onChange={changeView} />
        </div>
        {data?.items.length ? (
          <div ref={table}>
            {compact && view === "lista" && <CompactListNote items="los tickets" />}
            <Table
              caption="Tickets"
              captionHidden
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
