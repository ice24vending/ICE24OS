import { describe, expect, it } from "vitest";
import { isUpcomingMaintenance, maintenancePeriodMatches } from "./maintenance-period.js";

const row = (dueAt: string | null, state = "upcoming", timezone = "America/Mexico_City") => ({
  dueAt,
  state,
  timezone,
});
describe("maintenance periods use civil branch dates and retain only pending backlog", () => {
  const now = new Date("2026-10-20T16:00:00Z");
  it.each(["today", "next7days", "next30days", "month"] as const)(
    "%s preserves overdue and critical, not old history",
    (period) => {
      for (const state of ["overdue", "critical"])
        expect(maintenancePeriodMatches(row("2026-08-01T16:00:00Z", state), { period }, now)).toBe(
          true,
        );
      for (const state of ["completed", "cancelled", "in_progress"])
        expect(maintenancePeriodMatches(row("2026-08-01T16:00:00Z", state), { period }, now)).toBe(
          false,
        );
      expect(maintenancePeriodMatches(row(null), { period }, now)).toBe(false);
    },
  );
  it("keeps all dates, including undated activity; a custom range excludes out-of-range backlog", () => {
    expect(maintenancePeriodMatches(row(null), {}, now)).toBe(true);
    expect(
      maintenancePeriodMatches(
        row("2026-10-19T05:59:59Z", "overdue"),
        { period: "custom", from: "2026-10-19", to: "2026-10-20" },
        now,
      ),
    ).toBe(false);
    expect(
      maintenancePeriodMatches(
        row("2026-10-21T05:59:59Z", "completed"),
        { period: "custom", from: "2026-10-20", to: "2026-10-20" },
        now,
      ),
    ).toBe(true);
    expect(
      maintenancePeriodMatches(
        row("2026-10-21T06:00:00Z"),
        { period: "custom", from: "2026-10-20", to: "2026-10-20" },
        now,
      ),
    ).toBe(false);
  });
  it("today and month use the branch date at midnight and month rollover", () => {
    const end = new Date("2026-11-01T05:30:00Z"); // Oct 31 in CDMX
    for (const period of ["today", "month"] as const) {
      expect(maintenancePeriodMatches(row("2026-11-01T05:59:59Z"), { period }, end)).toBe(true);
      expect(maintenancePeriodMatches(row("2026-11-01T06:00:00Z"), { period }, end)).toBe(false);
    }
  });
  it.each([
    ["next7days", "2026-03-07T17:00:00Z", "2026-03-14T16:00:00Z"],
    ["next30days", "2026-03-07T17:00:00Z", "2026-04-06T16:00:00Z"],
    ["next7days", "2026-10-31T16:00:00Z", "2026-11-07T17:00:00Z"],
  ] as const)("%s ends at the same local clock across DST", (period, start, end) => {
    const initial = new Date(start);
    expect(
      maintenancePeriodMatches(row(end, "upcoming", "America/New_York"), { period }, initial),
    ).toBe(true);
    expect(
      maintenancePeriodMatches(
        row(new Date(Date.parse(end) + 1).toISOString(), "upcoming", "America/New_York"),
        { period },
        initial,
      ),
    ).toBe(false);
  });
  it("defines repeated/nonexistent end clocks consistently with local SQL comparisons", () => {
    const fall = new Date("2026-10-25T05:30:00Z");
    for (const due of ["2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z"])
      expect(
        maintenancePeriodMatches(
          row(due, "upcoming", "America/New_York"),
          { period: "next7days" },
          fall,
        ),
      ).toBe(true);
    const spring = new Date("2026-03-01T07:30:00Z");
    expect(
      maintenancePeriodMatches(
        row("2026-03-08T06:59:59Z", "upcoming", "America/New_York"),
        { period: "next7days" },
        spring,
      ),
    ).toBe(true);
    expect(
      maintenancePeriodMatches(
        row("2026-03-08T07:00:00Z", "upcoming", "America/New_York"),
        { period: "next7days" },
        spring,
      ),
    ).toBe(false);
  });
  it("KPI excludes backlog and completed/cancelled history, including due exactly now", () => {
    expect(isUpcomingMaintenance(row(now.toISOString(), "overdue"), now)).toBe(false);
    expect(isUpcomingMaintenance(row("2026-10-21T16:00:00Z"), now)).toBe(true);
    for (const state of ["completed", "cancelled", "in_progress"])
      expect(isUpcomingMaintenance(row("2026-10-21T16:00:00Z", state), now)).toBe(false);
  });
});
