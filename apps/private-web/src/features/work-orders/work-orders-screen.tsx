"use client";
import { FilterPanel, LiveRegion, PageHeader, PageWidth, type CollectionView } from "@ice24/ui";
import { MaintenanceNavigation } from "../maintenance/maintenance-navigation";
import { DownloadOrder } from "../sync/download-order";
import { DownloadRoute } from "../sync/download-route";
import { DownloadedOrders } from "../sync/downloaded-orders";
import { ReleaseOrder } from "../sync/release-order";
import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  Button,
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
import { ORDER_LABELS, WorkOrdersCollection, byAttention } from "./work-orders-collection";
import { useViewPreference } from "../navigation/use-view-preference";
import { useFilterQuery } from "../navigation/use-filter-query";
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
  machineOptions?: readonly { value: string; label: string }[];
  lockedMachineId?: string | undefined;
  readOnly?: boolean;
  failure?: SystemStateKind | undefined;
  queryString?: string;
  onFiltersChange?: (query: URLSearchParams) => void;
  filtering?: boolean;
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
      onFiltersChange={(query) =>
        startTransition(() =>
          changeQuery({
            ...Object.fromEntries(query),
            state: query.get("state") ?? "",
            machineId: query.get("machineId") ?? "",
            assigneeId: query.get("assigneeId") ?? "",
          }),
        )
      }
    />
  );
}
export function WorkOrderTimeline({ events }: { events: WorkOrderDetail["events"] }) {
  return (
    <ol aria-label="Línea de estados de la orden">
      {events.map((event) => (
        <li key={event.id}>
          <strong>{event.state ? ORDER_LABELS[event.state] : "Actualización"}</strong>
          <p>{event.reason}</p>
          <time dateTime={event.occurredAt}>
            {new Intl.DateTimeFormat("es-MX", {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: "America/Mexico_City",
            }).format(new Date(event.occurredAt))}
          </time>
        </li>
      ))}
    </ol>
  );
}
export function WorkOrdersScreen(props: WorkOrdersScreenProps) {
  const access = useAccountAccess();
  const [visibleCount, setVisibleCount] = useState(20);
  const [showCancelled, setShowCancelled] = useState(false);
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
  const startAction = props.detail?.actions.find((action) => action.action === "start");
  const administrativeActions =
    props.detail?.actions.filter((action) => ["notify", "expire"].includes(action.action)) ?? [];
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
  for (const key of ["view", "state", "machineId", "assigneeId", "cursor", "limit"])
    appliedQuery.delete(key);
  for (const [key, value] of Object.entries(props.filters ?? {}))
    if (value) appliedQuery.set(key, value);
  appliedQuery.set("view", props.filters?.view ?? defaultView);
  appliedQuery.set("vista", collectionView);
  if (props.lockedMachineId) appliedQuery.set("machineId", props.lockedMachineId);
  // Presentation can change while filters are still in flight; it must not reset their values.
  const sourceQuery = new URLSearchParams(appliedQuery);
  sourceQuery.delete("vista");
  const source = `${props.contextId}:${sourceQuery}`;
  const [pendingFilters, setPendingFilters] = useState({ source, query: appliedQuery.toString() });
  if (pendingFilters.source !== source) {
    setPendingFilters({ source, query: appliedQuery.toString() });
    setVisibleCount(20);
  }
  const filterQuery = new URLSearchParams(
    pendingFilters.source === source ? pendingFilters.query : appliedQuery,
  );
  filterQuery.set("vista", collectionView);
  const appliedView = filterQuery.get("view") ?? defaultView;
  const applyFilters = (next: URLSearchParams) => {
    next.delete("cursor");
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
  const clearFilters = () => {
    const next = new URLSearchParams(filterQuery);
    for (const key of ["state", "machineId", ...(!props.canDownloadRoute ? ["assigneeId"] : [])])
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
  const visibleItems = [...loadedItems].sort(byAttention).slice(0, visibleCount);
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
      variant={props.mode === "list" ? "full" : "reading"}
      id="main-content"
      className={`ids-layout work-orders-screen${props.mode === "list" ? "" : " tickets-screen"}`}
      aria-busy={props.mode === "list" ? props.filtering || undefined : undefined}
      data-work-orders-ready={ready ? "true" : "false"}
    >
      <PageHeader
        title={title}
        description={
          props.mode === "list"
            ? "Consulta las órdenes de trabajo, su estado, su fecha límite y su responsable."
            : undefined
        }
        navigation={<MaintenanceNavigation current="orders" />}
        actions={
          <ButtonLink icon="sync" variant="secondary" href="/maintenance/synchronization">
            Centro de sincronización
          </ButtonLink>
        }
      />
      {props.readOnly && <SystemState kind="read_only" />}
      {/* Read once by the alert; moving focus here too made NVDA read it twice (SR-03). */}
      <LiveRegion role="alert" data-announcement="order-error">
        {error}
      </LiveRegion>
      {!access.online && props.mode === "list" ? (
        <DownloadedOrders />
      ) : saved ? (
        <Card title="Orden guardada">
          <p>
            {saved.folio} · {ORDER_LABELS[saved.state]}
          </p>
          <ButtonLink
            icon="document"
            variant="secondary"
            href={`/maintenance/work-orders/${saved.id}`}
          >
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
                  : "Volver a órdenes"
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
                href={`/maintenance/work-orders/${props.options.existingOrderId}`}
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
        <>
          <Card title={order.folio}>
            <StatusTag
              tone={
                order.state === "overdue" || order.state === "nonconforming" ? "warning" : "info"
              }
            >
              {ORDER_LABELS[order.state]}
            </StatusTag>
            <p>
              {order.machineCode} · {order.definition.name}
            </p>
            <p>Responsable: {order.assigneeName}</p>
            <p>
              Plantilla v{order.templateVersion} · Versión de orden {order.rowVersion}
            </p>
            {order.ticketId && (
              <div className="work-order-origin">
                <StatusTag tone="info">
                  Ticket origen{props.sourceTicketFolio ? ` · ${props.sourceTicketFolio}` : ""}
                </StatusTag>
                <ButtonLink
                  icon="document"
                  variant="secondary"
                  href={`/maintenance/tickets/${order.ticketId}?fromOrder=${order.id}`}
                >
                  Ver reporte original
                </ButtonLink>
              </div>
            )}
          </Card>
          <Card title="Procedimiento y requisitos">
            <p>
              {order.definition.procedure ||
                "La versión de plantilla usada no define un procedimiento adicional."}
            </p>
            <h3>Checklist</h3>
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
          <Card title="Acciones disponibles">
            {startAction && !startAction.allowed && (
              <aside className="work-order-consultation" aria-label="Modo consulta">
                <Icon name="info" />
                <p>
                  <strong>Modo consulta.</strong> {startAction.message}
                  {access.userId !== order.assigneeId &&
                    " Solo el técnico asignado puede iniciar esta orden."}
                  {" Puedes consultar la ejecución y sus requisitos."}
                </p>
              </aside>
            )}
            <section className="work-order-action-group" aria-labelledby="order-execution-title">
              <h3 id="order-execution-title">Ejecución y seguimiento</h3>
              <p className="work-order-action-help">
                El cierre requiere completar la ejecución y sus evidencias.
              </p>
              <div className="work-order-action-links">
                {startAction?.allowed && (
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
                )}
                <ButtonLink
                  icon="edit"
                  variant={startAction?.allowed ? "secondary" : "primary"}
                  href={`/maintenance/work-orders/${order.id}/execute`}
                >
                  Consultar ejecución
                </ButtonLink>
                {order.state === "in_progress" && (
                  <ButtonLink
                    icon="check-circle"
                    variant="secondary"
                    href={`/maintenance/work-orders/${order.id}/close`}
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
                    href={`/maintenance/work-orders/${order.id}/review`}
                  >
                    Revisar y corregir
                  </ButtonLink>
                )}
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
          <Card title="Seguimiento">
            <WorkOrderTimeline events={props.detail.events} />
          </Card>
        </>
      ) : props.mode === "list" ? (
        <>
          {props.canDownloadRoute &&
            process.env.NEXT_PUBLIC_ICE24_OFFLINE_SHELL === "1" &&
            appliedView === "assigned" && (
              <DownloadRoute
                key={`${props.contextId}:${access.userId}`}
                contextId={props.contextId}
                csrfToken={props.csrfToken}
              />
            )}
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
          {appliedView === "downloaded" && <DownloadedOrders />}
          {appliedView === "downloaded" ? null : !props.items?.length ? (
            <SystemState kind="empty" message="No hay órdenes con estos filtros en tu contexto." />
          ) : (
            <section aria-label="Órdenes de trabajo" className="work-order-list">
              <WorkOrdersCollection
                items={visibleItems}
                view={collectionView}
                onViewChange={props.onViewChange ?? setLocalView}
                showCancelled={showCancelled}
                onShowCancelledChange={setShowCancelled}
                actions={(item) => (
                  <DownloadOrder
                    order={item}
                    compact
                    contextId={props.contextId}
                    csrfToken={props.csrfToken}
                  />
                )}
              />
              {visibleCount < props.items.length && (
                <Button
                  icon="plus"
                  variant="secondary"
                  disabled={!ready}
                  onClick={() => setVisibleCount((count) => count + 20)}
                >
                  Cargar más órdenes
                </Button>
              )}
            </section>
          )}
          {props.nextCursor && visibleCount >= (props.items?.length ?? 0) && (
            <ButtonLink
              icon="chevron-right"
              variant="secondary"
              href={`/maintenance/work-orders?${new URLSearchParams({ ...Object.fromEntries(filterQuery), cursor: props.nextCursor })}`}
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
