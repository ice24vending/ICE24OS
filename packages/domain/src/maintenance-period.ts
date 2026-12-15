/** Civil clock used only for comparisons/arithmetic; these numbers are never persisted as instants. */
export function maintenanceLocalClock(instant: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const n = (type: string) => Number(parts.find((part) => part.type === type)!.value);
  return (
    Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) +
    instant.getUTCMilliseconds()
  );
}

interface PeriodQuery {
  period?: "today" | "next7days" | "next30days" | "month" | "custom" | undefined;
  from?: string | undefined;
  to?: string | undefined;
}
interface PeriodActivity {
  dueAt: string | null;
  timezone: string;
  state: string;
}
export const isPendingMaintenance = (state: string) =>
  ["scheduled", "upcoming", "overdue", "critical"].includes(state);

/** Mirrors SQL: seven/thirty local calendar days at the same wall-clock time, inclusive end.
 * Date arithmetic here advances the civil clock, not a UTC instant by 24-hour durations.
 * A repeated end time includes both occurrences; a nonexistent end time stops before the gap.
 */
export function maintenancePeriodMatches(
  row: PeriodActivity,
  query: PeriodQuery,
  now: Date,
): boolean {
  if (!query.period) return true;
  if (!row.dueAt) return false;
  const due = new Date(row.dueAt);
  if (query.period !== "custom" && isPendingMaintenance(row.state) && due <= now) return true;
  const localDue = maintenanceLocalClock(due, row.timezone);
  const localNow = maintenanceLocalClock(now, row.timezone);
  const dueDay = new Date(localDue).toISOString().slice(0, 10);
  const today = new Date(localNow).toISOString().slice(0, 10);
  switch (query.period) {
    case "today":
      return dueDay === today;
    case "month":
      return dueDay.slice(0, 7) === today.slice(0, 7);
    case "custom":
      return Boolean(query.from && query.to && dueDay >= query.from && dueDay <= query.to);
    default: {
      const end = new Date(localNow);
      end.setUTCDate(end.getUTCDate() + (query.period === "next7days" ? 7 : 30));
      return due > now && localDue <= end.getTime();
    }
  }
}

/** Mirrors maintenanceDueSql in the API: open work already due, or inside its configured notice. */
export function maintenanceDueMatches(
  row: {
    dueAt: string | null;
    alertAt: string | null;
    state: string;
    assigneeId?: string | null;
  },
  due: "overdue" | "upcoming" | "unassigned" | undefined,
  now: Date,
): boolean {
  if (!due) return true;
  if (!(isPendingMaintenance(row.state) || row.state === "in_progress")) return false;
  if (due === "unassigned") return !row.assigneeId;
  if (!row.dueAt) return false;
  const pastDue = new Date(row.dueAt) <= now;
  return due === "overdue"
    ? pastDue
    : !pastDue && row.alertAt !== null && new Date(row.alertAt) <= now;
}

/** KPI counts only pending future activities, never the backlog added to a relative list. */
export function isUpcomingMaintenance(row: PeriodActivity, now: Date): boolean {
  return (
    isPendingMaintenance(row.state) &&
    Boolean(row.dueAt && new Date(row.dueAt) > now) &&
    maintenancePeriodMatches(row, { period: "next7days" }, now)
  );
}
