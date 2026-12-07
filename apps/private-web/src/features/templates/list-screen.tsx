"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Button,
  ButtonLink,
  EmptyState,
  KpiCard,
  ListLayout,
  Pagination,
  PageWidth,
  ReadOnlyIndicator,
  Select,
  StatusTag,
  Table,
  FilterTextField,
  ViewSwitcher,
  type TableColumn,
} from "@ice24/ui";

import { useAccountAccess } from "../account-shell/access-provider";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import { OPERATION, useTemplateStatus, type TemplateData, type TemplateMachine } from "./shared";

const PAGE_SIZE = 4;
const noHydrationChanges = () => () => undefined;
const clientReady = () => true;
const serverReady = () => false;

const COLUMNS: readonly TableColumn<TemplateMachine>[] = [
  {
    id: "code",
    header: "Código",
    cell: (m) => m.code,
    sortValue: (m) => m.code,
    mono: true,
    mobile: "title",
  },
  { id: "name", header: "Máquina", cell: (m) => m.name, sortValue: (m) => m.name },
  { id: "branch", header: "Sucursal", cell: (m) => m.branch, sortValue: (m) => m.branch },
  {
    id: "operation",
    header: "Operación",
    cell: (m) => (
      <StatusTag tone={OPERATION[m.operation].tone}>{OPERATION[m.operation].label}</StatusTag>
    ),
  },
  {
    id: "production",
    header: "Hielo hoy",
    numeric: true,
    sortValue: (m) => m.productionKg,
    cell: (m) => (m.productionKg === null ? "Sin datos" : `${m.productionKg} kg`),
  },
  { id: "service", header: "Último servicio", cell: (m) => m.lastService, priority: "low" },
];

/**
 * List template (F6-09): filters, table → cards on mobile, pagination and every state. Filters
 * and page live in the URL (F6-11): a shared link, «Regresar» from the detail and the browser's
 * back button all show the list as it was.
 */
export function ListScreen({ data }: { data: TemplateData }) {
  const { canWrite, blockedText } = useAccountAccess();
  const pathname = usePathname();
  const update = useFilterQuery(pathname);
  const params = useSearchParams();
  const baseExample = params.get("ejemplo") === "base";
  const hydrated = useSyncExternalStore(noHydrationChanges, clientReady, serverReady);
  const Main = baseExample ? PageWidth : "main";
  const { view, changeView } = useViewPreference("plantillas/lista", baseExample, update);
  const search = params.get("q") ?? "";
  const branch = params.get("ubicacion") ?? "";
  const [filterReset, setFilterReset] = useState(0);
  const page = Math.max(1, Number.parseInt(params.get("pagina") ?? "1", 10) || 1);
  const setPage = (value: number) => update({ pagina: value === 1 ? "" : String(value) });
  const here = `${pathname}${params.size ? `?${params.toString()}` : ""}`;
  const branches = [...new Set(data.machines.map((m) => m.branch))];
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.machines.filter(
      (m) =>
        (!branch || m.branch === branch) &&
        (!term || `${m.code} ${m.name}`.toLowerCase().includes(term)),
    );
  }, [data.machines, search, branch]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount); // A shared link may name a page that no longer exists.
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const clear = () => {
    setFilterReset((value) => value + 1);
    update({ q: "", ubicacion: "", pagina: "" });
  };
  const request = baseExample ? undefined : canWrite ? (
    <ButtonLink href={withOrigin("/plantillas/asistente", here)} icon="plus" variant="primary">
      Solicitar alta
    </ButtonLink>
  ) : (
    <Button icon="plus" disabledReason={blockedText}>
      Solicitar alta
    </Button>
  );
  const status = useTemplateStatus(data, {
    title: "Aún no hay máquinas activas en esta cuenta.",
    message: "Cuando ICE24 valide una solicitud de alta, la máquina aparecerá aquí.",
    action: canWrite ? request : undefined,
  });
  const available = data.machines.filter((m) => m.operation === "available").length;
  return (
    <Main
      {...(baseExample ? { as: "main" as const, variant: "full" as const } : {})}
      id="main-content"
      className={
        baseExample ? "template-screen template-screen--base" : "private-shell template-screen"
      }
      aria-label={baseExample ? "Máquinas" : undefined}
      data-page-ready={baseExample ? String(hydrated) : undefined}
    >
      <ListLayout
        eyebrow={`Plantilla de lista · ${data.accountName}`}
        title="Máquinas"
        description="Equipos de la cuenta con su estado de operación y la producción de hoy."
        actions={baseExample ? <ViewSwitcher value={view} onChange={changeView} /> : request}
        summary={
          status ? undefined : (
            <>
              <KpiCard label="Equipos" value={data.machines.length} period="Ahora" />
              <KpiCard label="Disponibles" value={available} period="Ahora" />
            </>
          )
        }
        filters={
          <>
            <FilterTextField
              resetKey={filterReset}
              label="Buscar"
              placeholder="Código o nombre"
              value={search}
              onValueChange={(value) => update({ q: value, pagina: "" })}
            />
            <Select
              label="Sucursal"
              placeholder="Todas"
              options={branches.map((name) => ({ value: name, label: name }))}
              value={branch}
              onChange={(event) => update({ ubicacion: event.target.value, pagina: "" })}
            />
          </>
        }
        filterChips={[
          ...(search
            ? [
                {
                  id: "q",
                  label: `Búsqueda: ${search}`,
                  onRemove: () => {
                    setFilterReset((value) => value + 1);
                    update({ q: "", pagina: "" });
                  },
                },
              ]
            : []),
          ...(branch
            ? [
                {
                  id: "branch",
                  label: `Sucursal: ${branch}`,
                  onRemove: () => update({ ubicacion: "", pagina: "" }),
                },
              ]
            : []),
        ]}
        onClearFilters={clear}
        banner={data.readOnly ? <ReadOnlyIndicator /> : undefined}
        status={status}
        pagination={
          <Pagination
            page={current}
            pageCount={pageCount}
            totalItems={rows.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        }
      >
        <Table
          caption="Máquinas de la cuenta"
          captionHidden
          columns={COLUMNS}
          rows={shown}
          getRowId={(m) => m.id}
          getRowLabel={(m) => m.code}
          getRowHref={
            baseExample
              ? (m) => withOrigin(`/plantillas/detalle/${encodeURIComponent(m.id)}`, here)
              : undefined
          }
          getRowLinkId={baseExample ? (m) => rowLinkId(m.id) : undefined}
          view={baseExample ? view : undefined}
          rowActions={
            baseExample
              ? undefined
              : (m) => (
                  <ButtonLink
                    icon="document"
                    href={withOrigin(`/plantillas/detalle?machine=${m.id}`, here)}
                    variant="tertiary"
                    size="sm"
                  >
                    Ver<span className="ids-visually-hidden"> {m.code}</span>
                  </ButtonLink>
                )
          }
          empty={
            <EmptyState
              title="No hay máquinas que coincidan con los filtros."
              action={
                <Button icon="close" variant="secondary" onClick={clear}>
                  Limpiar filtros
                </Button>
              }
            />
          }
        />
      </ListLayout>
    </Main>
  );
}
