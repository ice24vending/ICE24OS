"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Button,
  Card,
  JobStatus as JobStatusTag,
  ListLayout,
  PageWidth,
  Select,
  Table,
  type TableColumn,
} from "@ice24/ui";
import {
  jobPageSchema,
  jobQuerySchema,
  queueOverviewSchema,
  type AsyncJob,
  type JobPage,
  type JobStatus,
  type QueueOverview,
} from "@ice24/contracts";
import { request, toFailure, type FailureKind } from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { useAccountAccess } from "../account-shell/access-provider";
import { rowLinkId } from "../navigation/return-focus";
import { withOrigin } from "../navigation/deep-links";
import { jobName, jobDate, jobTypes, queueName, statusLabels } from "./model";
export { statusLabels } from "./model";
const subscribe = () => () => undefined;
const age = (seconds: number | null) =>
  seconds === null
    ? "Sin pendientes"
    : seconds < 120
      ? `${seconds} s`
      : seconds < 7200
        ? `${Math.round(seconds / 60)} min`
        : `${Math.round(seconds / 3600)} h`;
const columns: TableColumn<AsyncJob>[] = [
  { id: "job", header: "Trabajo", cell: jobName, mobile: "title" },
  { id: "created", header: "Creado", cell: (job) => jobDate(job.createdAt) },
  { id: "status", header: "Estado", cell: (job) => <JobStatusTag status={job.status} /> },
  { id: "attempts", header: "Intentos", cell: (job) => job.attemptCount + "/" + job.maxAttempts },
  {
    id: "error",
    header: "Código de error",
    cell: (job) => job.errorCode ?? "Sin error",
    priority: "low",
  },
];
export function JobCenter({
  contextId,
  initialPage,
  initialOverview,
  initialFailure,
  initialQuery = "limit=25",
}: {
  contextId: string;
  csrfToken: string;
  initialPage: JobPage | null;
  initialOverview: QueueOverview | null;
  initialFailure: { kind: FailureKind; message: string; correlationId?: string | undefined } | null;
  canAudit: boolean;
  canIntegrationLogs: boolean;
  initialQuery?: string;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { online } = useAccountAccess();
  const [data, setData] = useState(initialPage);
  const [overview, setOverview] = useState(initialOverview);
  const [failure, setFailure] = useState(initialFailure);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(() => new URLSearchParams(initialQuery));
  const active = useRef<AbortController | null>(null);
  const origin = "/jobs?" + query.toString();
  const next = new URLSearchParams(query);
  if (data?.page.nextCursor) next.set("cursor", data.page.nextCursor);
  useEffect(() => {
    document.title = "Centro de trabajos · ICE24 OS";
    const restore = () => window.location.reload();
    window.addEventListener("popstate", restore);
    return () => {
      active.current?.abort();
      window.removeEventListener("popstate", restore);
    };
  }, []);
  const load = useCallback(
    async (nextQuery: URLSearchParams, refreshOverview = false) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const checked = jobQuerySchema.safeParse(Object.fromEntries(nextQuery));
      if (!checked.success) {
        setFailure({ kind: "error", message: "Revisa los filtros del centro de trabajos." });
        setBusy(false);
        return;
      }
      setQuery(nextQuery);
      setBusy(true);
      setFailure(null);
      setData(null);
      const options = {
        cache: "no-store" as const,
        headers: { "x-ice24-workspace-context": contextId },
        signal: controller.signal,
      };
      try {
        const [response, overviewResponse] = await Promise.all([
          request(`/api/jobs?${nextQuery}`, options, "No fue posible consultar los trabajos."),
          refreshOverview
            ? request(
                "/api/jobs?view=overview",
                options,
                "No fue posible actualizar el resumen.",
              ).catch(() => null)
            : null,
        ]);
        const result = jobPageSchema.parse(await response.json());
        const refreshed = overviewResponse
          ? queueOverviewSchema.parse(await overviewResponse.json())
          : null;
        if (controller.signal.aborted) return;
        setData(result);
        if (refreshed) setOverview(refreshed);
        window.history.replaceState(window.history.state, "", `/jobs?${nextQuery}`);
      } catch (cause) {
        if (!controller.signal.aborted) {
          const nextFailure = toFailure(cause, "No fue posible consultar los trabajos.");
          setFailure(nextFailure);
          if (nextFailure.kind === "forbidden" || nextFailure.kind === "session") setOverview(null);
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [contextId],
  );
  const changeFilter = useCallback(
    (name: string, value: string) => {
      const nextQuery = new URLSearchParams(query);
      if (value) nextQuery.set(name, value);
      else nextQuery.delete(name);
      nextQuery.delete("cursor");
      void load(nextQuery);
    },
    [query, load],
  );
  function clearFilters() {
    const nextQuery = new URLSearchParams(query);
    for (const key of ["status", "type", "queue", "accountId", "from", "to", "cursor"])
      nextQuery.delete(key);
    void load(nextQuery);
  }
  const chips = [...query]
    .filter(
      ([key, value]) =>
        value && ["status", "type", "queue", "accountId", "from", "to"].includes(key),
    )
    .map(([key, value]) => ({
      id: key,
      label:
        key === "status"
          ? `Estado: ${statusLabels[value as JobStatus]}`
          : key === "type"
            ? `Tipo: ${jobTypes[value] ?? "Proceso de operación"}`
            : key === "queue"
              ? `Proceso: ${queueName(value)}`
              : key === "accountId"
                ? "Cuenta seleccionada"
                : `${key === "from" ? "Desde" : "Hasta"}: ${jobDate(value)}`,
      // FilterPanel calls this only from a click handler, never while rendering the chips.
      // eslint-disable-next-line react-hooks/refs
      onRemove: () => changeFilter(key, ""),
    }));
  const denied = failure?.kind === "forbidden" || failure?.kind === "session";
  return (
    <PageWidth
      as="main"
      id="main-content"
      className="job-layout"
      aria-label="Centro de trabajos"
      data-page-ready={String(hydrated)}
    >
      <ListLayout
        title="Centro de trabajos"
        description="Consulta los procesos automáticos y revisa los que necesitan atención. Fechas en hora del centro de México."
        actions={
          !denied && (
            <Button
              variant="secondary"
              icon="refresh"
              disabled={busy || !online}
              onClick={() => void load(query, true)}
            >
              Actualizar datos
            </Button>
          )
        }
        summary={
          !denied &&
          overview && (
            <section aria-label="Resumen de trabajos" className="job-overview">
              <Card title="Trabajos">
                <dl>
                  {(Object.keys(statusLabels) as JobStatus[]).map((status) => (
                    <div key={status}>
                      <dt>{statusLabels[status]}</dt>
                      <dd>{overview.jobs[status]}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
              {overview.queues.map((queue) => (
                <Card title={queueName(queue.queue)} key={queue.queue}>
                  <dl>
                    <div>
                      <dt>Pendientes</dt>
                      <dd>{queue.depth}</dd>
                    </div>
                    <div>
                      <dt>Requieren revisión</dt>
                      <dd>{queue.deadLetters}</dd>
                    </div>
                    <div>
                      <dt>Mayor tiempo de espera</dt>
                      <dd>{age(queue.oldestSeconds)}</dd>
                    </div>
                    <div>
                      <dt>Límite de intentos</dt>
                      <dd>{queue.maxAttempts}</dd>
                    </div>
                  </dl>
                </Card>
              ))}
              <Card title="Publicaciones pendientes">
                <dl>
                  <div>
                    <dt>Por publicar</dt>
                    <dd>{overview.outbox.pending}</dd>
                  </div>
                  <div>
                    <dt>Con error</dt>
                    <dd>{overview.outbox.failing}</dd>
                  </div>
                  <div>
                    <dt>Mayor tiempo de espera</dt>
                    <dd>{age(overview.outbox.oldestPendingSeconds)}</dd>
                  </div>
                </dl>
              </Card>
            </section>
          )
        }
        activeFilters={chips.length}
        filterChips={denied ? [] : chips}
        onClearFilters={clearFilters}
        filters={
          !denied && (
            <form
              onSubmit={(event) => event.preventDefault()}
              className="job-filters"
              aria-label="Filtros de trabajos"
            >
              <Select
                label="Estado"
                name="status"
                value={query.get("status") ?? ""}
                onChange={(event) => changeFilter("status", event.target.value)}
                placeholder="Todos los estados"
                options={Object.entries(statusLabels).map(([value, label]) => ({ value, label }))}
              />
              <Select
                label="Tipo de trabajo"
                name="type"
                value={query.get("type") ?? ""}
                onChange={(event) => changeFilter("type", event.target.value)}
                placeholder="Todos los tipos"
                options={[
                  ...(query.has("type") && !jobTypes[query.get("type")!]
                    ? [{ value: query.get("type")!, label: "Proceso de operación" }]
                    : []),
                  ...Object.entries(jobTypes).map(([value, label]) => ({ value, label })),
                ]}
              />
              <Select
                label="Proceso"
                name="queue"
                value={query.get("queue") ?? ""}
                onChange={(event) => changeFilter("queue", event.target.value)}
                placeholder="Todos los procesos"
                options={[
                  ...new Set([
                    ...(overview?.queues.map((queue) => queue.queue) ?? []),
                    ...(query.get("queue") ? [query.get("queue")!] : []),
                  ]),
                ].map((value) => ({ value, label: queueName(value) }))}
              />
            </form>
          )
        }
        status={
          busy ? (
            <ServiceState kind="loading" title="Cargando trabajos…" />
          ) : failure ? (
            <ServiceState
              {...failure}
              onRetry={denied ? undefined : () => void load(query)}
              retryLabel="Reintentar consulta"
            />
          ) : !data?.items.length ? (
            <ServiceState
              kind="empty"
              title="No hay trabajos que coincidan con los filtros."
              message="Limpia los filtros o vuelve más tarde para consultar los procesos automáticos."
            />
          ) : undefined
        }
        pagination={
          data && (
            <nav aria-label="Paginación de trabajos" className="job-actions">
              {query.has("cursor") && (
                <Button disabled={busy || !online} onClick={() => changeFilter("cursor", "")}>
                  Primera página
                </Button>
              )}
              {data.page.hasMore && (
                <Button disabled={busy || !online} onClick={() => void load(next)}>
                  Siguiente
                </Button>
              )}
            </nav>
          )
        }
      >
        {data && (
          <section aria-label="Trabajos">
            <p role="status">
              {data.items.length} trabajos · Página {query.has("cursor") ? "siguiente" : "1"}
            </p>
            <Table
              caption="Trabajos, más recientes primero"
              rows={data.items}
              columns={columns}
              getRowId={(job) => job.id}
              getRowHref={(job) => withOrigin("/jobs/" + job.id, origin)}
              getRowLinkId={(job) => rowLinkId(job.id)}
            />
          </section>
        )}
      </ListLayout>
    </PageWidth>
  );
}
