"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useFilterQuery } from "../navigation/use-filter-query";
import type { UsedPartsPage, UsedPartsQuery } from "@ice24/contracts";
import {
  PageWidth,
  PageHeader,
  Table,
  FilterPanel,
  FilterTextField,
  LiveRegion,
  ButtonLink,
  Checkbox,
  DateField,
  Select,
  StatusTag,
  SystemState,
} from "@ice24/ui";

const path = "/maintenance/parts";
const options = (all: string, items: UsedPartsPage["machines"]) => [
  { label: all, value: "" },
  ...items.map(({ id, label }) => ({ value: id, label })),
];
export function UsedPartsScreen({
  page,
  query,
  forbidden,
  focused = false,
}: {
  page: UsedPartsPage | null;
  query: UsedPartsQuery | null;
  forbidden: boolean;
  focused?: boolean;
}) {
  const replace = useFilterQuery(path);
  const [pending, startTransition] = useTransition();
  const [resetKey, setResetKey] = useState(0);
  // Keep each control responsive while Next reads the newly filtered page.
  const [fields, updateFields] = useOptimistic(
    {
      machineId: query?.machineId,
      branchId: query?.branchId,
      date: query?.date,
      installed: query?.installed,
    },
    (current, patch: Record<string, string>) => ({ ...current, ...patch }),
  );
  const change = (values: Record<string, string>) =>
    startTransition(() => {
      updateFields(values);
      replace(values, ["page", "volverA"]);
    });
  const clear = () => {
    setResetKey((key) => key + 1);
    change({ q: "", machineId: "", branchId: "", date: "", installed: "" });
  };
  const chips = [
    ["q", query?.q && `Buscar: ${query.q}`],
    [
      "machineId",
      !focused &&
        query?.machineId &&
        `Máquina: ${page?.machines.find((m) => m.id === query.machineId)?.label ?? "Seleccionada"}`,
    ],
    [
      "branchId",
      query?.branchId &&
        `Sucursal: ${page?.branches.find((b) => b.id === query.branchId)?.label ?? "Seleccionada"}`,
    ],
    ["date", query?.date && `Ejecución: ${query.date.split("-").reverse().join("/")}`],
    ["installed", query?.installed && "Sólo instaladas"],
  ] as const;
  const active = chips.flatMap(([id, label]) =>
    label ? [{ id, label, onRemove: () => change({ [id]: "" }) }] : [],
  );
  const href = (number: number) =>
    path +
    "?" +
    new URLSearchParams(
      Object.entries({ ...query, page: number })
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    );
  return (
    <PageWidth
      as="main"
      id="main-content"
      variant="full"
      className="ids-layout used-parts"
      data-page-ready="true"
    >
      <PageHeader
        title="Insumos y refacciones"
        description="Consulta las piezas utilizadas en órdenes cerradas. La instalación se registra al aprobar la revisión."
      />
      {forbidden ? (
        <SystemState
          kind="forbidden"
          message="Necesitas permiso para consultar las órdenes de mantenimiento."
        />
      ) : !query || !page ? (
        <SystemState
          kind="error"
          message={
            query ? "No se pudieron consultar las piezas." : "Revisa los filtros de la consulta."
          }
          action={<ButtonLink href={path}>Volver a consultar</ButtonLink>}
        />
      ) : (
        <>
          <FilterPanel chips={active} onClear={clear}>
            <form
              className="used-parts-filters"
              aria-label="Filtros de piezas"
              aria-busy={pending}
              onSubmit={(event) => event.preventDefault()}
            >
              <FilterTextField
                type="search"
                name="q"
                label="Buscar"
                placeholder="Pieza, código u orden"
                maxLength={160}
                value={query.q ?? ""}
                resetKey={resetKey}
                onValueChange={(value) => change({ q: value.trim() })}
              />
              <Select
                name="machineId"
                label="Máquina"
                readOnly={focused}
                value={fields.machineId ?? ""}
                onChange={(event) => change({ machineId: event.target.value })}
                options={options("Todas las máquinas", page.machines)}
              />
              <Select
                name="branchId"
                label="Sucursal"
                value={fields.branchId ?? ""}
                onChange={(event) => change({ branchId: event.target.value })}
                options={options("Todas las sucursales", page.branches)}
              />
              <DateField
                name="date"
                label="Fecha de ejecución"
                value={fields.date ?? ""}
                onChange={(event) => change({ date: event.target.value })}
              />
              <Checkbox
                name="installed"
                label="Sólo instaladas"
                value="true"
                checked={!!fields.installed}
                onChange={(event) => change({ installed: event.target.checked ? "true" : "" })}
              />
            </form>
          </FilterPanel>
          <LiveRegion className="ids-visually-hidden">
            {pending
              ? "Actualizando piezas"
              : `Página ${query.page}. Resultados en esta página: ${page.items.length}. ${active.map((c) => c.label).join(". ")}`}
          </LiveRegion>
          {!page.items.length ? (
            <SystemState
              kind="empty"
              title="Sin piezas utilizadas"
              message="No se encontraron piezas. Prueba con otra búsqueda o cambia los filtros."
            />
          ) : (
            <Table
              caption="Piezas utilizadas"
              rows={page.items}
              getRowId={(row) => row.orderId + "-" + row.line}
              columns={[
                {
                  id: "name",
                  header: "Pieza",
                  mobile: "title",
                  cell: ({ part }) => (
                    <>
                      <strong>{part.name}</strong>
                      <br />
                      {part.code}
                    </>
                  ),
                },
                {
                  id: "amount",
                  header: "Cantidad",
                  cell: ({ part }) => (
                    <>
                      {part.quantity} {part.unit}
                      <br />
                      Lote {part.lot || "sin dato"}
                    </>
                  ),
                },
                {
                  id: "machine",
                  header: "Máquina",
                  cell: (row) => (
                    <>
                      {row.machineCode}
                      <br />
                      {row.branchName}
                    </>
                  ),
                },
                {
                  id: "order",
                  header: "Orden",
                  mono: true,
                  cell: (row) => (
                    <>
                      <a href={`/maintenance/work-orders/${row.orderId}`}>{row.folio}</a>
                      <br />
                      <time dateTime={row.date}>{row.date.split("-").reverse().join("/")}</time>
                    </>
                  ),
                },
                {
                  id: "status",
                  header: "Instalación",
                  cell: (row) =>
                    row.installed ? (
                      <StatusTag tone="success">Instalada</StatusTag>
                    ) : row.part.installed ? (
                      <StatusTag tone="warning">Pendiente de revisión</StatusTag>
                    ) : (
                      "Sólo consumo"
                    ),
                },
              ]}
            />
          )}
          {(query.page > 1 || page.hasMore) && (
            <nav aria-label="Páginas de piezas">
              {query.page > 1 && (
                <ButtonLink variant="secondary" href={href(query.page - 1)}>
                  Anterior
                </ButtonLink>
              )}
              {page.hasMore && (
                <ButtonLink variant="secondary" href={href(query.page + 1)}>
                  Siguiente
                </ButtonLink>
              )}
            </nav>
          )}
        </>
      )}
    </PageWidth>
  );
}
