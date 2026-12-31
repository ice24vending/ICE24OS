import { SectionTabs } from "../navigation/section-tabs";
export function MaintenanceNavigation({
  current,
  calendarHref = "/maintenance?view=calendar",
  listHref = "/maintenance?view=list",
}: {
  current: "calendar" | "list" | "tickets" | "orders" | "report";
  calendarHref?: string;
  listHref?: string;
}) {
  return (
    <SectionTabs
      // Keep the local exit on the report form, including when there are unsaved changes.
      destinations={current === "report" ? [] : ["maintenance", "activities", "tickets", "orders"]}
      label="Mantenimiento"
      items={[
        {
          href: calendarHref,
          label: "Calendario",
          icon: "calendar",
          current: current === "calendar",
        },
        { href: listHref, label: "Lista", icon: "list", current: current === "list" },
        {
          href: "/maintenance/tickets",
          label: "Tickets",
          icon: "warning",
          current: current === "tickets" || current === "report",
        },
        {
          href: "/maintenance/work-orders",
          label: "Órdenes",
          icon: "tool",
          current: current === "orders",
        },
      ]}
    />
  );
}
