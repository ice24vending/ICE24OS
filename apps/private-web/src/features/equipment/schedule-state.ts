import type { StatusTone } from "@ice24/ui";

export interface MachineSchedule {
  readonly activity_code: string;
  readonly component_catalog_id?: string | null;
  readonly due_at: string | null;
  readonly alert_at?: string | null;
  readonly status: string;
}

/** Open occurrence of an activity with the earliest date; undefined when nothing is scheduled. */
export const nextSchedule = (
  schedules: readonly MachineSchedule[],
  activityCode: string,
  componentCatalogId: string | null,
) =>
  schedules
    .filter(
      (row) =>
        row.activity_code === activityCode &&
        (row.component_catalog_id ?? null) === componentCatalogId &&
        ["pending", "in_progress"].includes(row.status) &&
        row.due_at,
    )
    .sort((a, b) => Date.parse(a.due_at!) - Date.parse(b.due_at!))[0];

/** Same rule as the machine totals. A missing date is «Sin programar», never «Al día». */
export function scheduleState(
  next: MachineSchedule | undefined,
  now: number,
): { label: string; tone: StatusTone } {
  if (!next?.due_at) return { label: "Sin programar", tone: "nodata" };
  if (Date.parse(next.due_at) <= now) return { label: "Vencida", tone: "danger" };
  if (next.alert_at && Date.parse(next.alert_at) <= now)
    return { label: "Próxima a vencer", tone: "warning" };
  return next.status === "in_progress"
    ? { label: "En atención", tone: "info" }
    : { label: "Al día", tone: "success" };
}
