"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  Button,
  ButtonLink,
  ListLayout,
  FilterRange,
  LiveRegion,
  MoreFilters,
  Select,
  StatusTag,
  Table,
  type TableColumn,
} from "@ice24/ui";
import { auditPageSchema, type AuditEvent, type AuditPage } from "@ice24/contracts";
import {
  request,
  toFailure,
  type Failure,
  type FailureKind,
} from "../../components/system-state/failure";
import { ServiceState } from "../../components/system-state/service-state";
import { useAccountAccess } from "../account-shell/access-provider";
import {
  AUDIT_PAGE_SIZE,
  FILTER_LABELS,
  auditDetailHref,
  auditLocation,
  auditReturn,
  toQuery,
  validateFilters,
  type AuditFilterName,
  type AuditFilters,
  type AuditPagination,
  UUID_FILTERS,
} from "./filters";
import {
  actorLabel,
  auditDate,
  entityLabel,
  operationLabel,
  ENTITY_GROUPS,
  EVENT_GROUPS,
  OUTCOMES,
} from "./labels";
import { AuditPageContent } from "./page-frame";
import { timeZoneLabel } from "../profile/model";

export interface InitialFailure {
  kind: FailureKind;
  message: string;
  correlationId?: string | undefined;
}
const subscribe = () => () => undefined;
export const useAuditReady = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
export function AuditResult({ result }: { result: AuditEvent["result"] }) {
  return (
    <StatusTag
      family="status"
      tone={result === "SUCCESS" ? "success" : "danger"}
      icon={result === "SUCCESS" ? "check" : "warning"}
    >
      {OUTCOMES[result]}
    </StatusTag>
  );
}
/** Account scope reads in the account's zone; global keeps UTC; detail keeps the event's zone. */
const readingZoneText = (zone: string | undefined, global: boolean) =>
  global
    ? "Fechas y filtros en UTC (ámbito global ICE24)."
    : zone === "UTC"
      ? "Fechas y filtros en UTC."
      : zone
        ? `Fechas y filtros en la zona de la cuenta: ${timeZoneLabel(zone)} (${zone}).`
        : "Las fechas usan la zona horaria de cada evento.";
const auditColumns = (zone: string | undefined): TableColumn<AuditEvent>[] => [
  {
    id: "date",
    header: "Fecha",
    cell: (event) => (
      <time
        className="audit-date"
        dateTime={event.occurredAt}
        title={`Zona del evento: ${event.timeZone}`}
      >
        {auditDate(event.occurredAt, zone ?? event.timeZone, true)}
      </time>
    ),
  },
  { id: "actor", header: "Actor", cell: actorLabel },
  {
    id: "event",
    header: "Acción",
    mobile: "title",
    cell: (event) => (
      <>
        <span className="ids-visually-hidden">Ver detalle de </span>
        {operationLabel(event.operation)}
      </>
    ),
  },
  { id: "entity", header: "Entidad", cell: (event) => entityLabel(event.entityType) },
  { id: "result", header: "Resultado", cell: (event) => <AuditResult result={event.result} /> },
];
const ID_FIELDS: AuditFilterName[] = [
  "actorUserId",
  "entityId",
  "correlationId",
  "branchId",
  "machineId",
];

