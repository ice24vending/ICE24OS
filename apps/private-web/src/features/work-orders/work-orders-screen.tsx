"use client";
import {
  FilterPanel,
  MoreFilters,
  FilterTextField,
  LiveRegion,
  PageHeader,
  PageWidth,
  type CollectionView,
  type TableSort,
} from "@ice24/ui";
import { MaintenanceNavigation } from "../maintenance/maintenance-navigation";
import { DownloadOrder } from "../sync/download-order";
import { DownloadRoute } from "../sync/download-route";
import { DownloadedOrders } from "../sync/downloaded-orders";
import { ReleaseOrder } from "../sync/release-order";
import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  Button,
  Breadcrumbs,
  ButtonLink,
  Card,
  Icon,
  Select,
  StatusTag,
  SystemState,
  type SystemStateKind,
} from "@ice24/ui";
import {
  workOrderSchema,
  type WorkOrder,
  type WorkOrderDetail,
  type WorkOrderOptions,
} from "@ice24/contracts";
import { useAccountAccess } from "../account-shell/access-provider";
import { useUnsavedChanges, discardUnsavedChanges } from "../context/unsaved-changes";
import { request, toFailure } from "../../components/system-state/failure";
import { useRestoreFocus } from "../../components/use-restore-focus";
import { ORDER_LABELS, WorkOrdersCollection, sortWorkOrders } from "./work-orders-collection";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
import { FROM_PARAM, listBackHref, withOrigin } from "../navigation/deep-links";
import { listOrigin, ReturnLink, rowLinkId } from "../navigation/return-focus";
import { maintenanceReturn } from "../maintenance/detail-navigation";
import { formatOperationalDate } from "../shared/operational-time";
const ACTION_LABELS = {
  notify: "Marcar próximo",
  expire: "Marcar vencido",
  start: "Iniciar orden",
  complete: "Completar",
  observe: "Completar con observaciones",
  reject: "Registrar no conforme",
  correct: "Corregir",
  cancel: "Anular",
  reopen: "Reabrir",
};
const subscribe = () => () => undefined;
export interface WorkOrdersScreenProps {
  collectionView?: CollectionView;
  onViewChange?: (view: CollectionView) => void;
  canDownloadRoute?: boolean;
  needsSource?: boolean;
  mode: "list" | "create" | "detail";
  contextId: string;
  csrfToken: string;
  items?: WorkOrder[];
  detail?: WorkOrderDetail | undefined;
  options?: WorkOrderOptions | undefined;
  nextCursor?: string | null;
  filters?: Record<string, string>;
  sourceTicketFolio?: string | undefined;
  sanitaryHref?: string | undefined;
  machineOptions?: readonly { value: string; label: string }[];
  lockedMachineId?: string | undefined;
  readOnly?: boolean;
  failure?: SystemStateKind | undefined;
  queryString?: string;
  onFiltersChange?: (query: URLSearchParams) => void;
  filtering?: boolean;
  onPresentationChange?: (values: Record<string, string>) => void;
  now?: number;
}
/** Keep router preference outside the presentational screen used by the catalog. */
export function RoutedWorkOrdersScreen(props: WorkOrdersScreenProps) {
  const changeQuery = useFilterQuery("/maintenance/work-orders");
  const { view, changeView } = useViewPreference("work-orders", props.mode === "list", (values) =>
    changeQuery(values, []),
  );
  const params = useSearchParams();
  const [filtering, startTransition] = useTransition();
  return (
    <WorkOrdersScreen
      {...props}
      collectionView={view}
      onViewChange={changeView}
      queryString={params.toString()}
      filtering={filtering}
      onPresentationChange={(values) => changeQuery(values, ["volverA"])}
      onFiltersChange={(query) =>
        startTransition(() =>
          changeQuery({
            ...Object.fromEntries(query),
            folio: query.get("folio") ?? "",
            state: query.get("state") ?? "",
            machineId: query.get("machineId") ?? "",
            assigneeId: query.get("assigneeId") ?? "",
            mostrar: query.get("mostrar") ?? "",
          }),
        )
      }
    />
  );
}
export function WorkOrderTimeline({ events }: { events: WorkOrderDetail["events"] }) {
  return (
    <ol className="maintenance-timeline" aria-label="Línea de estados de la orden">
      {events.map((event) => (
        <li key={event.id}>
          <strong>{event.state ? ORDER_LABELS[event.state] : "Actualización"}</strong>
          <p>{event.reason}</p>
          <time dateTime={event.occurredAt}>
            {formatOperationalDate(event.occurredAt, "America/Mexico_City")}
          </time>
        </li>
      ))}
    </ol>
  );
}
export function WorkOrdersScreen(props: WorkOrdersScreenProps) {
  const access = useAccountAccess();
  const navigationQuery = new URLSearchParams(props.queryString);
  const requestedCount = Number(navigationQuery.get("mostrar"));
  const initialCount =
    Number.isInteger(requestedCount) && requestedCount >= 20 && requestedCount <= 100
      ? requestedCount
      : 20;
  const [visibleCount, setVisibleCount] = useState(initialCount);
  const [showCancelled, setShowCancelled] = useState(navigationQuery.get("anuladas") === "1");
  const initialSort: TableSort | null = navigationQuery.has("orden")
    ? {
        columnId: navigationQuery.get("orden")!,
        direction: navigationQuery.get("direccion") === "desc" ? "descending" : "ascending",
      }
    : null;
  const [sort, setSort] = useState<TableSort | null>(initialSort);
  const presentationSource = ["mostrar", "anuladas", "orden", "direccion"]
    .map((key) => navigationQuery.get(key) ?? "")
    .join("|");
  const [appliedPresentation, setAppliedPresentation] = useState(presentationSource);
  if (appliedPresentation !== presentationSource) {
    setAppliedPresentation(presentationSource);
    setVisibleCount(initialCount);
    setShowCancelled(navigationQuery.get("anuladas") === "1");
    setSort(initialSort);
  }
  const [localView, setLocalView] = useState<CollectionView>("lista");
  const collectionView = props.collectionView ?? localView;
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState<WorkOrder | null>(null);
  const rememberFocus = useRestoreFocus(busy);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  useUnsavedChanges(dirty);
  const blocked = !ready || busy || props.readOnly || !access.canWrite || !access.online;
  const order = props.detail?.order;
  const back = maintenanceReturn(navigationQuery.get(FROM_PARAM));
  const sanitaryList = props.sanitaryHref?.slice(0, props.sanitaryHref.lastIndexOf("/"));
  const sanitaryOrigin =
    sanitaryList && listBackHref(navigationQuery.get(FROM_PARAM), sanitaryList);
  const assignmentSource =
    props.mode === "create" && navigationQuery.get("sourceType") === "activity"
      ? navigationQuery.get("sourceId")
      : null;
  const detailOrigin = order
    ? `/maintenance/work-orders/${order.id}${props.queryString ? `?${props.queryString}` : ""}`
    : back.href;
  const orderHref = (id: string) => withOrigin(`/maintenance/work-orders/${id}`, back.href);
  const startAction = props.detail?.actions.find((action) => action.action === "start");
  const canStart = startAction?.allowed && access.canWrite && !props.readOnly && access.online;
  const otherTechnician = order && access.userId !== order.assigneeId;
  // Action results carry the domain message but no machine-readable reason code.
  const assignmentOnly =
    otherTechnician &&
    startAction?.message === "Solo el técnico responsable con acceso vigente puede iniciar.";
  const syncLink = (
    <ButtonLink
      icon="sync"
      variant={props.mode === "detail" ? "tertiary" : "secondary"}
      href="/maintenance/synchronization"
    >
      Centro de sincronización
    </ButtonLink>
  );
  const executionLink = order && (
    <ButtonLink
      icon="edit"
      variant={canStart ? "secondary" : "primary"}
      id="order-execute"
      data-row-link
      href={withOrigin(`/maintenance/work-orders/${order.id}/execute`, detailOrigin)}
    >
      Consultar ejecución
    </ButtonLink>
  );
  const administrativeActions =
    props.detail?.actions.filter(
      (action) =>
        ["notify", "expire"].includes(action.action) &&
        (action.allowed || action.message !== "No tienes permiso para esta acción."),
    ) ?? [];
  const writeReason = !access.online
    ? "Conéctate para cambiar el estado de la orden."
    : props.readOnly || !access.canWrite
      ? "La cuenta está en modo consulta."
      : undefined;
  async function submit(
    event: FormEvent<HTMLFormElement>,
    kind: "create" | "assignment" | "transitions",
  ) {
    event.preventDefault();
    if (blocked) return;
    rememberFocus();
    const fields = new FormData(event.currentTarget);
    const data =
      kind === "create"
        ? {
            sourceType: props.options!.sourceType,
            sourceId: props.options!.sourceId,
            assigneeId: fields.get("assigneeId"),
            activityCode: fields.get("activityCode"),
            reason: fields.get("reason"),
          }
        : kind === "assignment"
          ? { assigneeId: fields.get("assigneeId"), reason: fields.get("reason") }
          : { action: fields.get("action"), reason: fields.get("reason") ?? "" };
    const payload = JSON.stringify(data);
    if (!attempt.current || attempt.current.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() };
    const form = new FormData();
    form.set("data", payload);
    form.set("key", attempt.current.key);
    form.set("csrfToken", props.csrfToken);
    form.set("version", String(kind === "create" ? props.options!.rowVersion : order!.rowVersion));
    setBusy(true);
    setError("");
    try {
      const response = await request(
        `/api/work-orders${kind === "create" ? "" : `/${order!.id}/${kind}`}`,
        { method: "POST", headers: { "x-ice24-workspace-context": props.contextId }, body: form },
        "No fue posible guardar. Tus datos siguen en el formulario.",
      );
      const result = workOrderSchema.parse(await response.json());
      setSaved(result);
      setDirty(false);
      discardUnsavedChanges();
      attempt.current = null;
    } catch (cause) {
      setError(toFailure(cause, "No fue posible guardar. Reintenta con los mismos datos.").message);
    } finally {
      setBusy(false);
    }
  }
  const defaultView = props.canDownloadRoute ? "assigned" : "pending";
  const appliedQuery = new URLSearchParams(props.queryString);
  for (const key of ["view", "folio", "state", "machineId", "assigneeId", "cursor", "limit"])
    appliedQuery.delete(key);
  for (const [key, value] of Object.entries(props.filters ?? {}))
    if (value) appliedQuery.set(key, value);
  appliedQuery.set("view", props.filters?.view ?? defaultView);
  appliedQuery.set("vista", collectionView);
  if (props.lockedMachineId) appliedQuery.set("machineId", props.lockedMachineId);
  // Presentation can change while filters are still in flight; it must not reset their values.
  const sourceQuery = new URLSearchParams(appliedQuery);
  sourceQuery.delete("vista");
  for (const key of ["mostrar", "anuladas", "orden", "direccion", "volverA"])
    sourceQuery.delete(key);
  const source = `${props.contextId}:${sourceQuery}`;
  const [pendingFilters, setPendingFilters] = useState({ source, query: appliedQuery.toString() });
  if (pendingFilters.source !== source) {
    setPendingFilters({ source, query: appliedQuery.toString() });
    setVisibleCount(initialCount);
  }
  const filterQuery = new URLSearchParams(
    pendingFilters.source === source ? pendingFilters.query : appliedQuery,
  );
  filterQuery.set("vista", collectionView);
  if (sort) {
    filterQuery.set("orden", sort.columnId);
    filterQuery.set("direccion", sort.direction === "descending" ? "desc" : "asc");
  } else {
    filterQuery.delete("orden");
    filterQuery.delete("direccion");
  }
  if (navigationQuery.has("anuladas") || showCancelled)
    filterQuery.set("anuladas", showCancelled ? "1" : "0");
  const appliedView = filterQuery.get("view") ?? defaultView;
  const applyFilters = (next: URLSearchParams) => {
    next.delete("cursor");
    next.delete("mostrar");
    next.set("vista", collectionView);
    if (props.lockedMachineId) next.set("machineId", props.lockedMachineId);
    setPendingFilters({ source, query: next.toString() });
    setVisibleCount(20);
    props.onFiltersChange?.(next);
  };
  const changeFilter = (key: string, value: string) => {
    const next = new URLSearchParams(filterQuery);
    if (value) next.set(key, value);
    else next.delete(key);
    applyFilters(next);
  };
  const [resetFolio, setResetFolio] = useState(0);
  const [localFolio, setLocalFolio] = useState("");
  const clearFilters = () => {
    setResetFolio((key) => key + 1);
    const next = new URLSearchParams(filterQuery);
    for (const key of [
      "folio",
      "state",
      "machineId",
      ...(!props.canDownloadRoute ? ["assigneeId"] : []),
    ])
      next.delete(key);
    applyFilters(next);
  };
  const machineOptions = props.machineOptions ?? [
    ...new Map(
      (props.items ?? []).map((item) => [
        item.machineId,
        {
          value: item.machineId,
          label: item.machineCode,
        },
      ]),
    ).values(),
  ];
  const assigneeOptions = [
    ...new Map(
      (props.items ?? []).map((item) => [
        item.assigneeId,
        {
          value: item.assigneeId,
          label: item.assigneeName,
        },
      ]),
    ).values(),
  ];
  const filterChips = [
    ...(filterQuery.get("folio")
      ? [{ id: "folio", label: `Folio: ${filterQuery.get("folio")}` }]
      : []),
    ...(filterQuery.get("state")
      ? [
          {
            id: "state",
            label: `Estado: ${ORDER_LABELS[filterQuery.get("state") as keyof typeof ORDER_LABELS]}`,
          },
        ]
      : []),
    ...(filterQuery.get("machineId") && !props.lockedMachineId
      ? [
          {
            id: "machineId",
            label: `Máquina: ${machineOptions.find((option) => option.value === filterQuery.get("machineId"))?.label ?? "Máquina seleccionada"}`,
          },
        ]
      : []),
    ...(!props.canDownloadRoute && filterQuery.get("assigneeId")
      ? [
          {
            id: "assigneeId",
            label: `Responsable: ${assigneeOptions.find((option) => option.value === filterQuery.get("assigneeId"))?.label ?? "Responsable seleccionado"}`,
          },
        ]
      : []),
  ].map((chip) => ({ ...chip, onRemove: () => changeFilter(chip.id, "") }));
  const loadedItems = props.items ?? [];
  const originQuery = new URLSearchParams(filterQuery);
  originQuery.set("mostrar", String(visibleCount));
  originQuery.set("anuladas", showCancelled ? "1" : "0");
  const origin = listOrigin("/maintenance/work-orders", originQuery);
  const sortedItems = sortWorkOrders(loadedItems, sort);
  const visibleItems =
    collectionView === "bloques" ? sortedItems : sortedItems.slice(0, visibleCount);
  const nextPageQuery = new URLSearchParams(originQuery);
  nextPageQuery.delete("mostrar");
  if (props.nextCursor) nextPageQuery.set("cursor", props.nextCursor);
  const shownCount = visibleItems.filter(
    (item) => showCancelled || item.state !== "cancelled",
  ).length;
  const reason = (
    <>
      <label htmlFor="order-reason">Motivo *</label>
      <textarea id="order-reason" name="reason" required minLength={5} maxLength={1000} />
    </>
  );
  const technicians = props.options?.technicians ?? [];
  const technicianSelect = (
    <Select
      label="Técnico responsable"
      name="assigneeId"
      required
      defaultValue={order?.assigneeId ?? ""}
      options={[
        { value: "", label: "Selecciona un técnico" },
        ...technicians.map((t) => ({ value: t.id, label: t.name })),
      ]}
    />
  );
  const title =
    props.mode === "create"
      ? "Asignar técnico"
      : props.mode === "detail"
        ? "Detalle de la orden"
        : "Órdenes de trabajo";
  return (
    <PageWidth
      as="main"
      variant={props.mode === "create" ? "reading" : "full"}
      id="main-content"
      className={`ids-layout work-orders-screen${props.mode === "list" ? "" : " tickets-screen"}`}
      aria-busy={props.mode === "list" ? props.filtering || undefined : undefined}
      data-work-orders-ready={ready ? "true" : "false"}
      data-page-ready={String(ready && !props.filtering)}
      data-page-breadcrumbs={props.mode !== "list" ? "true" : undefined}
    >
      {props.mode !== "list" && (
        <Breadcrumbs
          className="ids-detail-layout__crumbs--with-back"
          items={[
            { label: "Mantenimiento", href: "/maintenance" },
            { label: "Órdenes", href: "/maintenance/work-orders" },
            { label: order?.folio ?? title },
          ]}
        />
      )}
      <PageHeader
        operational={props.mode === "list" || props.mode === "detail"}
        title={title}
        eyebrow={props.mode === "detail" ? order?.folio : undefined}
        backLink={
          props.mode !== "list" ? (
            <ReturnLink
              href={back.href}
              listName={back.label}
              linkId={rowLinkId(
                order?.id ?? (assignmentSource ? `asignar-${assignmentSource}` : "new-order"),
              )}
            />
          ) : undefined
        }
        description={props.mode === "list" ? "Consulta fechas límite y responsables." : undefined}
        navigation={<MaintenanceNavigation current="orders" />}
        actions={
          <>
            {/* Starting is the technician's first step: by the title, not under the whole order
                on a phone (UXD-28). */}
            {props.mode === "detail" &&
              order &&
              !saved &&
              (canStart ? (
                <form onSubmit={(event) => void submit(event, "transitions")}>
                  <input type="hidden" name="action" value="start" />
                  <Button
                    icon="play"
                    variant="primary"
                    type="submit"
                    disabled={blocked}
                    disabledReason={writeReason}
                  >
                    Iniciar orden
                  </Button>
                </form>
              ) : (
                executionLink
              ))}
            {props.mode !== "detail" && syncLink}
          </>
        }
      />
      {props.mode === "detail" && (!order || saved) && syncLink}
      {props.readOnly && <SystemState kind="read_only" />}
      {/* Read once by the alert; moving focus here too made NVDA read it twice (SR-03). */}
      <LiveRegion role="alert" data-announcement="order-error">
        {error}
      </LiveRegion>
      {!access.online && props.mode === "list" ? (
        <>
          <FilterTextField
            type="search"
            label="Buscar por folio"
            maxLength={80}
            value={localFolio}
            onValueChange={setLocalFolio}
          />
          <DownloadedOrders filters={{ folio: localFolio.trim() }} />
        </>
      ) : saved ? (
        <Card title="Orden guardada">
          <p>
            {saved.folio} · {ORDER_LABELS[saved.state]}
          </p>
          <ButtonLink icon="document" variant="secondary" href={orderHref(saved.id)}>
            Ver orden actualizada
          </ButtonLink>
        </Card>
      ) : props.failure ? (
        <SystemState
          kind={props.failure}
          action={
            <ButtonLink
              icon={
                props.failure === "forbidden"
                  ? props.mode === "list"
                    ? "home"
                    : "list"
                  : "refresh"
              }
              variant="secondary"
              href={
                props.failure === "forbidden" && props.mode === "list"
                  ? "/summary"
                  : "/maintenance/work-orders"
              }
            >
              {props.failure === "forbidden"
                ? props.mode === "list"
                  ? "Ir al resumen"
                  : "Consultar órdenes"
                : "Volver a intentar"}
            </ButtonLink>
          }
        />
      ) : props.mode === "create" && props.needsSource ? (
        <SystemState
          kind="empty"
          title="Elige el origen de la orden"
          message="Para asignar un técnico, elige un ticket o una actividad programada."
          action={
            <>
              <ButtonLink icon="document" variant="secondary" href="/maintenance/tickets">
                Tickets
              </ButtonLink>
              <ButtonLink icon="list" variant="secondary" href="/maintenance?view=list">
                Lista de actividades
              </ButtonLink>
            </>
          }
        />
      ) : props.mode === "create" && props.options ? (
        <>
          <p>
            {props.options.machineCode} · Solo se muestran técnicos con acceso vigente. La
            definición de la plantilla queda guardada en la orden.
          </p>
          {props.options.existingOrderId ? (
            <Card title="Este origen ya tiene una orden">
              <ButtonLink
                icon="document"
                variant="secondary"
                href={orderHref(props.options.existingOrderId)}
              >
                Ver orden existente
              </ButtonLink>
            </Card>
          ) : (
            <form
              onSubmit={(event) => void submit(event, "create")}
              onChange={() => setDirty(true)}
              aria-busy={busy}
            >
              <fieldset disabled={blocked}>
                <legend>Datos de asignación</legend>
                {technicianSelect}
                <Select
                  label="Actividad de la plantilla"
                  name="activityCode"
                  required
                  options={[
                    { value: "", label: "Selecciona una actividad" },
                    ...props.options.activities.map((a) => ({ value: a.code, label: a.name })),
                  ]}
                />
                {reason}
                <Button
                  icon="plus"
                  variant="primary"
                  type="submit"
                  disabled={blocked || !technicians.length || !props.options.activities.length}
                >
                  {busy ? "Guardando…" : "Crear orden y asignar"}
                </Button>
              </fieldset>
              {!technicians.length && (
                <p>No hay técnicos elegibles. Revisa sus accesos a esta sucursal o máquina.</p>
              )}
              {!props.options.activities.length && (
                <p>
                  La plantilla no tiene actividades de mantenimiento. Debe publicarse una versión
                  con su definición.
                </p>
              )}
            </form>
          )}
        </>
      ) : order && props.detail ? (
        <div className="ids-detail-layout__body ids-detail-layout__body--aside">
          <div className="ids-detail-layout__main">
            <Card title="Datos de la orden">
              {props.detail.installationPending && (
                <p>
                  <StatusTag tone="warning">Instalación pendiente de revisión</StatusTag>
                </p>
              )}
              <StatusTag
                tone={
                  order.state === "nonconforming"
                    ? "danger"
                    : order.state === "completed"
                      ? "success"
                      : order.state === "with_observations" || order.state === "overdue"
                        ? "warning"
                        : "info"
                }
              >
                {ORDER_LABELS[order.state]}
              </StatusTag>
              <dl className="work-order-data">
                <div>
                  <dt>Máquina</dt>
                  <dd>{order.machineCode}</dd>
                </div>
                <div>
                  <dt>Actividad</dt>
                  <dd>{order.definition.name}</dd>
                </div>
                <div>
                  <dt>Responsable</dt>
                  <dd>{order.assigneeName}</dd>
                </div>
                <div>
                  <dt>Fecha límite</dt>
                  <dd>
                    {order.dueAt
                      ? `${formatOperationalDate(order.dueAt, "America/Mexico_City")} (Ciudad de México)`
                      : "Sin fecha programada"}
                  </dd>
                </div>
                <div>
                  <dt>Plantilla</dt>
                  <dd>v{order.templateVersion}</dd>
                </div>
                <div>
                  <dt>Versión de orden</dt>
                  <dd>{order.rowVersion}</dd>
                </div>
              </dl>
              {props.sanitaryHref && (
                <div className="work-order-origin">
                  <ButtonLink
                    icon="drop"
                    variant="secondary"
                    href={
                      sanitaryOrigin && sanitaryOrigin !== sanitaryList
                        ? withOrigin(props.sanitaryHref, sanitaryOrigin)
                        : props.sanitaryHref
                    }
                  >
                    Ver registro sanitario y evidencia
                  </ButtonLink>
                </div>
              )}
              {order.ticketId && (
                <div className="work-order-origin">
                  <ButtonLink
                    id={rowLinkId(order.ticketId)}
                    data-row-link
                    icon="document"
                    variant="secondary"
                    href={withOrigin(
                      `/maintenance/tickets/${order.ticketId}?fromOrder=${order.id}`,
                      detailOrigin,
                    )}
                  >
                    Ver ticket {props.sourceTicketFolio ?? "de origen"}
                  </ButtonLink>
                </div>
              )}
            </Card>
            <Card title="Procedimiento y requisitos">
              <p>
                {order.definition.procedure ||
                  "La versión de plantilla usada no define un procedimiento adicional."}
              </p>
              <h3>Pasos</h3>
              <ul>
                {order.definition.checklist.map((item) => (
                  <li key={item.code}>
                    {item.label}
                    {item.required ? " · Obligatorio" : ""}
                  </li>
                ))}
              </ul>
              <h3>Evidencia de cierre</h3>
              <p>
                {order.definition.evidenceRules.required
                  ? `Mínimo ${order.definition.evidenceRules.minimumFiles} archivos requeridos.`
                  : "Sin archivos obligatorios en esta versión."}
              </p>
              <h3>Piezas previstas</h3>
              {order.definition.plannedParts?.length ? (
                <ul>
                  {order.definition.plannedParts.map((part) => (
                    <li key={part.code}>
                      {part.name}: {part.quantity} {part.unit}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Sin piezas previstas en esta versión de plantilla.</p>
              )}
            </Card>
            <Card title="Seguimiento">
              <WorkOrderTimeline events={props.detail.events} />
            </Card>
          </div>
          <aside className="ids-detail-layout__aside" aria-label="Acciones de la orden">
            <Card title="Acciones disponibles">
              {startAction && !startAction.allowed && (
                <aside className="work-order-consultation" aria-label="Modo consulta">
                  <Icon name="info" />
                  <p>
                    {assignmentOnly ? (
                      <>
                        <strong>Sólo consulta.</strong> {order.assigneeName} tiene asignada esta
                        orden y es quien puede iniciarla.
                      </>
                    ) : (
                      <>
                        <strong>Modo consulta.</strong> {startAction.message}
                        {otherTechnician &&
                          ` Solo el técnico asignado (${order.assigneeName}) puede iniciar esta orden.`}
                        {" Puedes consultar la ejecución y sus requisitos."}
                      </>
                    )}
                  </p>
                </aside>
              )}
              <section className="work-order-action-group" aria-labelledby="order-execution-title">
                <h3 id="order-execution-title">Ejecución y seguimiento</h3>
                <p className="work-order-action-help">
                  El cierre requiere completar la ejecución y sus evidencias.
                </p>
                <div className="work-order-action-links">
                  {canStart && executionLink}
                  {order.state === "in_progress" && (
                    <ButtonLink
                      icon="check-circle"
                      variant="secondary"
                      id="order-close"
                      data-row-link
                      href={withOrigin(`/maintenance/work-orders/${order.id}/close`, detailOrigin)}
                    >
                      Revisar cierre
                    </ButtonLink>
                  )}
                  {["completed", "with_observations", "nonconforming", "corrected"].includes(
                    order.state,
                  ) && (
                    <ButtonLink
                      icon="compare"
                      variant="secondary"
                      id="order-review"
                      data-row-link
                      href={withOrigin(`/maintenance/work-orders/${order.id}/review`, detailOrigin)}
                    >
                      Revisar y corregir
                    </ButtonLink>
                  )}
                  {syncLink}
                </div>
              </section>
              {administrativeActions.length > 0 && (
                <section
                  className="work-order-action-group work-order-action-group--secondary"
                  aria-labelledby="order-administration-title"
                >
                  <h3 id="order-administration-title">Administración del estado</h3>
                  <div className="work-order-administrative-actions">
                    {administrativeActions.map((action) => (
                      <form
                        className="work-order-action-item"
                        key={action.action}
                        onSubmit={(event) => void submit(event, "transitions")}
                      >
                        <input type="hidden" name="action" value={action.action} />
                        <Button
                          icon={action.action === "notify" ? "clock" : "warning"}
                          variant="secondary"
                          type="submit"
                          disabled={blocked || !action.allowed}
                          disabledReason={!action.allowed ? action.message : writeReason}
                        >
                          {ACTION_LABELS[action.action]}
                        </Button>
                      </form>
                    ))}
                  </div>
                </section>
              )}
            </Card>
            <DownloadOrder order={order} contextId={props.contextId} csrfToken={props.csrfToken} />
            {props.detail?.offlineLease && (
              <p>
                Descarga reservada para el dispositivo {props.detail.offlineLease.deviceId}. Vigente
                hasta{" "}
                {new Date(props.detail.offlineLease.expiresAt).toLocaleString("es-MX", {
                  timeZone: "America/Mexico_City",
                })}{" "}
                (hora de Ciudad de México).
              </p>
            )}
            {props.detail?.canReleaseOffline && (
              <ReleaseOrder
                order={order}
                contextId={props.contextId}
                csrfToken={props.csrfToken}
                disabled={!!blocked}
              />
            )}
            {props.detail.canReassign && (
              <Card title="Cambiar técnico antes de iniciar">
                <form
                  onSubmit={(event) => void submit(event, "assignment")}
                  onChange={() => setDirty(true)}
                >
                  <fieldset disabled={blocked}>
                    {technicianSelect}
                    {reason}
                    <Button
                      icon="user-plus"
                      variant="secondary"
                      type="submit"
                      disabled={blocked || !technicians.length}
                    >
                      Cambiar responsable
                    </Button>
                  </fieldset>
                </form>
              </Card>
            )}
          </aside>
        </div>
      ) : props.mode === "list" ? (
        <>
          <div className="work-order-search">
            <div className="work-order-search__fields">
              {" "}
              <FilterPanel chips={filterChips} onClear={clearFilters}>
                <form
                  className="maintenance-filters work-order-filters"
                  aria-label="Filtrar órdenes"
                  aria-busy={!ready || props.filtering}
                  onSubmit={(event) => event.preventDefault()}
                >
                  <input type="hidden" name="vista" value={collectionView} />
                  {props.filters?.limit && (
                    <input type="hidden" name="limit" value={props.filters.limit} />
                  )}
                  <FilterTextField
                    type="search"
                    label="Buscar por folio"
                    name="folio"
                    disabled={!ready}
                    maxLength={80}
                    value={filterQuery.get("folio") ?? ""}
                    resetKey={resetFolio}
                    onValueChange={(value) => changeFilter("folio", value.trim())}
                  />
                  <Select
                    label="Alcance de órdenes"
                    disabled={!ready}
                    name="view"
                    value={appliedView}
                    onChange={(event) => changeFilter("view", event.target.value)}
                    options={[
                      { value: "assigned", label: "Asignadas" },
                      { value: "pending", label: "Pendientes de iniciar" },
                      { value: "downloaded", label: "Descargadas" },
                    ]}
                  />
                  <Select
                    label="Estado"
                    disabled={!ready}
                    name="state"
                    value={filterQuery.get("state") ?? ""}
                    onChange={(event) => changeFilter("state", event.target.value)}
                    options={[
                      { value: "", label: "Todos" },
                      ...Object.entries(ORDER_LABELS).map(([value, label]) => ({ value, label })),
                    ]}
                  />
                  <Select
                    label="Máquina"
                    disabled={!ready}
                    name="machineId"
                    readOnly={!!props.lockedMachineId}
                    value={filterQuery.get("machineId") ?? ""}
                    onChange={(event) => changeFilter("machineId", event.target.value)}
                    options={[{ value: "", label: "Todas" }, ...machineOptions]}
                  />
                  {!props.canDownloadRoute && (
                    <MoreFilters active={filterQuery.get("assigneeId") ? 1 : 0}>
                      {" "}
                      <Select
                        label="Responsable"
                        disabled={!ready}
                        name="assigneeId"
                        value={filterQuery.get("assigneeId") ?? ""}
                        onChange={(event) => changeFilter("assigneeId", event.target.value)}
                        options={[
                          { value: "", label: "Todos" },
                          ...(filterQuery.get("assigneeId") &&
                          !(props.items ?? []).some(
                            (item) => item.assigneeId === filterQuery.get("assigneeId"),
                          )
                            ? [
                                {
                                  value: filterQuery.get("assigneeId")!,
                                  label: "Responsable seleccionado",
                                },
                              ]
                            : []),
                          ...assigneeOptions,
                        ]}
                      />
                    </MoreFilters>
                  )}
                </form>
              </FilterPanel>
              <div className="work-order-filter-summary">
                {props.lockedMachineId && (
                  <p>
                    La máquina está fijada por el contexto activo; cámbiala desde el selector de
                    contexto.
                  </p>
                )}
              </div>
              <LiveRegion className="work-order-filter-status">
                {props.filtering ? "Actualizando órdenes…" : ""}
              </LiveRegion>
              {appliedView !== "downloaded" && (
                <p role="status" className="work-order-count">
                  Mostrando {shownCount} de {loadedItems.length}{" "}
                  {loadedItems.length === 1 ? "orden cargada" : "órdenes cargadas"} en esta página
                  {props.nextCursor ? "; hay más páginas." : "."}
                </p>
              )}
            </div>{" "}
            {props.canDownloadRoute &&
              process.env.NEXT_PUBLIC_ICE24_OFFLINE_SHELL === "1" &&
              appliedView === "assigned" && (
                <DownloadRoute
                  key={`${props.contextId}:${access.userId}`}
                  contextId={props.contextId}
                  csrfToken={props.csrfToken}
                />
              )}
          </div>
          {appliedView === "downloaded" && (
            <DownloadedOrders filters={Object.fromEntries(filterQuery)} />
          )}
          {appliedView === "downloaded" ? null : !props.items?.length ? (
            <SystemState kind="empty" message="No hay órdenes con estos filtros en tu contexto." />
          ) : (
            <section aria-label="Órdenes de trabajo" className="work-order-list">
              <WorkOrdersCollection
                items={visibleItems}
                loadedItems={loadedItems}
                now={props.now}
                getOrderHref={(item) => withOrigin(`/maintenance/work-orders/${item.id}`, origin)}
                getOrderLinkId={(item) => rowLinkId(item.id)}
                sort={sort}
                onSortChange={(next) => {
                  setSort(next);
                  props.onPresentationChange?.({
                    orden: next.columnId,
                    direccion: next.direction === "descending" ? "desc" : "asc",
                  });
                }}
                view={collectionView}
                onViewChange={props.onViewChange ?? setLocalView}
                showCancelled={showCancelled}
                onShowCancelledChange={(value) => {
                  setShowCancelled(value);
                  props.onPresentationChange?.({ anuladas: value ? "1" : "0" });
                }}
                actions={(item) => (
                  <DownloadOrder
                    order={item}
                    compact
                    contextId={props.contextId}
                    csrfToken={props.csrfToken}
                  />
                )}
              />
              {collectionView === "lista" && visibleCount < props.items.length && (
                <Button
                  icon="plus"
                  variant="secondary"
                  disabled={!ready}
                  onClick={() => {
                    const nextCount = Math.min(visibleCount + 20, loadedItems.length, 100);
                    setVisibleCount(nextCount);
                    props.onPresentationChange?.({ mostrar: String(nextCount) });
                  }}
                >
                  Cargar más órdenes
                </Button>
              )}
            </section>
          )}
          {props.nextCursor && visibleItems.length >= loadedItems.length && (
            <ButtonLink
              icon="chevron-right"
              variant="secondary"
              href={`/maintenance/work-orders?${nextPageQuery}`}
            >
              Siguiente página
            </ButtonLink>
          )}
        </>
      ) : (
        <SystemState kind="error" />
      )}
    </PageWidth>
  );
}
