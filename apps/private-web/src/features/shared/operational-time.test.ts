import { describe, expect, it } from "vitest";
import { formatCivilDate, formatElapsed, formatOperationalDate } from "./operational-time";

describe("operational timestamps", () => {
  it("formats the same instant in the account zone across midnight without changing it", () => {
    const instant = "2026-10-21T00:30:00.000Z";
    const original = Date.parse(instant);
    expect(formatOperationalDate(instant, "America/Mexico_City")).toBe("20 oct 2026, 18:30");
    expect(formatOperationalDate(instant, "Europe/Madrid")).toBe("21 oct 2026, 02:30");
    expect(Date.parse(instant)).toBe(original);
    expect(formatElapsed(instant, Date.parse("2026-10-21T00:45:00Z"))).toBe("hace 15 min");
  });

  it("uses civil offsets from the zone across daylight saving changes", () => {
    expect(formatOperationalDate("2026-03-08T06:30:00Z", "America/New_York")).toBe(
      "8 mar 2026, 01:30",
    );
    expect(formatOperationalDate("2026-03-08T07:30:00Z", "America/New_York")).toBe(
      "8 mar 2026, 03:30",
    );
  });

  it("distinguishes a missing date from an unavailable zone and never silently assumes UTC", () => {
    expect(formatOperationalDate(null, "America/Mexico_City")).toBe("Sin registro");
    expect(formatOperationalDate("2026-10-21T00:30:00Z", null)).toBe("Zona horaria no disponible");
  });

  it("keeps elapsed time deterministic at minute boundaries and for future instants", () => {
    const now = Date.parse("2026-10-20T16:00:00Z");
    expect(formatElapsed("2026-10-20T15:59:01Z", now)).toBe("hace un momento");
    expect(formatElapsed("2026-10-20T15:59:00Z", now)).toBe("hace 1 min");
    expect(formatElapsed("2026-10-20T15:00:01Z", now)).toBe("hace 59 min");
    expect(formatElapsed("2026-10-20T15:00:00Z", now)).toBe("hace 1 h");
    expect(formatElapsed("2026-10-18T16:00:00Z", now)).toBe("hace 2 días");
    expect(formatElapsed("2026-10-20T16:15:00Z", now)).toBe("en 15 min");
  });

  it("shows only the day of an instant, computed in the zone, and seconds for audit in UTC", () => {
    const instant = "2026-10-21T00:30:05.000Z";
    expect(formatOperationalDate(instant, "America/Mexico_City", { dateOnly: true })).toBe(
      "20 oct 2026",
    );
    expect(formatOperationalDate(instant, "UTC", { seconds: true })).toBe("21 oct 2026, 00:30:05");
    expect(formatOperationalDate(instant, null, { dateOnly: true })).toBe(
      "Zona horaria no disponible",
    );
  });

  it("never shifts a civil date such as an installation day", () => {
    expect(formatCivilDate("2026-06-07")).toBe("7 jun 2026");
    // A date stored as midnight UTC is still the 7th, even where that instant is the 6th.
    expect(formatCivilDate("2026-06-07T00:00:00.000Z")).toBe("7 jun 2026");
    expect(formatCivilDate(null)).toBe("Sin registro");
    expect(formatCivilDate("ayer")).toBe("Sin registro");
    expect(formatCivilDate("2026-13-40")).toBe("Sin registro");
  });
});
