"use client";
import { useId, useState, type ReactNode } from "react";
import {
  Button,
  Icon,
  RowIdentity,
  ButtonLink,
  StatusTag,
  Table,
  ViewSwitcher,
  type CollectionView,
  type StatusTone,
  type TableColumn,
  type TableSort,
} from "@ice24/ui";
import { orderPriority, type WorkOrder } from "@ice24/contracts";
import { useViewPreference } from "../navigation/use-view-preference";
import { formatOperationalDate } from "../shared/operational-time";

export const ORDER_LABELS = {
  scheduled: "Programado",
  upcoming: "Próximo",
  overdue: "Vencido",
  in_progress: "En atención",
  completed: "Completado",
  with_observations: "Con observaciones",
  nonconforming: "No conforme",
  corrected: "Corregido",
  cancelled: "Anulado",
};
/** Visual progress, not an ordered transition path. See docs/qa/UXD-23/board-state-map.md. */
export const ORDER_GROUPS = [
  "Pendientes de iniciar",
  "En atención",
  "Con seguimiento",
  "Correcciones registradas",
  "Cierre conforme",
  "Anuladas",
] as const;
const CANCELLED_GROUP = 5;
const PROGRESS_GROUP = {
  scheduled: 0,
  upcoming: 0,
  overdue: 0,
  in_progress: 1,
  with_observations: 2,
  nonconforming: 2,
  corrected: 3,
  completed: 4,
  cancelled: CANCELLED_GROUP,
} satisfies Record<WorkOrder["state"], number>;
const GROUP_DESCRIPTIONS = [
  "Programadas, próximas o vencidas que aún no se inician.",
  "Ejecución en curso, incluidas las órdenes reabiertas.",
  "Cierres con observaciones o resultado no conforme.",
  "Correcciones versionadas. Consulta el resultado en la ejecución.",
  "Cierres con resultado conforme y evidencia registrada.",
  "Órdenes anuladas; su historial se conserva.",
] as const;
const STATE_TONES = {
  scheduled: "nodata",
  upcoming: "info",
  overdue: "warning",
  in_progress: "info",
  completed: "success",
  with_observations: "warning",
  nonconforming: "danger",
  corrected: "info",
  cancelled: "nodata",
} satisfies Record<WorkOrder["state"], StatusTone>;
const GROUP_TONES = ["neutral", "info", "info", "info", "success", "neutral"] as const;
const PRIORITY: Record<string, { label: string; tone: StatusTone; rank: number }> = {
  critical: { label: "Crítica", tone: "danger", rank: 0 },
  high: { label: "Alta", tone: "warning", rank: 1 },
  medium: { label: "Media", tone: "info", rank: 2 },
  low: { label: "Baja", tone: "info", rank: 3 },
};
/** A priority or due date never changes the progress column. */
export function orderGroup(order: WorkOrder) {
  return PROGRESS_GROUP[order.state];
}
export const byAttention = (a: WorkOrder, b: WorkOrder) =>
  orderGroup(a) - orderGroup(b) ||
  Number(orderPriority(b) === "critical") - Number(orderPriority(a) === "critical") ||
  (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
  a.folio.localeCompare(b.folio, "es-MX", { numeric: true });

const ORDER_ZONE = "America/Mexico_City";
const orderTime = new Intl.DateTimeFormat("es-MX", {
  timeZone: ORDER_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function Deadline({
  order,
  now,
  card = false,
}: {
  order: WorkOrder;
  now: number | undefined;
  card?: boolean;
}) {
  if (!order.dueAt) return <span>{card ? "Fecha límite: Sin fecha" : "Sin fecha"}</span>;
  return (
    <div className="work-order-deadline">
      <details>
        <summary>
          {card && "Fecha límite: "}
          <time dateTime={order.dueAt}>
            {formatOperationalDate(order.dueAt, ORDER_ZONE, { dateOnly: true })}
          </time>
          <span className="ids-visually-hidden"> · Hora y zona de {order.folio}</span>
        </summary>
        <span>{orderTime.format(new Date(order.dueAt))} · Ciudad de México</span>
      </details>
      <TimingTag order={order} now={now} />
    </div>
  );
}
const stateTag = (order: WorkOrder) => (
  <StatusTag family="status" tone={STATE_TONES[order.state]}>
    {ORDER_LABELS[order.state]}
  </StatusTag>
);
function TimingTag({ order, now }: { order: WorkOrder; now: number | undefined }) {
  if (
    now === undefined ||
    !["scheduled", "upcoming", "overdue", "in_progress"].includes(order.state) ||
    order.dueAt === null
  )
    return null;
  if (now >= Date.parse(order.dueAt))
    return (
      <span className="maintenance-overdue" data-family="due">
        <Icon name="danger" size={16} />
        Fecha límite superada
      </span>
    );
  return order.alertAt !== null &&
    now >= Date.parse(order.alertAt) &&
    order.state !== "upcoming" ? (
    <span data-family="due">En periodo de aviso</span>
  ) : null;
}
function PriorityTag({ order }: { order: WorkOrder }) {
  const priority = PRIORITY[orderPriority(order) ?? ""];
  return priority ? (
    <StatusTag family="priority" tone={priority.tone}>
      {priority.label}
    </StatusTag>
  ) : (
    <span>Sin prioridad</span>
  );
}
const orderColumns = (now: number | undefined): readonly TableColumn<WorkOrder>[] => [
  {
    id: "folio",
    header: "Folio",
    cell: (o) => o.folio,
    sortValue: (o) => o.folio,
    mono: true,
    mobile: "title",
  },
  { id: "machine", header: "Máquina", cell: (o) => o.machineCode, sortValue: (o) => o.machineCode },
  {
    id: "state",
    header: "Estado",
    cell: stateTag,
    sortValue: (o) => ORDER_LABELS[o.state],
  },
  {
    id: "priority",
    header: "Prioridad",
    cell: (o) => <PriorityTag order={o} />,
    sortValue: (o) => PRIORITY[orderPriority(o) ?? ""]?.rank,
  },
  {
    id: "due",
    header: "Fecha límite",
    // The date carries its own warning: «Programado» is the progress, not the deadline.
    cell: (order) => <Deadline order={order} now={now} />,
    sortValue: (o) => o.dueAt,
  },
  {
    id: "assignee",
    header: "Responsable",
    cell: (o) => o.assigneeName,
    sortValue: (o) => o.assigneeName,
  },
  {
    id: "activity",
    header: "Actividad",
    cell: (o) => o.definition.name,
    sortValue: (o) => o.definition.name,
  },
];
const countLabel = (count: number) => (count === 1 ? "1 orden" : `${count} órdenes`);

/** Sort the loaded result set before applying its presentation limit, keeping progress groups. */
export function sortWorkOrders(items: readonly WorkOrder[], sort: TableSort | null): WorkOrder[] {
  if (!sort) return [...items].sort(byAttention);
  const sortValue = orderColumns(undefined).find(
    (column) => column.id === sort.columnId,
  )?.sortValue;
  return [...items].sort((a, b) => {
    const group = orderGroup(a) - orderGroup(b);
    if (group) return group;
    const aValue = sortValue?.(a),
      bValue = sortValue?.(b);
    const comparison =
      aValue === bValue
        ? 0
        : aValue == null
          ? 1
          : bValue == null
            ? -1
            : typeof aValue === "number" && typeof bValue === "number"
              ? aValue - bValue
              : String(aValue).localeCompare(String(bValue), "es-MX", { numeric: true });
    return (sort.direction === "ascending" ? comparison : -comparison) || byAttention(a, b);
  });
}

interface CollectionProps {
  items: readonly WorkOrder[];
  /** Everything loaded: each group says «20 de 24» while part of it is still folded. */
  loadedItems?: readonly WorkOrder[] | undefined;
  actions: (order: WorkOrder) => ReactNode;
  /** The screen controls this when its visible count includes the folded group. */
  showCancelled?: boolean;
  onShowCancelledChange?: (open: boolean) => void;
  getOrderHref?: ((order: WorkOrder) => string) | undefined;
  getOrderLinkId?: ((order: WorkOrder) => string) | undefined;
  sort?: TableSort | null | undefined;
  onSortChange?: ((sort: TableSort) => void) | undefined;
  /** Server instant shared with hydration; no guessed notice window. */
  now?: number | undefined;
}
/** Keeps the choice in `?vista=` (URL wins over storage), like the other list screens. */
export function RoutedWorkOrdersCollection(props: CollectionProps) {
  const { view, changeView } = useViewPreference("work-orders");
  return <WorkOrdersCollection {...props} view={view} onViewChange={changeView} />;
}
/** Both views apply critical-first/date ordering until the user chooses a column. */
export function WorkOrdersCollection({
  items,
  loadedItems = items,
  actions,
  view,
  onViewChange,
  showCancelled,
  onShowCancelledChange,
  getOrderHref = (order) => `/maintenance/work-orders/${order.id}`,
  getOrderLinkId,
  sort: controlledSort,
  onSortChange,
  now,
}: CollectionProps & { view: CollectionView; onViewChange: (view: CollectionView) => void }) {
  const id = useId();
  const [ownSort, setOwnSort] = useState<TableSort | null>(null);
  const sort = controlledSort === undefined ? ownSort : controlledSort;
  const changeSort = (next: TableSort) => {
    setOwnSort(next);
    onSortChange?.(next);
  };
  const [ownShowCancelled, setOwnShowCancelled] = useState(false);
  const expanded = showCancelled ?? ownShowCancelled;
  const columns = orderColumns(now);
  const sortedItems = sortWorkOrders(items, sort);
  const groups = ORDER_GROUPS.map((label, index) => ({
    label,
    index,
    orders: sortedItems.filter((order) => orderGroup(order) === index),
    loaded: loadedItems.filter((order) => orderGroup(order) === index).length,
  }));
  const groupCount = (group: (typeof groups)[number]) =>
    group.orders.length < group.loaded
      ? `${group.orders.length} de ${countLabel(group.loaded)}`
      : countLabel(group.loaded);
  const activeGroups = groups.filter((group) => group.index !== CANCELLED_GROUP);
  const cancelled = groups[CANCELLED_GROUP]!;
  const table = (group: (typeof groups)[number]) => (
    <Table
      className="work-order-table"
      density="compact"
      caption={`${group.label}: ${countLabel(group.orders.length)}`}
      captionHidden
      columns={columns}
      rows={group.orders}
      getRowId={(order) => order.id}
      getRowLabel={(order) => order.folio}
      getRowHref={getOrderHref}
      getRowLinkId={getOrderLinkId}
      rowLinkLabel="Ver orden"
      sort={sort}
      onSortChange={changeSort}
      sortMode="server"
      rowActions={actions}
    />
  );
  const cards = (orders: readonly WorkOrder[]) => (
    <ul className="work-order-board__cards">
      {orders.map((order) => (
        <li key={order.id} className="work-order-card">
          <h3>
            <RowIdentity
              title={order.folio}
              secondary={order.machineCode + " · " + order.definition.name}
            />
          </h3>
          <Deadline order={order} now={now} card />
          <p>Responsable: {order.assigneeName}</p>
          <div className="work-order-card__tags">
            {stateTag(order)}
            <PriorityTag order={order} />
          </div>
          {order.state === "corrected" && <p>Consulta el resultado en la ejecución.</p>}
          <ButtonLink
            id={getOrderLinkId?.(order)}
            data-row-link
            href={getOrderHref(order)}
            variant="tertiary"
            icon="chevron-right"
            iconPosition="end"
            fullWidth
          >
            Ver orden<span className="ids-visually-hidden"> {order.folio}</span>
          </ButtonLink>
          {actions(order)}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <div className="work-order-toolbar">
        <p className="work-order-collection-scope">Cada grupo cuenta sólo las órdenes cargadas.</p>
        <ViewSwitcher
          value={view}
          onChange={onViewChange}
          label="Vista de órdenes"
          labels={{ lista: "Lista", bloques: "Tablero" }}
        />
      </div>
      {view === "lista" ? (
        activeGroups
          .filter((group) => group.orders.length)
          .map((group) => (
            <section
              key={group.label}
              className="work-order-group"
              aria-labelledby={`${id}-group-${group.index}`}
            >
              <h2 id={`${id}-group-${group.index}`}>
                {group.label} <span>· {groupCount(group)}</span>
              </h2>
              <p className="work-order-group__description">{GROUP_DESCRIPTIONS[group.index]}</p>
              {table(group)}
            </section>
          ))
      ) : (
        <div className="work-order-board-container">
          <p id={`${id}-board-help`} className="work-order-board__help">
            Recorre los grupos con las flechas del teclado.
          </p>
          <div
            className="work-order-board-lane"
            data-return-scroll="order-board-lane"
            role="region"
            aria-label="Carril del tablero de órdenes"
            aria-describedby={`${id}-board-help`}
            tabIndex={0}
            onFocusCapture={(event) => {
              // Native focus can leave a control partially clipped when its center is visible.
              // Keyboard only: scrolling on a mouse press can move the target off the pointer.
              if (
                event.target !== event.currentTarget &&
                event.target instanceof HTMLElement &&
                event.target.matches(":focus-visible")
              )
                event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
          >
            <ul className="work-order-board" aria-label="Tablero de órdenes">
              {activeGroups.map((group) => {
                const headingId = `${id}-column-${group.index}`;
                return (
                  <li
                    key={group.label}
                    className={`work-order-board__column work-order-board__column--${GROUP_TONES[group.index]}`}
                  >
                    <section aria-labelledby={headingId}>
                      <h2 id={headingId}>
                        {group.label} <span>· {groupCount(group)}</span>
                      </h2>
                      <p className="work-order-group__description">
                        {GROUP_DESCRIPTIONS[group.index]}
                      </p>
                      {group.orders.length ? (
                        cards(group.orders)
                      ) : (
                        <p className="work-order-board__empty">Sin órdenes</p>
                      )}
                    </section>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      {cancelled.orders.length > 0 && (
        <section className="work-order-cancelled" aria-labelledby={`${id}-cancelled-title`}>
          <h2 id={`${id}-cancelled-title`}>
            <Button
              variant="secondary"
              icon={expanded ? "chevron-up" : "chevron-down"}
              aria-expanded={expanded}
              aria-controls={`${id}-cancelled-content`}
              onClick={() => {
                setOwnShowCancelled(!expanded);
                onShowCancelledChange?.(!expanded);
              }}
            >
              Anuladas · {groupCount(cancelled)}
            </Button>
          </h2>
          <div id={`${id}-cancelled-content`} hidden={!expanded}>
            {expanded && (view === "lista" ? table(cancelled) : cards(cancelled.orders))}
          </div>
        </section>
      )}
    </>
  );
}
