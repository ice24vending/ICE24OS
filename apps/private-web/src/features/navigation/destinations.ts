import type { BreadcrumbItem, IconName } from "@ice24/ui";
import type { ContextCapabilities } from "@ice24/contracts";

/**
 * The only list of destinations of the private shell (F6-07). The server filters it with the
 * capabilities of the active context: a destination the viewer may not open is never rendered
 * nor sent to the browser. Each page also checks its own entry (`guardDestination`).
 */
export interface Destination {
  readonly key: string;
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
  /** Permission the destination's main read requires (same code the API checks). */
  readonly permission: string;
  readonly requiresMfa?: boolean;
  /** Only contexts that cover the whole account (not a branch-scoped role) see it. */
  readonly requiresAccountWide?: boolean;
  /**
   * Product module that owns the destination (PRD). A module ICE24 disabled for the account
   * reaches the web as missing permissions: the API drops them from the capabilities.
   */
  readonly module: string;
  /** Sidebar section (UI_UX §10.1); sections keep the registry order. */
  readonly group: string;
  /** `bottom`: one of the priority destinations of the mobile bottom bar; the rest go in «Más». */
  readonly placement: "sidebar" | "bottom";
}

export const DESTINATIONS = [
  {
    key: "summary",
    group: "Inicio",
    href: "/summary",
    label: "Resumen",
    icon: "home",
    // Its main read is the account's machines; each section asks for its own permission.
    permission: "equipment.read",
    module: "equipment",
    placement: "bottom",
  },
  {
    key: "branches",
    group: "Operación",
    href: "/branches",
    label: "Sucursales",
    icon: "building",
    permission: "equipment.read",
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "machines",
    group: "Operación",
    href: "/machines",
    label: "Máquinas",
    icon: "machine",
    permission: "equipment.read",
    module: "equipment",
    placement: "bottom",
  },
  {
    key: "maintenance",
    group: "Operación",
    href: "/maintenance",
    label: "Mantenimiento",
    icon: "tool",
    permission: "maintenance.read",
    module: "maintenance",
    placement: "bottom",
  },
  {
    key: "notifications",
    group: "Operación",
    href: "/notifications",
    label: "Avisos",
    icon: "bell",
    permission: "notifications.read",
    module: "notifications",
    placement: "sidebar",
  },
  {
    key: "account",
    group: "Administración",
    href: "/account",
    label: "Configuración de cuenta",
    icon: "sliders",
    permission: "equipment.read",
    requiresAccountWide: true,
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "subscription",
    group: "Administración",
    href: "/subscription",
    label: "Suscripción",
    icon: "settings",
    permission: "subscriptions.read",
    module: "subscriptions",
    placement: "sidebar",
  },
  {
    key: "audit",
    group: "Administración",
    href: "/audit",
    label: "Auditoría",
    icon: "audit",
    permission: "audit.read",
    module: "audit",
    placement: "sidebar",
  },
  {
    key: "jobs",
    group: "Administración",
    href: "/jobs",
    label: "Centro de trabajos",
    icon: "activity",
    permission: "jobs.admin-read",
    requiresMfa: true,
    module: "jobs",
    placement: "sidebar",
  },
  {
    key: "ice24",
    group: "ICE24",
    href: "/ice24",
    label: "Administración ICE24",
    icon: "shield",
    permission: "equipment.admin",
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "files",
    group: "Documentos",
    href: "/files",
    label: "Archivos privados",
    icon: "document",
    permission: "files.read",
    module: "files",
    placement: "bottom",
  },
  {
    key: "profile",
    group: "Mi cuenta",
    href: "/profile",
    label: "Perfil",
    icon: "user",
    permission: "identity.profile-read",
    module: "identity",
    placement: "bottom",
  },
] as const satisfies readonly Destination[];

export type DestinationKey = (typeof DESTINATIONS)[number]["key"];

/** UI_UX §10.3: at most five items in the bottom bar, «Más» included. */
export const BOTTOM_LIMIT = 4;

