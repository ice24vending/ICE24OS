"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { BranchOverview, BranchDetail } from "@ice24/contracts";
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
import { toFailure, type Failure } from "../../components/system-state/failure";
import { useAccountAccess } from "../account-shell/access-provider";
import { createEquipmentClient } from "../equipment/configuration-client";
import { withOrigin } from "../navigation/deep-links";
import { listOrigin, rowLinkId } from "../navigation/return-focus";
import { filteredHref, MetricLinks } from "../navigation/metric-links";
import { CompactListNote } from "../navigation/compact-list-note";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import { BranchDetailScreen } from "./detail-screen";
import {
  address,
  branchRows,
  machineTotal,
  OPERATION,
  OUT_OF_SERVICE,
  outOfService,
} from "./model";

const STATE_FILTERS: Record<string, string> = {
  active: "Activas",
  archived: "Archivadas",
  [OUT_OF_SERVICE]: "Con máquinas fuera de servicio",
};
export function BranchStatus({ row }: { row: BranchOverview }) {
  return (
    <StatusTag tone={row.status === "active" ? "success" : "nodata"} dimension="Sucursal">
      {row.status === "active" ? "Activa" : "Archivada"}
    </StatusTag>
  );
}
const columns: TableColumn<BranchOverview>[] = [
  { id: "name", header: "Nombre", cell: (row) => row.data.name, sortable: true, mobile: "title" },
  {
    id: "code",
    header: "Código",
    cell: (row) => row.data.code || "Sin capturar",
    sortable: true,
    mono: true,
  },
  { id: "address", header: "Dirección / ciudad", cell: address, sortable: true },
  {
    id: "machines",
    header: "Máquinas",
    cell: (row) =>
      `${machineTotal(row)} en total · ${row.machineCounts.out_of_service ?? 0} fuera de servicio`,
    sortable: true,
  },
  { id: "responsible", header: "Responsable", cell: (row) => row.responsible, sortable: true },
  { id: "status", header: "Estado", cell: (row) => <BranchStatus row={row} />, sortable: true },
];
export function BranchList({
  rows,
  canCreate,
  refresh,
  loading,
  updatedAt,
  failure,
}: {
  rows: BranchOverview[];
  canCreate: boolean;
  refresh: () => void;
  loading: boolean;
  updatedAt: string;
  failure?: Failure | undefined;
}) {
  const params = useSearchParams();
  const change = useFilterQuery("/branches");
  const { view, changeView } = useViewPreference("branches", true, change);
  const tableContainer = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const query = params.get("q") ?? "";
  const state = params.get("estado") ?? "";
  const [filterReset, setFilterReset] = useState(0);
  const sort: TableSort = {
    columnId: params.get("orden") ?? "name",
    direction: params.get("direccion") === "desc" ? "descending" : "ascending",
  };
  const visible = branchRows(rows, query, state, sort);
  useEffect(() => {
    const element = tableContainer.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    // Browser zoom can reduce the content while the viewport media query stays wide.
    // Reuse Table's approved card presentation; automatic reflow makes no live announcement.
    const observer = new ResizeObserver(([entry]) =>
      setCompact((entry?.contentRect.width ?? 0) < 880),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, loading, failure, visible.length]);
  const origin = listOrigin("/branches", params.toString());
  const href = (row: BranchOverview) => withOrigin(`/branches/${row.id}`, origin);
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
    ...(state
      ? [
          {
            id: "state",
            label: `Estado: ${STATE_FILTERS[state] ?? state}`,
            onRemove: () => change({ estado: "" }),
          },
        ]
      : []),
  ];
  const metric = (id: string, label: string, value: number) => {
    const values = { estado: state === id ? "" : id };
    return {
      id: id || "total",
      label,
      value,
      current: id !== "" && state === id,
      href: filteredHref("/branches", params.toString(), values),
      onSelect: () => change(values),
    };
  };
  return (
    <PageWidth
      as="main"
      id="main-content"
      aria-label="Sucursales"
      data-page-ready={String(!loading)}
      className="branches-screen"
    >
      <ListLayout
        title="Sucursales"
        description="Consulta las ubicaciones y el estado de sus máquinas."
        actions={
          <>
            <Button variant="secondary" icon="refresh" loading={loading} onClick={refresh}>
              Actualizar datos
            </Button>
            {canCreate && (
              <ButtonLink variant="primary" icon="plus" href={withOrigin("/branches/new", origin)}>
                Nueva sucursal
              </ButtonLink>
            )}
          </>
        }
        summary={
          !failure && (
            <MetricLinks
              label="Resumen de sucursales"
              action="Ver sucursales"
              loading={loading}
              items={[
                metric("", "Total", rows.length),
                metric("active", "Activas", rows.filter((row) => row.status === "active").length),
                metric(
                  "archived",
                  "Archivadas",
                  rows.filter((row) => row.status === "archived").length,
                ),
                metric(
                  OUT_OF_SERVICE,
                  "Con máquinas fuera de servicio",
                  rows.filter((row) => outOfService(row) > 0).length,
                ),
              ]}
            />
          )
        }
        filters={
          <>
            <FilterTextField
              resetKey={filterReset}
              label="Buscar sucursales"
              type="search"
              value={query}
              onValueChange={(value) => change({ q: value })}
              placeholder="Nombre, código o ciudad"
            />
            <Select
              label="Estado de la sucursal"
              value={state}
              onChange={(event) => change({ estado: event.target.value })}
              options={[
                { value: "", label: "Todas" },
                ...Object.entries(STATE_FILTERS).map(([value, label]) => ({ value, label })),
              ]}
            />
          </>
        }
        filterChips={filterChips}
        onClearFilters={() => {
          setFilterReset((value) => value + 1);
          change({ q: "", estado: "" });
        }}
        status={
          loading ? (
            <ServiceState kind="loading" skeleton="list" />
          ) : failure ? (
            <ServiceState {...failure} onRetry={refresh} />
          ) : undefined
        }
      >
        <div className="branches-toolbar">
          <p>
            {visible.length} {visible.length === 1 ? "sucursal" : "sucursales"}
            {updatedAt && <> · Actualizado a las {updatedAt}</>}
          </p>
          {compact && view === "lista" && <CompactListNote />}
          <ViewSwitcher value={view} onChange={changeView} label="Vista de sucursales" />
        </div>
        {!visible.length ? (
          <ServiceState
            kind="empty"
            title="Sin sucursales"
            message={
              rows.length
                ? "No hay sucursales que coincidan con estos filtros."
                : "Todavía no hay sucursales en este contexto."
            }
          />
        ) : view === "lista" ? (
          <div ref={tableContainer} className="branches-table">
            <Table
              view={compact ? "bloques" : "lista"}
              caption="Sucursales"
              captionHidden
              columns={columns}
              rows={visible}
              getRowId={(row) => row.id}
              getRowHref={href}
              getRowLabel={(row) => row.data.name}
              getRowLinkId={(row) => rowLinkId(row.id)}
              rowLinkLabel="Ver sucursal"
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
          <section aria-label="Sucursales en bloques" className="branches-grid">
            {visible.map((row) => (
              <Card
                as="article"
                key={row.id}
                title={row.data.name}
                description={[row.data.city, row.data.state].filter(Boolean).join(", ")}
                icon="building"
                footer={
                  <ButtonLink
                    id={rowLinkId(row.id)}
                    data-row-link
                    href={href(row)}
                    variant="secondary"
                    fullWidth
                  >
                    Ver sucursal<span className="ids-visually-hidden"> {row.data.name}</span>
                  </ButtonLink>
                }
              >
                <div className="branches-stack">
                  <BranchStatus row={row} />
                  <p>Responsable: {row.responsible}</p>
                  <strong>
                    {machineTotal(row)} {machineTotal(row) === 1 ? "máquina" : "máquinas"}
                  </strong>
                  <ul className="branches-counts">
                    {Object.entries(row.machineCounts).map(([state, count]) => (
                      <li key={state}>
                        <StatusTag tone={OPERATION[state]?.tone ?? "nodata"}>
                          {count} {OPERATION[state]?.label.toLowerCase() ?? "sin clasificar"}
                        </StatusTag>
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            ))}
          </section>
        )}
      </ListLayout>
    </PageWidth>
  );
}
export function BranchesScreen({
  id,
  create = false,
  contextId,
  csrfToken,
}: {
  id?: string | undefined;
  create?: boolean;
  contextId: string;
  csrfToken: string;
}) {
  const client = useMemo(() => createEquipmentClient(contextId, csrfToken), [contextId, csrfToken]);
  const { canWrite, online, syncMode } = useAccountAccess();
  const [rows, setRows] = useState<BranchOverview[]>([]);
  const [detail, setDetail] = useState<BranchDetail>();
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure>();
  const [updatedAt, setUpdatedAt] = useState("");
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setFailure(undefined);
      try {
        const [access, content] = await Promise.all([
          client.get<{ canManage: boolean; accountWide: boolean; accessMode: string }>(
            "equipment-workspace",
          ),
          create
            ? Promise.resolve(null)
            : client.get<BranchOverview[] | BranchDetail>(
                id ? `branches/${id}/overview` : "branches/overview",
              ),
        ]);
        if (!active) return;
        syncMode(access.accessMode);
        setCanManage(access.canManage && access.accountWide);
        if (Array.isArray(content)) setRows(content);
        else if (content) setDetail(content);
        setUpdatedAt(
          new Intl.DateTimeFormat("es-MX", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "America/Mexico_City",
          }).format(new Date()),
        );
      } catch (error) {
        if (active) {
          setCanManage(false);
          setFailure(toFailure(error, "No fue posible cargar las sucursales."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt, client, create, id, syncMode]);
  const canEdit = canManage && canWrite && online;
  if (id || create)
    return (
      <BranchDetailScreen
        detail={detail}
        create={create}
        canEdit={canEdit}
        loading={loading}
        failure={failure}
        client={client}
        refresh={refresh}
      />
    );
  return (
    <BranchList
      rows={rows}
      canCreate={canEdit}
      refresh={refresh}
      loading={loading}
      updatedAt={updatedAt}
      failure={failure}
    />
  );
}
