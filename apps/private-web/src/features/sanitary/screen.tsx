"use client";

import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  DetailLayout,
  Dialog,
  EmptyState,
  FilterTextField,
  ListLayout,
  LiveRegion,
  PageWidth,
  Select,
  StatusTag,
  Table,
  ViewSwitcher,
  type TableColumn,
} from "@ice24/ui";
import { withOrigin } from "../navigation/deep-links";
import { ServiceState } from "../../components/system-state/service-state";
import { SectionTabs } from "../navigation/section-tabs";
import { SANITARY_SECTIONS, sanitaryPath } from "../navigation/destinations";
import { filteredHref, MetricLinks } from "../navigation/metric-links";
import { listOrigin, ReturnLink, rowLinkId } from "../navigation/return-focus";
import { useFilterQuery } from "../navigation/use-filter-query";
import { useViewPreference } from "../navigation/use-view-preference";
import { formatCivilDate } from "../shared/operational-time";
import {
  ActionFeedback,
  useTemplateAction,
  useTemplateStatus,
  type TemplateData,
} from "../templates/shared";
import { compareReading, type Reading, type Result, type SanitaryRecord } from "./model";

interface ScreenProps {
  current: (typeof SANITARY_SECTIONS)[number];
  data: TemplateData;
}
const subscribe = () => () => undefined;
const useReady = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
const empty = { title: "Sin registros", message: "No hay datos de ejemplo para esta selección." };
const referenceLabel = "referencia, sin validar";

function ResultTag({ result }: { result: Result }) {
  return (
    <StatusTag tone={result.tone} dimension="Resultado">
      {result.label}
    </StatusTag>
  );
}