/** What the browser receives: only the drawing data of authorized destinations. */
export type NavDestination = Pick<
  Destination,
  "key" | "href" | "label" | "icon" | "group" | "placement"
>;

/**
 * «Plantillas» (F6-09/F6-10): example screens of every layout and state. Only demo sessions get
 * it, so it never reaches a real account; its pages answer 404 outside the demo too.
 */
export const TEMPLATES_DESTINATION: NavDestination = {
  key: "templates",
  href: "/plantillas",
  label: "Plantillas",
  icon: "archive",
  group: "Demo",
  placement: "sidebar",
};

export const isAuthorized = (destination: Destination, capabilities: ContextCapabilities) =>
  capabilities.permissions.includes(destination.permission) &&
  (!destination.requiresMfa || capabilities.mfaVerified) &&
  (!destination.requiresAccountWide || capabilities.accountWide);

export const authorizedDestinations = (capabilities: ContextCapabilities): NavDestination[] =>
  DESTINATIONS.filter((destination) => isAuthorized(destination, capabilities)).map(
    ({ key, href, label, icon, group, placement }) => ({
      key,
      href,
      label,
      icon,
      group,
      placement,
    }),
  );

/** Destinations by sidebar section, in first-appearance order. */
export const groupsOf = (destinations: readonly NavDestination[]) => {
  const groups = new Map<string, NavDestination[]>();
  for (const destination of destinations)
    groups.set(destination.group, [...(groups.get(destination.group) ?? []), destination]);
  return [...groups];
};

export const bottomDestinations = (destinations: readonly NavDestination[]) =>
  destinations.filter((destination) => destination.placement === "bottom").slice(0, BOTTOM_LIMIT);

/** Destination that owns a path: its first segment. */
export const destinationOf = <T extends Pick<Destination, "href">>(
  pathname: string,
  destinations: readonly T[],
): T | undefined =>
  destinations.find(
    (destination) => pathname === destination.href || pathname.startsWith(`${destination.href}/`),
  );

const segmentLabel = (segment: string) => {
  const text = decodeURIComponent(segment).replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** The page overline uses the registry's group, including denied/unavailable destinations. */
export const sectionOf = (pathname: string): string | undefined =>
  destinationOf(pathname, [...DESTINATIONS, TEMPLATES_DESTINATION])?.group;

/** Sibling screens joined by the Mantenimiento section tabs, which already show the location. */
const SECTION_TAB_PATHS: ReadonlySet<string> = new Set([
  "/maintenance/tickets",
  "/maintenance/work-orders",
]);

/**
 * Breadcrumbs of a path (UI_UX §10.4): the destination, then one item per deeper segment.
 * Top-level pages return a single item; the shell shows breadcrumbs only on deeper pages.
 */
export function breadcrumbsFor(
  pathname: string,
  destinations: readonly NavDestination[],
): BreadcrumbItem[] {
  const destination = destinationOf(pathname, destinations);
  if (!destination) return [];
  const rest = pathname.slice(destination.href.length).split("/").filter(Boolean);
  const items: BreadcrumbItem[] = [{ label: destination.label, href: destination.href }];
  // A trail here would push the title below its siblings' (UXD-15); deeper pages keep it.
  if (SECTION_TAB_PATHS.has(pathname)) return items;
  let href = destination.href;
  for (const segment of rest) {
    href = `${href}/${segment}`;
    const label = href.startsWith("/maintenance/tickets/")
      ? segment === "new"
        ? "Reportar falla"
        : "Detalle del ticket"
      : href === "/maintenance/work-orders"
        ? "Órdenes de trabajo"
        : href.startsWith("/maintenance/work-orders/")
          ? segment === "new"
            ? "Asignar técnico"
            : segment === "execute"
              ? "Ejecutar orden"
              : segment === "close"
                ? "Revisar cierre"
                : segment === "review"
                  ? "Revisión de la ejecución"
                  : "Detalle de la orden"
          : href === "/maintenance/synchronization"
            ? "Centro de sincronización"
            : segmentLabel(segment);
    items.push({ label, href });
  }
  return items;
}
