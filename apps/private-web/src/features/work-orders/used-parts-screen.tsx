"use client";
import type { UsedPartsPage, UsedPartsQuery } from "@ice24/contracts";
import {
  PageWidth,
  PageHeader,
  Table,
  Button,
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
          <form
            key={href(query.page)}
            method="get"
            action={path}
            aria-label="Filtros de piezas"
            className="used-parts-filters"
          >
            <Select
              name="machineId"
              label="Máquina"
              disabled={focused}
              defaultValue={query.machineId ?? ""}
              options={options("Todas las máquinas", page.machines)}
            />
            <Select
              name="branchId"
              label="Sucursal"
              defaultValue={query.branchId ?? ""}
              options={options("Todas las sucursales", page.branches)}
            />
            <DateField name="date" label="Fecha de ejecución" defaultValue={query.date ?? ""} />
            <Checkbox
              name="installed"
              label="Sólo instaladas"
              value="true"
              defaultChecked={!!query.installed}
            />
            <div>
              <Button type="submit" icon="filter">
                Filtrar
              </Button>
              <ButtonLink variant="tertiary" href={path}>
                Limpiar
              </ButtonLink>
            </div>
          </form>
          {!page.items.length ? (
            <SystemState
              kind="empty"
              title="Sin piezas utilizadas"
              message="No hay piezas registradas para esta consulta. Prueba con otra fecha o cambia los filtros."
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
