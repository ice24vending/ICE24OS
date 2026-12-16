import { ticketIdSchema } from "@ice24/contracts";
import { nextPath } from "../navigation/deep-links";

/** Only maintenance collections and record pages can be a detail's return destination. */
export function maintenanceReturn(
  from: unknown,
  fallback = "/maintenance/work-orders",
): { href: string; label: string } {
  const path = nextPath(from);
  if (path) {
    const url = new URL(path, "https://ice24.invalid");
    const labels: Record<string, string> = {
      "/maintenance": url.searchParams.get("view") === "calendar" ? "el calendario" : "actividades",
      "/maintenance/tickets": "tickets",
      "/maintenance/work-orders": "órdenes",
    };
    const record = /^\/maintenance\/(tickets|work-orders)\/([^/]+)$/.exec(url.pathname);
    const label =
      labels[url.pathname] ??
      (record && ticketIdSchema.safeParse(record[2]).success
        ? record[1] === "tickets"
          ? "el ticket"
          : "la orden"
        : undefined);
    if (label) {
      url.searchParams.delete("volverA");
      return { href: `${url.pathname}${url.search}${url.hash}`, label };
    }
  }
  return fallback === "/maintenance/work-orders"
    ? { href: fallback, label: "órdenes" }
    : maintenanceReturn(fallback);
}
