"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { BranchOverview, BranchDetail } from "@ice24/contracts";
import {
  Button,
  ButtonLink,
  Card,
  CardSort,
  ListLayout,
  MoreFilters,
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
import { filteredHref, MetricLinks, type MetricLink } from "../navigation/metric-links";
import { CompactListNote } from "../navigation/compact-list-note";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import { BranchDetailScreen } from "./detail-screen";
import {
  branchRows,
  loadBranches,
  machineTotal,
  matchingBranches,
  matchesState,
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
    <StatusTag
      family="status"
      tone={row.status === "active" ? "success" : "nodata"}
      dimension="Sucursal"
    >
      {row.status === "active" ? "Activa" : "Archivada"}
    </StatusTag>
  );
}
const columns: TableColumn<BranchOverview>[] = [
  {
    id: "name",
    header: "Nombre",
    cell: (row) => <strong>{row.data.name}</strong>,
    sortable: true,
    mobile: "title",
  },
  {
    id: "code",
    header: "Código",
    cell: (row) => row.data.code || "Sin capturar",
    sortable: true,
    mono: true,
  },
  {
    id: "address",
    header: "Dirección / ciudad",
    cell: (row) => (
      <>
        {row.data.address}
        <span className="branches-city">
          {[row.data.city || "Ciudad sin capturar", row.data.state].filter(Boolean).join(", ")}
        </span>
      </>
    ),
    sortable: true,
  },
  { id: "responsible", header: "Responsable", cell: (row) => row.responsible, sortable: true },
  { id: "status", header: "Estado", cell: (row) => <BranchStatus row={row} />, sortable: true },
  { id: "machines", header: "Equipos", cell: machineTotal, numeric: true, sortable: true },
  {
    id: OUT_OF_SERVICE,
    header: "Fuera de servicio",
    cell: outOfService,
    numeric: true,
    sortable: true,
  },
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
  const city = params.get("ciudad") ?? "";
  const cities = [...new Set(rows.flatMap((row) => (row.data.city ? [row.data.city] : [])))].sort(
    (a, b) => a.localeCompare(b, "es-MX"),
  );
  const [filterReset, setFilterReset] = useState(0);
  const sort: TableSort = {
    columnId: params.get("orden") ?? "name",
    direction: params.get("direccion") === "desc" ? "descending" : "ascending",
  };
  const changeSort = (next: TableSort) =>
    change({
      orden: next.columnId,
      direccion: next.direction === "descending" ? "desc" : "asc",
    });
  const matching = matchingBranches(rows, query, city);
  const visible = branchRows(matching, state, sort);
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
    ...(city
      ? [{ id: "city", label: `Ciudad: ${city}`, onRemove: () => change({ ciudad: "" }) }]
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
  const metric = (
    id: string,
    label: string,
    accent: NonNullable<MetricLink["accent"]>,
  ): MetricLink => {
    const values = { estado: state === id ? "" : id };
    return {
      id: id || "total",
      label,
      accent,
      value: matching.filter((row) => matchesState(row, id)).length,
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
        filtersFirst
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
                metric("", "Total", { icon: "building", tone: "brand" }),
                metric("active", "Activas", { icon: "check-circle", tone: "success" }),
                metric("archived", "Archivadas", { icon: "archive", tone: "nodata" }),
                metric(OUT_OF_SERVICE, "Con máquinas fuera de servicio", {
                  icon: "danger",
                  tone: "danger",
                }),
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
              placeholder="Nombre, código, ciudad o CP"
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
            <MoreFilters active={city ? 1 : 0}>
              <Select
                label="Ciudad"
                value={city}
                onChange={(event) => change({ ciudad: event.target.value })}
                options={[
                  { value: "", label: "Todas" },
                  ...(city && !cities.includes(city) ? [{ value: city, label: city }] : []),
                  ...cities.map((value) => ({ value, label: value })),
                ]}
              />
            </MoreFilters>
          </>
        }
        filterChips={filterChips}
        onClearFilters={() => {
          setFilterReset((value) => value + 1);
          change({ q: "", estado: "", ciudad: "" });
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
          <div>
            <h2>Sucursales registradas</h2>
            <p>
              {visible.length} {visible.length === 1 ? "sucursal" : "sucursales"}
              {updatedAt && <> · Actualizado a las {updatedAt}</>}
            </p>
            {compact && view === "lista" && <CompactListNote />}
          </div>
          <ViewSwitcher value={view} onChange={changeView} label="Vista de sucursales" />
        </div>
        {visible.length > 0 && view === "bloques" && (
          <CardSort columns={columns} sort={sort} onSortChange={changeSort} />
        )}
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
              density={compact ? "comfortable" : "compact"}
              scrollable={visible.length > 8}
              columns={columns}
              rows={visible}
              getRowId={(row) => row.id}
              getRowHref={href}
              getRowLabel={(row) => row.data.name}
              getRowLinkId={(row) => rowLinkId(row.id)}
              rowLinkLabel="Ver sucursal"
              sort={sort}
              sortMode="server"
              onSortChange={changeSort}
            />
          </div>
        ) : (
          <section aria-label="Sucursales en bloques" className="branches-grid">
            {visible.map((row) => (
              <Card
                as="article"
                padding="md"
                titleAs="h3"
                key={row.id}
                title={row.data.name}
                description={[row.data.city || "Ciudad sin capturar", row.data.state]
                  .filter(Boolean)
                  .join(", ")}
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
                <p>{row.data.address}</p>
                <p>Responsable: {row.responsible}</p>
                <BranchStatus row={row} />
                <dl className="branches-counts">
                  <dt>Equipos</dt>
                  <dd>{machineTotal(row)}</dd>
                  <dt>Fuera de servicio</dt>
                  <dd>{outOfService(row)}</dd>
                </dl>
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
  impact,
  contextId,
  csrfToken,
}: {
  id?: string | undefined;
  create?: boolean;
  impact?: React.ReactNode;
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
            : id
              ? client.get<BranchDetail>(`branches/${id}/overview`)
              : loadBranches(client),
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
        impact={impact}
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