function Measurements({ readings }: { readings: Reading[] }) {
  return (
    <dl className="template-summary">
      {readings.map((reading) => {
        const { parameter, value, unit, reference } = reading;
        return (
          <div key={parameter}>
            <dt>{parameter}</dt>
            <dd>
              <strong>{value === null ? "Sin lectura" : `${value} ${unit}`}</strong> ·{" "}
              <ResultTag result={compareReading(reading)} />
            </dd>
            <dd>
              {reference ? (
                <>
                  {reference.min === undefined ? "Hasta " : `${reference.min} a `}
                  {reference.max} {unit} · {referenceLabel}
                  <br />
                  {reference.source}
                </>
              ) : (
                "Sin límite verificado"
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Reuse Plantillas' simulated reading. Only the idempotency key travels, never record data. */
function ExampleReading({ data, rows }: { data: TemplateData; rows: SanitaryRecord[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const action = useTemplateAction(data, "reading");
  const row = rows.find((item) => item.id === selected) ?? rows[0];
  if (!row?.readings) return null;
  const close = () => setOpen(false);
  return (
    <>
      <Button
        icon="plus"
        onClick={() => {
          action.reset();
          setOpen(true);
        }}
      >
        Nueva lectura
      </Button>
      <Dialog
        title="Lectura de ejemplo"
        open={open}
        onClose={close}
        dismissible={!action.sending}
        description="Datos ficticios. La simulación no guarda datos ni modifica la bitácora."
        footer={
          action.result ? (
            <Button onClick={close}>Listo</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={close} disabled={action.sending}>
                Cancelar
              </Button>
              <Button
                loading={action.sending}
                disabledReason={action.blocked}
                onClick={() => void action.send()}
              >
                Simular registro
              </Button>
            </>
          )
        }
      >
        <LiveRegion as="div">
          {action.result && (
            <Banner title="Registro simulado" tone="success" titleAs="p">
              Folio de ejemplo {action.result.folio} · {row.machine.name}
            </Banner>
          )}
        </LiveRegion>
        <ActionFeedback
          failure={action.failure}
          onRetry={() => void action.send()}
          onRefresh={action.reset}
        />
        {!action.result && (
          <>
            <Select
              label="Máquina"
              value={row.id}
              disabled={action.sending}
              options={rows.map((item) => ({
                value: item.id,
                label: `${item.machine.branch} · ${item.machine.name}`,
              }))}
              onChange={(event) => {
                action.reset();
                setSelected(event.target.value);
              }}
            />
            <p>{row.fields["Punto de muestreo"]}</p>
            <Measurements readings={row.readings} />
          </>
        )}
      </Dialog>
    </>
  );
}

const columns: TableColumn<SanitaryRecord>[] = [
  {
    id: "registro",
    header: "Registro",
    mobile: "title",
    sortValue: (r) => r.title,
    cell: (r) => (
      <>
        <strong>{r.title}</strong>
        <br />
        {r.type}
        {r.order && ` · ${r.order.folio}`}
      </>
    ),
  },
  {
    id: "ubicacion",
    header: "Sucursal y máquina",
    sortValue: (r) => r.machine.branch,
    cell: (r) => (
      <>
        <strong>{r.machine.branch}</strong>
        <br />
        {r.machine.name}
      </>
    ),
  },
  { id: "fecha", header: "Fecha", sortValue: (r) => r.date, cell: (r) => formatCivilDate(r.date) },
  { id: "resultado", header: "Resultado", cell: (r) => <ResultTag result={r.result} /> },
];

export function SanitaryList({
  current,
  data,
  rows,
  canRegister,
}: ScreenProps & { rows: SanitaryRecord[]; canRegister: boolean }) {
  const path = sanitaryPath(current.key);
  const params = useSearchParams();
  const change = useFilterQuery(path);
  const { view, changeView } = useViewPreference(path.slice(1), true, change);
  const [reset, setReset] = useState(0);
  const q = params.get("q") ?? "";
  const branch = params.get("ubicacion") ?? "";
  const type = params.get("tipo") ?? "";
  const outcome = params.get("resultado") ?? "";
  const origin = listOrigin(path, params.toString());
  const status = useTemplateStatus(data, empty);
  const options = (values: string[]) =>
    [...new Set(values)].map((value) => ({ label: value, value }));
  const matches = rows.filter(
    (r) =>
      (!branch || r.machine.branch === branch) &&
      (!type || r.type === type) &&
      [r.title, r.machine.name, r.machine.code, r.responsible, r.order?.folio]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const visible = matches.filter((r) => !outcome || r.result.label === outcome);
  const resetFilters = () => {
    setReset((n) => n + 1);
    change({ q: "", ubicacion: "", tipo: "", resultado: "" });
  };
  const results = [...new Set(rows.map((item) => item.result.label))];
  const ready = useReady();
  if (data.failure?.kind === "forbidden")
    return (
      <PageWidth as="main" id="main-content" data-page-ready={String(ready)}>
        <h1>Acceso restringido</h1>
        <ServiceState
          kind="forbidden"
          message="Tu rol no permite consultar estos registros en esta cuenta."
        />
      </PageWidth>
    );
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="template-screen template-screen--base"
      data-page-ready={String(ready)}
    >
      <ListLayout
        eyebrow="Control sanitario"
        title={current.label}
        description={
          <>
            <strong>Datos ficticios.</strong>{" "}
            {current.key === "bitacora"
              ? "Frecuencia de ejemplo cada 4 días, sin validez oficial."
              : current.key === "analisis"
                ? "Semáforo de referencia, sin validar. Sin validez oficial."
                : "Consulta el hallazgo, la acción correctiva y el cierre."}
          </>
        }
        navigation={
          <SectionTabs
            destinations={SANITARY_SECTIONS.map((item) => item.key)}
            label="Control sanitario"
            items={SANITARY_SECTIONS.map((item) => ({
              href: sanitaryPath(item.key),
              label: item.tab,
              icon: item.icon,
              current: item.key === current.key,
            }))}
          />
        }
        actions={
          <>
            <ViewSwitcher value={view} onChange={changeView} />
            {canRegister && current.key === "bitacora" && (
              <ExampleReading data={data} rows={rows.filter((row) => row.readings)} />
            )}
          </>
        }
        filtersFirst
        filters={
          !status && (
            <>
              <FilterTextField
                label="Buscar"
                placeholder="Registro o máquina"
                resetKey={reset}
                value={q}
                onValueChange={(value) => change({ q: value })}
              />
              <Select
                label="Sucursal"
                placeholder="Todas"
                options={options(rows.map((row) => row.machine.branch))}
                value={branch}
                onChange={(event) => change({ ubicacion: event.target.value })}
              />
              <Select
                label="Tipo de registro"
                placeholder="Todos"
                options={options(rows.map((row) => row.type))}
                value={type}
                onChange={(event) => change({ tipo: event.target.value })}
              />
            </>
          )
        }
        filterChips={Object.entries({ q, ubicacion: branch, tipo: type, resultado: outcome })
          .filter(([, value]) => value)
          .map(([id, label]) => ({
            id,
            label,
            onRemove: () => {
              if (id === "q") setReset((n) => n + 1);
              change({ [id]: "" });
            },
          }))}
        onClearFilters={resetFilters}
        summary={
          !status &&
          results.length > 1 && (
            <MetricLinks
              label="Registros por resultado"
              action="Ver registros"
              items={["", ...results].map((result) => {
                const values = { resultado: outcome === result ? "" : result };
                return {
                  id: result || "total",
                  label: result || "Total",
                  current: !!result && outcome === result,
                  href: filteredHref(path, params.toString(), values),
                  onSelect: () => change(values),
                  value: matches.filter((r) => !result || r.result.label === result).length,
                };
              })}
            />
          )
        }
        status={status}
      >
        <Table
          caption={current.label}
          captionHidden
          columns={columns}
          rows={visible}
          getRowId={(r) => r.id}
          getRowLabel={(r) => `${r.title} · ${r.machine.name}`}
          getRowLinkId={(r) => rowLinkId(r.id)}
          getRowHref={(r) => withOrigin(`${path}/${r.id}`, origin)}
          rowLinkLabel="Ver registro"
          view={view}
          sort={{
            columnId: params.get("orden") ?? "fecha",
            direction: params.get("direccion") === "asc" ? "ascending" : "descending",
          }}
          onSortChange={(next) =>
            change({
              orden: next.columnId,
              direccion: next.direction === "ascending" ? "asc" : "desc",
            })
          }
          empty={
            <EmptyState
              title={rows.length ? "Sin coincidencias" : empty.title}
              action={
                rows.length ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </ListLayout>
    </PageWidth>
  );
}

export function SanitaryDetail({
  current,
  data,
  entry,
  backHref,
}: ScreenProps & { entry: SanitaryRecord | undefined; backHref: string }) {
  const status = useTemplateStatus(data, empty);
  return (
    <PageWidth
      as="main"
      variant="reading"
      id="main-content"
      className="template-screen template-screen--base"
      data-page-ready={String(useReady())}
      data-page-breadcrumbs="true"
    >
      <DetailLayout
        title={entry?.title ?? current.label}
        identifier="Control sanitario · Datos ficticios"
        backLink={
          <ReturnLink
            href={backHref}
            linkId={rowLinkId(entry?.id ?? "missing")}
            listName={current.label}
          />
        }
        breadcrumbs={[{ label: current.label, href: backHref }, { label: entry?.title ?? "Ficha" }]}
        description={
          entry && `${entry.machine.branch} · ${entry.machine.name} · ${entry.machine.code}`
        }
        statuses={entry && <ResultTag result={entry.result} />}
        status={status}
        summary={
          entry && (
            <>
              <Card title="Datos del registro" icon="document">
                <dl className="template-summary">
                  {Object.entries({
                    Tipo: entry.type,
                    Fecha: formatCivilDate(entry.date),
                    Responsable: entry.responsible,
                    ...entry.fields,
                  }).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
              {entry.readings && (
                <Card
                  title="Parámetros y referencias"
                  icon="drop"
                  description="Comparación ilustrativa sin validez oficial."
                >
                  <Measurements readings={entry.readings} />
                </Card>
              )}
            </>
          )
        }
        aside={
          entry && (
            <Card
              title="Evidencia y seguimiento"
              icon="list"
              footer={
                entry.order && (
                  <ButtonLink
                    href={withOrigin(`/maintenance/work-orders/${entry.order.id}`, backHref)}
                    variant="secondary"
                    icon="tool"
                  >
                    Ver orden {entry.order.folio}
                  </ButtonLink>
                )
              }
            >
              <dl className="template-summary">
                <div>
                  <dt>{entry.section === "analisis" ? "Informe" : "Evidencia"}</dt>
                  <dd>{entry.evidence}</dd>
                </div>
                <div>
                  <dt>
                    {entry.section === "verificaciones" ? "Acción correctiva" : "Seguimiento"}
                  </dt>
                  <dd>{entry.followUp}</dd>
                </div>
              </dl>
            </Card>
          )
        }
      />
    </PageWidth>
  );
}
