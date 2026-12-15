"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { MachineOverview } from "@ice24/contracts";
import {
  Button,
  ButtonLink,
  Card,
  ListLayout,
  PageWidth,
  Select,
  StatusTag,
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
import { machineRows, maintenanceDate, OPERATION } from "./model";

function MachineStatus({ row }: { row: MachineOverview }) {
  const status = OPERATION[row.operational_status];
  return (
    <StatusTag tone={status.tone} dimension="Estado operativo">
      {status.label}
    </StatusTag>
  );
}
const columns: TableColumn<MachineOverview>[] = [
  { id: "folio", header: "Folio", cell: (row) => row.machine_code, sortable: true, mono: true },
  { id: "name", header: "Nombre", cell: (row) => row.name, sortable: true, mobile: "title" },
  { id: "branch", header: "Sucursal", cell: (row) => row.branchName, sortable: true },
  {
    id: "status",
    header: "Estado operativo",
    cell: (row) => <MachineStatus row={row} />,
    sortable: true,
  },
  {
    id: "last",
    header: "Último mantenimiento",
    cell: (row) => maintenanceDate(row.lastMaintenanceAt, row.timezone, "Sin registro"),
    sortable: true,
  },
  {
    id: "next",
    header: "Próximo mantenimiento",
    cell: (row) => maintenanceDate(row.nextMaintenanceAt, row.timezone, "Sin programar"),
    sortable: true,
  },
  {
    id: "tickets",
    header: "Tickets abiertos",
    cell: (row) => row.openTickets,
    sortable: true,
    numeric: true,
  },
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
  const visible = machineRows(rows, query, branch, state, sort);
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
    // B: the seven fixed-width columns still read at 992 px (a 1280 px window), so the table is
    // kept there; at 736 px (768 window) status tags overlap, so narrower containers use cards.
    const observer = new ResizeObserver(([entry]) =>
      setCompact((entry?.contentRect.width ?? 0) < 960),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, loading, failure, visible.length]);
  const change = (values: Record<string, string>) =>
    update(values, ["machineId", "cursor", "volverA"]);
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
    { id: "", label: "Total", value: rows.length },
    ...Object.entries(OPERATION).map(([id, { label }]) => ({
      id,
      label,
      value: rows.filter((row) => row.operational_status === id).length,
    })),
  ].filter((item) => item.value > 0 || ["", "available", "out_of_service"].includes(item.id));
  return (
    <PageWidth
      as="main"
      id="main-content"
      aria-label="Máquinas"
      data-page-ready={String(!loading)}
      className="machines-screen"
    >
      <ListLayout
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
          <p>
            {visible.length} {visible.length === 1 ? "máquina" : "máquinas"}
            {updatedAt && <> · Actualizado a las {updatedAt}</>}
          </p>
          {compact && view === "lista" && <CompactListNote />}
          <ViewSwitcher value={view} onChange={changeView} label="Vista de máquinas" />
        </div>
        {rows.length === 200 && (
          <p>Se muestran hasta 200 máquinas. Los filtros se aplican a estas máquinas.</p>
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
              onSortChange={(next) =>
                change({
                  orden: next.columnId,
                  direccion: next.direction === "descending" ? "desc" : "asc",
                })
              }
            />
          </div>
        ) : (
          <section aria-label="Máquinas en bloques" className="machines-grid">
            {visible.map((row) => (
              <Card
                as="article"
                key={row.id}
                icon="machine"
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
                  <MachineStatus row={row} />
                  <p>
                    {row.machine_code} · {row.branchName}
                  </p>
                  <p>
                    Próximo mantenimiento:{" "}
                    {maintenanceDate(row.nextMaintenanceAt, row.timezone, "Sin programar")}
                  </p>
                  <p>Tickets abiertos: {row.openTickets}</p>
                </div>
              </Card>
            ))}
          </section>
        )}
      </ListLayout>
    </PageWidth>
  );
}
