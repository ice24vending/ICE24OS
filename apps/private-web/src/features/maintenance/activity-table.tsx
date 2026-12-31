import { RowIdentity, ButtonLink, StatusTag, Table, type TableColumn } from "@ice24/ui";
import type { ScheduledActivity } from "@ice24/contracts";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { formatOperationalDate } from "../shared/operational-time";
import { Unassigned } from "../shared/unassigned";
import { MaintenanceMachineLink } from "./machine-link";
import { MAINTENANCE_LABELS, maintenanceTone, assignableActivity } from "./maintenance-status";

export function ActivityTable({
  items,
  canAssign,
  canReadMachines,
  origin,
  agenda = false,
}: {
  items: readonly ScheduledActivity[];
  canAssign: boolean;
  canReadMachines: boolean;
  origin?: string | undefined;
  agenda?: boolean;
}) {
  const columns: TableColumn<ScheduledActivity>[] = [
    {
      id: "activity",
      header: "Actividad y máquina",
      mobile: "title",
      cell: (r) => (
        <div className="maintenance-machine-cell">
          <RowIdentity
            title={r.name}
            secondary={
              <>
                {r.componentName && `Componente: ${r.componentName} · `}
                {r.branchName}
              </>
            }
          />
          <div className="maintenance-machine-actions">
            <MaintenanceMachineLink item={r} canRead={canReadMachines} origin={origin} />
          </div>
        </div>
      ),
    },
    {
      id: "date",
      header: "Vencimiento local",
      cell: (r) => (
        <span className="maintenance-due">
          {r.dueAt ? (
            <time dateTime={r.dueAt}>
              {formatOperationalDate(r.dueAt, r.timezone, { dateOnly: true })}
            </time>
          ) : (
            "Por uso o condición"
          )}
          {canReadMachines && !agenda && (
            <MaintenanceMachineLink item={r} canRead origin={origin} frequency />
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: "Estado",
      cell: (r) => (
        <StatusTag family="status" tone={maintenanceTone(r.state)}>
          {MAINTENANCE_LABELS[r.state]}
        </StatusTag>
      ),
    },
    {
      id: "assignee",
      header: "Responsable",
      cell: (r) =>
        r.assigneeId ? (
          r.assigneeName || "Responsable no disponible"
        ) : r.state === "completed" || r.state === "cancelled" ? (
          "Sin asignar"
        ) : (
          <Unassigned />
        ),
    },
    {
      id: "order",
      header: "Orden",
      cell: (r) => {
        if (r.workOrder) return r.workOrder.folio;
        if (!canAssign || !assignableActivity(r.state) || r.assigneeId) return "—";
        const href = `/maintenance/work-orders/new?sourceType=activity&sourceId=${r.id}`;
        return (
          <ButtonLink
            id={rowLinkId(`asignar-${r.id}`)}
            data-row-link
            variant="tertiary"
            icon="chevron-right"
            iconPosition="end"
            href={origin ? withOrigin(href, origin) : href}
          >
            Asignar técnico
          </ButtonLink>
        );
      },
    },
  ];
  const hasOrders = items.some((row) => row.workOrder);
  return (
    <div
      className="maintenance-activity-list"
      onKeyDown={(event) => {
        // Chromium can finish an animated page scroll after Tab has placed the next link.
        const region = event.target;
        if (
          !agenda ||
          !(region instanceof HTMLElement) ||
          !region.matches(".ids-table__scroll") ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          region.scrollHeight <= region.clientHeight
        )
          return;
        const page = Math.max(1, region.clientHeight - 40);
        const step = { PageDown: page, PageUp: -page, ArrowDown: 40, ArrowUp: -40 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        region.scrollBy({ top: step, behavior: "instant" });
      }}
      onFocusCapture={(event) => {
        // Scrolling on pointer down would move the link before the click (UXD-28).
        if (event.target instanceof HTMLElement && event.target.matches(":focus-visible"))
          event.target.closest("td")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }}
    >
      <p className="maintenance-table-hint">
        Desplaza la tabla horizontalmente para ver todas las columnas.
      </p>
      <Table
        className="maintenance-activities-table"
        view={agenda ? "bloques" : "lista"}
        density="compact"
        columns={columns}
        rows={items}
        getRowId={(r) => r.id}
        getRowHref={
          hasOrders
            ? (r) => {
                if (!r.workOrder) return undefined;
                const href = `/maintenance/work-orders/${r.workOrder.id}`;
                return origin ? withOrigin(href, origin) : href;
              }
            : undefined
        }
        getRowLinkId={(r) => rowLinkId(r.workOrder?.id ?? r.id)}
        getRowLabel={(r) => r.workOrder?.folio ?? r.name}
        rowLinkLabel="Ver orden"
        caption={agenda ? "Actividades del día seleccionado" : "Actividades de mantenimiento"}
        captionHidden
      />
    </div>
  );
}
