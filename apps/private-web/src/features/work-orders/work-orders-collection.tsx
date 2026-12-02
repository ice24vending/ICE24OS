"use client";
import { useId, useState, type ReactNode } from "react";
import {
  Button,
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
/** Attention order shared by the table groups and the board columns. */
export const ORDER_GROUPS = [
  "Críticas",
  "Vencidas",
  "Próximas",
  "Programadas",
  "En atención",
  "Revisión y seguimiento",
  "Anuladas",
] as const;
const FOLLOW_UP_GROUP = 5;
const CANCELLED_GROUP = 6;
const OPEN_GROUP: Partial<Record<WorkOrder["state"], number>> = {
  overdue: 1,
  upcoming: 2,
  scheduled: 3,
  in_progress: 4,
};
const PRIORITY: Record<string, { label: string; tone: StatusTone; rank: number }> = {
  critical: { label: "Crítica", tone: "danger", rank: 0 },
  high: { label: "Alta", tone: "warning", rank: 1 },
  medium: { label: "Media", tone: "info", rank: 2 },
  low: { label: "Baja", tone: "info", rank: 3 },
};
/** Open orders with a critical activity or a critical source ticket go first. */
export function orderGroup(order: WorkOrder) {
  if (order.state === "cancelled") return CANCELLED_GROUP;
  const open = OPEN_GROUP[order.state];
  if (open === undefined) return FOLLOW_UP_GROUP;
  return orderPriority(order) === "critical" ? 0 : open;
}
export const byAttention = (a: WorkOrder, b: WorkOrder) =>
  orderGroup(a) - orderGroup(b) ||
  (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") ||
  a.folio.localeCompare(b.folio, "es-MX", { numeric: true });

const dueDate = (order: WorkOrder) =>
  order.dueAt
    ? new Intl.DateTimeFormat("es-MX", {
        dateStyle: "medium",
        timeZone: "America/Mexico_City",
      }).format(new Date(order.dueAt))
    : "Sin fecha";
const stateTag = (order: WorkOrder) => (
  <StatusTag
    tone={order.state === "overdue" || order.state === "nonconforming" ? "warning" : "info"}
  >
    {ORDER_LABELS[order.state]}
  </StatusTag>
);
function PriorityTag({ order }: { order: WorkOrder }) {
  const priority = PRIORITY[orderPriority(order) ?? ""];
  return priority ? (
    <StatusTag tone={priority.tone}>{priority.label}</StatusTag>
  ) : (
    <span>Sin prioridad</span>
  );
}
const columns: readonly TableColumn<WorkOrder>[] = [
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
    id: "activity",
    header: "Actividad",
    cell: (o) => o.definition.name,
    sortValue: (o) => o.definition.name,
  },
  {
    id: "state",
    header: "Estado",
    cell: stateTag,
    sortValue: (o) => ORDER_LABELS[o.state],
  },
  { id: "due", header: "Fecha límite", cell: dueDate, sortValue: (o) => o.dueAt },
  {
    id: "assignee",
    header: "Responsable",
    cell: (o) => o.assigneeName,
    sortValue: (o) => o.assigneeName,
  },
  {
    id: "priority",
    header: "Prioridad",
    cell: (o) => <PriorityTag order={o} />,
    sortValue: (o) => PRIORITY[orderPriority(o) ?? ""]?.rank,
    priority: "low",
  },
];
const countLabel = (count: number) => (count === 1 ? "1 orden" : `${count} órdenes`);

interface CollectionProps {
  items: readonly WorkOrder[];
  actions: (order: WorkOrder) => ReactNode;
  /** The screen controls this when its visible count includes the folded group. */
  showCancelled?: boolean;
  onShowCancelledChange?: (open: boolean) => void;
}
/** Keeps the choice in `?vista=` (URL wins over storage), like the other list screens. */
export function RoutedWorkOrdersCollection(props: CollectionProps) {
  const { view, changeView } = useViewPreference("work-orders");
  return <WorkOrdersCollection {...props} view={view} onViewChange={changeView} />;
}
/** Items arrive sorted with `byAttention`; both views keep the same groups and order. */
export function WorkOrdersCollection({
  items,
  actions,
  view,
  onViewChange,
  showCancelled,
  onShowCancelledChange,
}: CollectionProps & { view: CollectionView; onViewChange: (view: CollectionView) => void }) {
  const id = useId();
  const [sort, setSort] = useState<TableSort>({ columnId: "due", direction: "ascending" });
  const [ownShowCancelled, setOwnShowCancelled] = useState(false);
  const expanded = showCancelled ?? ownShowCancelled;
  const sortValue = columns.find((column) => column.id === sort.columnId)?.sortValue;
  const sortedItems = [...items].sort((a, b) => {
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
  const groups = ORDER_GROUPS.map((label, index) => ({
    label,
    index,
    orders: sortedItems.filter((order) => orderGroup(order) === index),
  }));
  const activeGroups = groups.filter((group) => group.index !== CANCELLED_GROUP);
  const cancelled = groups[CANCELLED_GROUP]!;
  const table = (group: (typeof groups)[number]) => (
    <Table
      caption={`${group.label}: ${countLabel(group.orders.length)}`}
      captionHidden
      columns={columns}
      rows={group.orders}
      getRowId={(order) => order.id}
      getRowLabel={(order) => order.folio}
      getRowHref={(order) => `/maintenance/work-orders/${order.id}`}
      sort={sort}
      onSortChange={setSort}
      sortMode="server"
      rowActions={actions}
    />
  );
  const cards = (orders: readonly WorkOrder[]) => (
    <ul className="work-order-board__cards">
      {orders.map((order) => (
        <li key={order.id} className="work-order-card">
          <h3>
            <a href={`/maintenance/work-orders/${order.id}`}>{order.folio}</a>
          </h3>
          <p>
            {order.machineCode} · {order.definition.name}
          </p>
          <p>Fecha límite: {dueDate(order)}</p>
          <p>Responsable: {order.assigneeName}</p>
          <div className="work-order-card__tags">
            {stateTag(order)}
            <PriorityTag order={order} />
          </div>
          {actions(order)}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <div className="work-order-toolbar">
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
                {group.label} <span>· {countLabel(group.orders.length)}</span>
              </h2>
              {table(group)}
            </section>
          ))
      ) : (
        <div className="work-order-board-container">
          <p id={`${id}-board-help`} className="work-order-board__help">
            Explora las columnas con el desplazamiento horizontal o las flechas del teclado.
          </p>
          <div
            className="work-order-board-lane"
            role="region"
            aria-label="Carril del tablero de órdenes"
            aria-describedby={`${id}-board-help`}
            tabIndex={0}
            onFocusCapture={(event) => {
              // Native focus can leave a control partially clipped when its center is visible.
              if (event.target !== event.currentTarget)
                event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
          >
            <ul className="work-order-board" aria-label="Tablero de órdenes">
              {activeGroups.map((group) => {
                const headingId = `${id}-column-${group.index}`;
                return (
                  <li key={group.label} className="work-order-board__column">
                    <section aria-labelledby={headingId}>
                      <h2 id={headingId}>
                        {group.label} <span>· {countLabel(group.orders.length)}</span>
                      </h2>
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
              Anuladas · {countLabel(cancelled.orders.length)}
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
