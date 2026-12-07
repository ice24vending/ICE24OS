import { expect, it } from "vitest";
import { nextSchedule, scheduleState } from "./schedule-state";

const now = Date.parse("2026-12-06T18:00:00Z");
const row = (due: string | null, alert: string | null = null, status = "pending") => ({
  activity_code: "FILTRO",
  due_at: due,
  alert_at: alert,
  status,
});

it("names the real state and never shows missing data as up to date", () => {
  const label = (item: Parameters<typeof scheduleState>[0]) => scheduleState(item, now).label;
  expect(label(undefined)).toBe("Sin programar");
  expect(label(row(null))).toBe("Sin programar");
  expect(label(row("2026-12-06T18:00:00Z"))).toBe("Vencida");
  expect(label(row("2026-12-05T18:00:00Z", null, "in_progress"))).toBe("Vencida");
  expect(label(row("2026-12-08T18:00:00Z", "2026-12-05T18:00:00Z"))).toBe("Próxima a vencer");
  // Without a configured notice, tomorrow is still only scheduled.
  expect(label(row("2026-12-07T18:00:00Z"))).toBe("Al día");
  expect(label(row("2026-12-20T18:00:00Z", null, "in_progress"))).toBe("En atención");
});

it("takes the earliest open occurrence of the same target", () => {
  const rows = [
    row("2026-01-01T18:00:00Z", null, "completed"),
    row("2026-12-20T18:00:00Z"),
    row("2026-12-10T18:00:00Z"),
    { ...row("2026-12-01T18:00:00Z"), component_catalog_id: "c1" },
  ];
  expect(nextSchedule(rows, "FILTRO", null)?.due_at).toBe("2026-12-10T18:00:00Z");
  expect(nextSchedule(rows, "FILTRO", "c1")?.due_at).toBe("2026-12-01T18:00:00Z");
  expect(nextSchedule(rows, "OTRA", null)).toBeUndefined();
});
