"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { MachineOverview } from "@ice24/contracts";
import {
  Button,
  ButtonLink,
  Card,
  CardSort,
  ListLayout,
  PageWidth,
  Select,
  Table,
  FilterTextField,
  ViewSwitcher,
  type TableColumn,
  type TableSort,
} from "@ice24/ui";
import { ServiceState } from "../../components/system-state/service-state";
import type { Failure } from "../../components/system-state/failure";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import { withOrigin } from "../navigation/deep-links";
import { listOrigin, rowLinkId } from "../navigation/return-focus";
import { filteredHref, MetricLinks } from "../navigation/metric-links";
import { CompactListNote } from "../navigation/compact-list-note";
import { MachineStatus, machineColumns } from "./machine-columns";
import { machineRows, maintenanceDate, OPERATION } from "./model";

const columns: TableColumn<MachineOverview>[] = [
  ...machineColumns.map((column) => ({ ...column, sortable: true })),
  {
    id: "tickets",
    header: "Tickets abiertos",
    cell: (row) => row.openTickets ?? "Sin datos",
    sortable: true,
    numeric: true,
  },
];

const cardSortColumns = [
  { id: "folio", header: "Folio" },
  { id: "name", header: "Nombre" },
  ...columns.slice(1),
];

export function MachineList({
  rows,
  loading,
  failure,
  updatedAt,
  refresh,
  navigation,
  banner,
  onRequest,
}: {
  rows: readonly MachineOverview[];
  loading: boolean;
  failure?: Failure | undefined;
  updatedAt: string;
  refresh: () => void;
  navigation: ReactNode;
  banner?: ReactNode;
  /** Opens a new machine request; absent without permission to request (UXD-28). */
  onRequest?: (() => void) | undefined;
}) {
  const params = useSearchParams();
  const update = useFilterQuery("/machines");
  const { view, changeView } = useViewPreference("machines", true, update);
  const query = params.get("q") ?? "";
  // `sucursal` belongs to the shell's context-switch deep links, not to list filtering.
  const branch = params.get("sucursalFiltro") ?? "";
  const state = params.get("estado") ?? "";
  const [filterReset, setFilterReset] = useState(0);
  const sort: TableSort = {
    columnId: params.get("orden") ?? "folio",
    direction: params.get("direccion") === "desc" ? "descending" : "ascending",
  };
  const matching = machineRows(rows, query, branch, "", sort);
  const visible = matching.filter((row) => !state || row.operational_status === state);
  // Table rows and cards open the same record carrying the list as read: search, filters, order,
  // view and any other list context. The existing ?machineId entry remains independently available.
  const origin = listOrigin("/machines", params.toString());
  const href = (row: MachineOverview) => withOrigin(`/machines/${row.id}`, origin);
  const branches = [...new Map(rows.map((row) => [row.branch_id, row.branchName])).entries()].sort(
    (a, b) => a[1].localeCompare(b[1], "es-MX"),
  );
  const tableContainer = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const element = tableContainer.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    // Reflow at browser zoom uses the approved Table cards and produces no view announcement.
    // Reserve enough space for the full status, date, ticket count and detail action.
    const observer = new ResizeObserver(([entry]) =>
      setCompact((entry?.contentRect.width ?? 0) < 960),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, loading, failure, visible.length]);
  const change = (values: Record<string, string>) =>
    update(values, ["machineId", "cursor", "volverA"]);
  const changeSort = (next: TableSort) =>
    change({
      orden: next.columnId,
      direccion: next.direction === "descending" ? "desc" : "asc",
    });
  const filterChips = [
    ...(query
      ? [
          {
            id: "q",
            label: `Búsqueda: ${query}`,
            onRemove: () => {
              setFilterReset((value) => value + 1);
              change({ q: "" });
            },
          },
        ]
      : []),
    ...(branch
      ? [
          {
            id: "branch",
            label: `Sucursal: ${branches.find(([id]) => id === branch)?.[1] ?? "seleccionada"}`,
            onRemove: () => change({ sucursalFiltro: "" }),
          },
        ]
      : []),
    ...(state
      ? [
          {
            id: "state",
            label: `Estado: ${OPERATION[state as keyof typeof OPERATION]?.label ?? state}`,
            onRemove: () => change({ estado: "" }),
          },
        ]
      : []),
  ];
  // Every state with machines, so the totals always add up to «Total».
  const metrics = [
    { id: "", label: "Total", value: matching.length },
    ...Object.entries(OPERATION).map(([id, { label }]) => ({
      id,
      label,
      value: matching.filter((row) => row.operational_status === id).length,
    })),
  ].filter(
    (item) =>
      item.value > 0 || ["", "available", "maintenance", "out_of_service", state].includes(item.id),
  );
  return (
    <PageWidth
      as="main"
      id="main-content"
      aria-label="Máquinas"
      data-page-ready={String(!loading)}
      className="machines-screen"
    >
      <ListLayout
        filtersFirst
        title="Máquinas"
        description="Estado y mantenimiento de cada equipo."
        actions={
          <>
            <Button
              variant="secondary"
              icon="refresh"
              loading={loading}
              aria-busy={loading}
              onClick={refresh}
            >
              Actualizar datos
            </Button>
            {/* A new machine starts as a request that ICE24 approves (PRD): say so in the action. */}
            {onRequest && (
              <Button variant="primary" icon="plus" onClick={onRequest}>
                Solicitar alta de máquina
              </Button>
            )}
          </>
        }
        navigation={navigation}
        banner={banner}
        summary={
          !failure && (
            <MetricLinks
              label="Resumen de máquinas"
              action="Ver máquinas"
              loading={loading}
              items={metrics.map((item) => {
                const values = { estado: state === item.id ? "" : item.id };
                return {
                  ...item,
                  accent: {
                    icon:
                      item.id === "maintenance"
                        ? "tool"
                        : item.id === "out_of_service"
                          ? "danger"
                          : "machine",
                    tone: OPERATION[item.id as keyof typeof OPERATION]?.tone ?? "brand",
                  },
                  id: item.id || "total",
                  current: item.id !== "" && state === item.id,
                  href: filteredHref("/machines", params.toString(), values),
                  onSelect: () => change(values),
                };
              })}
            />
          )
        }
        filters={
          <>
            <FilterTextField
              resetKey={filterReset}
              label="Buscar máquinas"
              type="search"
              value={query}
              onValueChange={(value) => change({ q: value })}
              placeholder="Folio, serie o nombre"
            />
            <Select
              label="Sucursal"
              value={branch}
              onChange={(event) => change({ sucursalFiltro: event.target.value })}
              options={[
                { value: "", label: "Todas" },
                ...branches.map(([value, label]) => ({ value, label })),
              ]}
            />
            <Select
              label="Estado operativo"
              value={state}
              onChange={(event) => change({ estado: event.target.value })}
              options={[
                { value: "", label: "Todos" },
                ...Object.entries(OPERATION).map(([value, status]) => ({
                  value,
                  label: status.label,
                })),
              ]}
            />
          </>
        }
        filterChips={filterChips}
        onClearFilters={() => {
          setFilterReset((value) => value + 1);
          change({ q: "", sucursalFiltro: "", estado: "" });
        }}
        status={
          loading ? (
            <ServiceState kind="loading" skeleton="list" />
          ) : failure ? (
            <ServiceState {...failure} onRetry={refresh} />
          ) : undefined
        }
      >
        <div className="machines-toolbar">
          <div>
            <h2>Máquinas registradas</h2>
            <p>
              {visible.length} {visible.length === 1 ? "máquina" : "máquinas"}
              {updatedAt && <> · Actualizado a las {updatedAt}</>}
            </p>
            {compact && view === "lista" && <CompactListNote />}
          </div>
          <ViewSwitcher value={view} onChange={changeView} label="Vista de máquinas" />
        </div>
        {visible.length > 0 && view === "bloques" && (
          <CardSort columns={cardSortColumns} sort={sort} onSortChange={changeSort} />
        )}
        {!visible.length ? (
          <ServiceState
            kind="empty"
            title="Sin máquinas"
            message={
              rows.length
                ? "No hay máquinas que coincidan con estos filtros."
                : "Todavía no hay máquinas en este contexto."
            }
          />
        ) : view === "lista" ? (
          <div ref={tableContainer} className="machines-table">
            <Table
              caption="Máquinas"
              density={compact ? "comfortable" : "compact"}
              scrollable={visible.length > 8}
              captionHidden
              columns={columns}
              rows={visible}
              getRowId={(row) => row.id}
              getRowLabel={(row) => row.name}
              getRowHref={href}
              getRowLinkId={(row) => rowLinkId(row.id)}
              rowLinkLabel="Ver máquina"
              view={compact ? "bloques" : "lista"}
              sort={sort}
              sortMode="server"
              onSortChange={changeSort}
              cardSortColumns={cardSortColumns}
            />
          </div>
        ) : (
          <section aria-label="Máquinas en bloques" className="machines-grid">
            {visible.map((row) => (
              <Card
                as="article"
                key={row.id}
                icon="machine"
                titleAs="h3"
                actions={<MachineStatus row={row} />}
                title={row.name}
                footer={
                  // The card's only link: a visible action, named with the machine for readers.
                  <ButtonLink
                    id={rowLinkId(row.id)}
                    data-row-link
                    href={href(row)}
                    variant="secondary"
                    fullWidth
                  >
                    Ver máquina<span className="ids-visually-hidden"> {row.name}</span>
                  </ButtonLink>
                }
              >
                <div className="machines-stack">
                  <p>
                    {row.machine_code} · {row.branchName}
                  </p>
                  <p>
                    Próximo mantenimiento:{" "}
                    {maintenanceDate(row.nextMaintenanceAt, row.timezone, "Sin fecha")}
                  </p>
                  <p>Tickets abiertos: {row.openTickets ?? "Sin datos"}</p>
                </div>
              </Card>
            ))}
          </section>
        )}
      </ListLayout>
    </PageWidth>
  );
}