export function AuditViewer({
  contextId,
  initial,
  initialFailure,
  initialFilters,
  initialErrors,
  canGlobal,
  initialPagination = { page: 0, cursors: [null] },
  returnTo,
}: {
  contextId: string;
  initial: AuditPage | null;
  initialFailure: InitialFailure | null;
  initialFilters: AuditFilters;
  initialErrors: Partial<Record<AuditFilterName, string>>;
  canGlobal: boolean;
  initialPagination?: AuditPagination;
  returnTo?: string | undefined;
}) {
  const ready = useAuditReady();
  const { online } = useAccountAccess();
  const [data, setData] = useState(initial);
  const [failure, setFailure] = useState<Failure | InitialFailure | null>(initialFailure);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState(initialFilters);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [errors, setErrors] = useState(initialErrors);
  const [advancedOpen, setAdvancedOpen] = useState(
    ID_FIELDS.some((name) => initialFilters[name] || initialErrors[name]),
  );
  const [pagination, setPagination] = useState(initialPagination);
  const [requested, setRequested] = useState({
    filters: initialFilters,
    pagination: initialPagination,
  });
  const [zone, setZone] = useState(initial?.timeZone);
  const active = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const origin = auditLocation(filters, pagination);
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    const pop = () => window.location.reload();
    window.addEventListener("pageshow", restore);
    window.addEventListener("popstate", pop);
    return () => {
      active.current?.abort();
      if (debounce.current) clearTimeout(debounce.current);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("popstate", pop);
    };
  }, []);
  const load = useCallback(
    async (next: AuditFilters, nextPagination: AuditPagination) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      setBusy(true);
      setFailure(null);
      setRequested({ filters: next, pagination: nextPagination });
      try {
        const params = new URLSearchParams(toQuery(next));
        params.set("limit", String(AUDIT_PAGE_SIZE));
        const cursor = nextPagination.cursors[nextPagination.page];
        if (cursor) params.set("cursor", cursor);
        const response = await request(
          `/api/audit?${params}`,
          {
            cache: "no-store",
            headers: { "x-ice24-workspace-context": contextId },
            signal: controller.signal,
          },
          "No fue posible consultar la auditoría.",
        );
        const result = auditPageSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        setData(result);
        setZone(result.timeZone);
        setPagination(nextPagination);
        setFilters(next);
        const location = new URL(auditLocation(next, nextPagination), window.location.origin);
        if (returnTo) location.searchParams.set("origen", auditReturn(returnTo));
        window.history.replaceState(window.history.state, "", location.pathname + location.search);
      } catch (cause) {
        if (!controller.signal.aborted)
          setFailure(toFailure(cause, "No fue posible consultar la auditoría."));
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [contextId, returnTo],
  );
  function clearFilters() {
    // Scope is the reading context, not a filter. Clearing must not switch a global audit
    // to the active account or change how the civil date inputs are interpreted.
    for (const name of ["from", "to"] as const) {
      const input = form.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement) input.value = "";
    }
    changeFilters(draft.scope === "global" ? { scope: "global" } : {});
  }
  const applyFilters = useCallback(
    (next: AuditFilters, focusError = false) => {
      const checked = validateFilters(next);
      // Native date controls report an empty value while a date is only partly entered.
      // That is an invalid draft, not an instruction to remove the date filter.
      for (const name of ["from", "to"] as const) {
        const input = form.current?.elements.namedItem(name);
        if (input instanceof HTMLInputElement && input.validity.badInput)
          checked.errors[name] = "Completa una fecha válida.";
      }
      setErrors(checked.errors);
      const first = Object.keys(checked.errors)[0];
      if (first && focusError) {
        requestAnimationFrame(() => {
          const input = form.current?.elements.namedItem(first) as HTMLElement | null;
          input?.closest("details")?.setAttribute("open", "");
          input?.focus();
        });
      }
      if (!first) void load(checked.filters, { page: 0, cursors: [null] });
    },
    [load],
  );
  const changeFilters = useCallback(
    (next: AuditFilters, delay = false) => {
      if (debounce.current) clearTimeout(debounce.current);
      // Invalidate a request as soon as a new value is typed, including an invalid draft.
      active.current?.abort();
      setBusy(false);
      setDraft(next);
      if (delay) debounce.current = setTimeout(() => applyFilters(next), 300);
      else applyFilters(next);
    },
    [applyFilters],
  );
  const changeField = useCallback(
    (name: AuditFilterName, value: string, delay = false) => {
      const next = { ...draft };
      if (value) next[name] = value;
      else delete next[name];
      changeFilters(next, delay);
    },
    [draft, changeFilters],
  );
  const removeFilter = useCallback(
    (name: AuditFilterName) => {
      const next = { ...filters };
      delete next[name];
      for (const date of ["from", "to"] as const) {
        const input = form.current?.elements.namedItem(date);
        if (input instanceof HTMLInputElement) input.value = next[date] ?? "";
      }
      changeFilters(next);
    },
    [filters, changeFilters],
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (debounce.current) clearTimeout(debounce.current);
    applyFilters(draft, true);
  }
  const field = (name: AuditFilterName, type = "text") => (
    <div key={name} className="audit-field">
      <label htmlFor={`audit-${name}`}>{FILTER_LABELS[name]}</label>
      <input
        id={`audit-${name}`}
        name={name}
        type={type}
        value={draft[name] ?? ""}
        onChange={(event) => changeField(name, event.target.value, type === "text")}
        maxLength={80}
        placeholder={name === "search" ? "Ej. Archivo subido" : undefined}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={
          [type === "date" ? "audit-zone" : "", errors[name] ? `audit-${name}-error` : ""]
            .filter(Boolean)
            .join(" ") || undefined
        }
      />
      {errors[name] && <small id={`audit-${name}-error`}>{errors[name]}</small>}
    </div>
  );
  const select = (name: "operation" | "entityType", groups: typeof EVENT_GROUPS) => {
    const value = draft[name];
    const unknown =
      value && !groups.some((group) => group.options.some((option) => option.value === value));
    return (
      <Select
        className="audit-field"
        label={FILTER_LABELS[name]}
        id={`audit-${name}`}
        name={name}
        value={value ?? ""}
        onChange={(event) => changeField(name, event.target.value)}
        placeholder={name === "operation" ? "Todos los eventos" : "Todas las entidades"}
        options={
          unknown ? [{ value, label: name === "operation" ? "Otro evento" : "Otro registro" }] : []
        }
        groups={groups}
      />
    );
  };
  const denied = failure?.kind === "forbidden" || failure?.kind === "session";
  const chips = (Object.entries(filters) as [AuditFilterName, string][])
    .filter(([name, value]) => value && name !== "scope")
    .map(([name, value]) => ({
      id: name,
      label: `${FILTER_LABELS[name].replace(/ \(ID(?:, opcional)?\)/u, "")}: ${
        (UUID_FILTERS as readonly string[]).includes(name)
          ? "seleccionado"
          : name === "operation"
            ? operationLabel(value)
            : name === "entityType"
              ? entityLabel(value)
              : name === "result"
                ? OUTCOMES[value as keyof typeof OUTCOMES]
                : value
      }`,
      // FilterPanel calls this only from a click handler, never while rendering the chips.
      // eslint-disable-next-line react-hooks/refs
      onRemove: () => removeFilter(name),
    }));
  const hasErrors = Object.keys(errors).length > 0;
  const hasDraftChanges = (Object.keys({ ...draft, ...filters }) as AuditFilterName[]).some(
    (name) => (draft[name] ?? "") !== (filters[name] ?? ""),
  );
  const status = busy ? (
    <ServiceState kind="loading" title="Cargando eventos…" />
  ) : failure ? (
    <ServiceState
      {...failure}
      onRetry={
        denied
          ? undefined
          : failure.kind === "conflict"
            ? () => window.location.reload()
            : () => void load(requested.filters, requested.pagination)
      }
      retryLabel={failure.kind === "conflict" ? "Recargar página" : "Reintentar"}
    />
  ) : !online && !data ? (
    <ServiceState kind="offline" />
  ) : undefined;
  return (
    <AuditPageContent title="Auditoría" ready={ready}>
      <ListLayout
        title="Eventos de auditoría"
        description="Consulta quién hizo cada cambio y su resultado."
        actions={
          returnTo ? (
            <ButtonLink href={auditReturn(returnTo)} variant="tertiary" icon="chevron-left">
              Volver a la lista
            </ButtonLink>
          ) : undefined
        }
        activeFilters={chips.length}
        filterChips={denied ? [] : chips}
        onClearFilters={clearFilters}
        status={status}
        banner={
          !denied ? (
            <>
              <p id="audit-zone" className="audit-zone">
                {readingZoneText(data?.timeZone ?? zone, draft.scope === "global")}
              </p>
              {!busy && (hasErrors || (hasDraftChanges && !failure)) && (
                <p className="audit-filter-notice" role="status">
                  {hasErrors
                    ? "Corrige los filtros indicados. "
                    : "Los filtros se actualizarán al terminar de escribir. "}
                  {data && !failure
                    ? "Se muestran los resultados de la última consulta válida."
                    : "No se ha realizado una nueva consulta."}
                </p>
              )}
            </>
          ) : undefined
        }
        filters={
          !denied && (
            <form
              ref={form}
              onSubmit={submit}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  event.target instanceof HTMLInputElement &&
                  event.target.type === "text"
                ) {
                  event.preventDefault();
                  if (debounce.current) clearTimeout(debounce.current);
                  applyFilters(draft, true);
                }
              }}
              className="audit-filters"
              aria-label="Filtros de auditoría"
              noValidate
            >
              <LiveRegion as="div" role="alert" className="audit-form-errors">
                {Object.keys(errors).length ? <p>Revisa los filtros indicados.</p> : null}
              </LiveRegion>
              <FilterRange>
                {field("from", "date")}
                {field("to", "date")}
              </FilterRange>
              {field("search")}
              {select("operation", EVENT_GROUPS)}
              <MoreFilters
                active={
                  chips.filter((chip) => !["from", "to", "operation", "search"].includes(chip.id))
                    .length
                }
              >
                {select("entityType", ENTITY_GROUPS)}
                <Select
                  className="audit-field"
                  label="Estado"
                  id="audit-result"
                  name="result"
                  value={draft.result ?? ""}
                  onChange={(event) => changeField("result", event.target.value)}
                  placeholder="Todos los estados"
                  options={Object.entries(OUTCOMES).map(([value, label]) => ({ value, label }))}
                />
                {canGlobal && (
                  <>
                    <Select
                      className="audit-field"
                      label="Ámbito"
                      id="audit-scope"
                      name="scope"
                      value={draft.scope ?? "account"}
                      onChange={(event) =>
                        changeField("scope", event.target.value === "global" ? "global" : "")
                      }
                      options={[
                        { value: "account", label: "Cuenta actual" },
                        { value: "global", label: "Global ICE24" },
                      ]}
                    />
                    {field("accountId")}
                  </>
                )}
                <details
                  className="audit-advanced"
                  open={advancedOpen}
                  onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
                >
                  <summary>Filtros avanzados por identificador</summary>
                  <div className="audit-advanced__fields">
                    {ID_FIELDS.map((name) => field(name))}
                  </div>
                </details>
              </MoreFilters>
              {(hasErrors || hasDraftChanges) && chips.length === 0 && (
                <Button variant="tertiary" icon="close" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              )}
            </form>
          )
        }
        pagination={
          data &&
          !busy &&
          !failure &&
          !!data.items.length && (
            <nav aria-label="Paginación de auditoría" className="audit-actions">
              <Button
                icon="chevron-left"
                variant="secondary"
                disabled={busy || !online || pagination.page === 0}
                onClick={() =>
                  void load(filters, {
                    ...pagination,
                    page: pagination.page - 1,
                    cursors: pagination.cursors.slice(0, pagination.page),
                  })
                }
              >
                Anterior
              </Button>
              <span>Página {pagination.page + 1}</span>
              <Button
                icon="chevron-right"
                variant="secondary"
                disabled={busy || !online || !data.page.hasMore}
                onClick={() =>
                  void load(filters, {
                    page: pagination.page + 1,
                    cursors: [...pagination.cursors, data.page.nextCursor],
                  })
                }
              >
                Siguiente
              </Button>
            </nav>
          )
        }
      >
        {data && !busy && !failure && (
          <section className="audit-results" aria-label="Eventos de auditoría">
            <LiveRegion as="p">
              <span>{`${data.items.length} ${data.items.length === 1 ? "evento" : "eventos"} · Página ${pagination.page + 1}`}</span>{" "}
              · Más recientes primero
            </LiveRegion>
            <Table
              caption="Eventos de auditoría, más recientes primero"
              captionHidden
              className="audit-events"
              scrollable
              rowLinkColumn="event"
              sortMode="server"
              sort={{ columnId: "date", direction: "descending" }}
              columns={auditColumns(data.timeZone)}
              rows={data.items}
              getRowId={(event) => event.id}
              getRowHref={(event) => auditDetailHref(event.id, origin, filters.scope === "global")}
              getRowLinkId={(event) => `audit-${event.id}`}
              empty={
                <ServiceState
                  kind="empty"
                  title="No hay eventos que coincidan con los filtros."
                  message="Prueba con otras fechas o quita los filtros."
                >
                  {chips.length > 0 && (
                    <Button icon="close" variant="tertiary" onClick={clearFilters}>
                      Quitar filtros
                    </Button>
                  )}
                </ServiceState>
              }
            />
          </section>
        )}
      </ListLayout>
    </AuditPageContent>
  );
}
