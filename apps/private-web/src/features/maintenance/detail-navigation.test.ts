import { describe, expect, it } from "vitest";
import { maintenanceReturn } from "./detail-navigation";

describe("maintenance return destinations", () => {
  it.each([
    null,
    "https://evil.test",
    "//evil.test",
    "/api/tickets",
    "/summary",
    "/maintenance/tickets/new",
    "/maintenance/work-orders/invalid",
    "/maintenance/../summary",
    "/maintenance\\tickets",
  ])("rejects an unrelated or unsafe origin: %s", (origin) => {
    expect(maintenanceReturn(origin)).toEqual({
      href: "/maintenance/work-orders",
      label: "órdenes",
    });
  });
  it("keeps the complete collection context, including view and loaded page", () => {
    const href =
      "/maintenance/work-orders?view=assigned&vista=tablero&state=in_progress&cuenta=a&sucursal=b&cursor=c&mostrar=40&anuladas=1";
    expect(maintenanceReturn(`${href}&volverA=fila-a`)).toEqual({ href, label: "órdenes" });
  });
  it("preserves a ticket's own origin across the order round trip", () => {
    const href =
      "/maintenance/tickets/00000000-0000-4000-8000-000000000001?desde=%2Fmaintenance%2Ftickets%3Fpriority%3Dcritical";
    expect(maintenanceReturn(href)).toEqual({ href, label: "el ticket" });
  });
  it("uses a safe module fallback for invalid direct links", () => {
    expect(maintenanceReturn("javascript:alert(1)", "/maintenance/tickets")).toEqual({
      href: "/maintenance/tickets",
      label: "tickets",
    });
  });
});
