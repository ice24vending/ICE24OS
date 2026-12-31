import { accountConfigurationMode } from "../equipment/configuration-model";
import type { BreadcrumbItem, IconName } from "@ice24/ui";
import type { ContextCapabilities, EquipmentConfigurationAccess } from "@ice24/contracts";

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
    key: "requests",
    group: "Operación",
    href: "/machines?pestana=solicitudes",
    label: "Solicitudes",
    icon: "inbox",
    permission: "equipment.read",
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "maintenance",
    group: "Operación",
    href: "/maintenance",
    label: "Mantenimiento",
    icon: "calendar",
    permission: "maintenance.read",
    module: "maintenance",
    placement: "bottom",
  },
  {
    key: "activities",
    group: "Operación",
    href: "/maintenance?view=list",
    label: "Actividades",
    icon: "list",
    permission: "maintenance.read",
    module: "maintenance",
    placement: "sidebar",
  },
  {
    key: "tickets",
    group: "Operación",
    href: "/maintenance/tickets",
    label: "Tickets",
    icon: "warning",
    permission: "maintenance.tickets-read",
    module: "maintenance",
    placement: "sidebar",
  },
  {
    key: "orders",
    group: "Operación",
    href: "/maintenance/work-orders",
    label: "Órdenes",
    icon: "tool",
    permission: "maintenance.orders-read",
    module: "maintenance",
    placement: "sidebar",
  },
  {
    key: "parts",
    group: "Operación",
    href: "/maintenance/parts",
    label: "Insumos y refacciones",
    icon: "archive",
    permission: "maintenance.orders-read",
    module: "maintenance",
    placement: "sidebar",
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
    key: "files",
    group: "Documentos",
    href: "/files",
    label: "Archivos privados",
    icon: "document",
    permission: "files.read",
    module: "files",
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
    key: "users",
    group: "Administración",
    href: "/account?pestana=usuarios",
    label: "Usuarios",
    icon: "users",
    permission: "equipment.read",
    requiresAccountWide: true,
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "transfers",
    group: "Administración",
    href: "/account?pestana=transferencias",
    label: "Transferencias",
    icon: "transfer",
    permission: "equipment.read",
    requiresAccountWide: true,
    module: "equipment",
    placement: "sidebar",
  },
  {
    key: "configuration",
    group: "Administración",
    href: "/account?pestana=configuracion",
    label: "Componentes y frecuencias",
    icon: "component",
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
    icon: "lock",
    permission: "equipment.admin",
    module: "equipment",
    placement: "sidebar",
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
  "href" | "label" | "icon" | "group" | "placement"
> & { readonly key: DestinationKey | "templates" | SanitarySection };

export const SANITARY_SECTIONS = [
  { key: "bitacora", label: "Bitácora sanitaria", tab: "Bitácora", icon: "edit" },
  { key: "analisis", label: "Análisis de agua y hielo", tab: "Análisis", icon: "drop" },
  {
    key: "verificaciones",
    label: "Verificaciones y acciones",
    tab: "Verificaciones",
    icon: "shield",
  },
] as const;

export type SanitarySection = (typeof SANITARY_SECTIONS)[number]["key"];
export const sanitaryPath = (section: SanitarySection) => `/sanitario/${section}`;

export const canReadSanitary = (permissions: readonly string[]) =>
  ["equipment.read", "files.read", "maintenance.orders-read"].every((code) =>
    permissions.includes(code),
  );

export const sanitaryDestinations = (permissions: readonly string[]): NavDestination[] =>
  canReadSanitary(permissions)
    ? SANITARY_SECTIONS.map(({ key, label, icon }) => ({
        key,
        label,
        icon,
        href: sanitaryPath(key),
        group: "Control sanitario",
        placement: "sidebar",
      }))
    : [];

/**
 * «Ejemplos de interfaz» (F6-09/F6-10): example screens of every layout and state. Only demo sessions get
 * it, so it never reaches a real account; its pages answer 404 outside the demo too.
 */
export const TEMPLATES_DESTINATION: NavDestination = {
  key: "templates",
  href: "/plantillas",
  label: "Ejemplos de interfaz",
  icon: "layers",
  group: "Demo",
  placement: "sidebar",
};

export const isAuthorized = (destination: Destination, capabilities: ContextCapabilities) =>
  capabilities.permissions.includes(destination.permission) &&
  (!destination.requiresMfa || capabilities.mfaVerified) &&
  (!destination.requiresAccountWide || capabilities.accountWide);

export const authorizedDestinations = (
  capabilities: ContextCapabilities,
  workspace?: {
    configuration?: EquipmentConfigurationAccess | undefined;
    accessMode: string;
  } | null,
): NavDestination[] =>
  DESTINATIONS.filter(
    (destination) =>
      isAuthorized(destination, capabilities) &&
      (destination.key !== "configuration" ||
        accountConfigurationMode(workspace?.configuration, workspace?.accessMode) !== "hidden"),
  ).map(({ key, href, label, icon, group, placement }) => ({
    key,
    href,
    label,
    icon,
    group,
    placement,
  }));

export const linkLabel = (item: NavDestination) => {
  switch (item.key) {
    case "branches":
      return "Directorio";
    case "machines":
      return "Inventario";
    case "maintenance":
      return "Calendario";
    case "account":
      return "Configuración";
    default:
      return item.label;
  }
};

const sections: ReadonlyArray<readonly [string, readonly NavDestination["key"][]]> = [
  ["General", ["summary", "notifications"]],
  ["Equipos", ["branches", "machines", "requests"]],
  ["Mantenimiento", ["maintenance", "activities", "tickets", "orders", "parts"]],
  ["Control sanitario", SANITARY_SECTIONS.map((item) => item.key)],
  ["Documentos", ["files"]],
  [
    "Administración",
    ["account", "users", "transfers", "configuration", "subscription", "audit", "jobs", "ice24"],
  ],
  ["Demo", ["templates"]],
];

/** Presentation only. Keep the original objects so details retain their current link. */
export const groupsOf = (destinations: readonly NavDestination[]) =>
  sections
    .map(
      ([label, keys]) => [label, destinations.filter((item) => keys.includes(item.key))] as const,
    )
    .filter(([, items]) => items.length);

export const bottomDestinations = (destinations: readonly NavDestination[]) =>
  destinations.filter((destination) => destination.placement === "bottom").slice(0, BOTTOM_LIMIT);

/** Tabs share paths. Details inherit their list, even on a direct visit or browser Back. */
export function currentDestination(
  pathname: string,
  query: Pick<URLSearchParams, "getAll">,
  destinations: readonly NavDestination[],
) {
  const tab = query.getAll("pestana");
  const section = tab.length === 1 ? tab[0] : undefined;
  const view = query.getAll("view");
  const byKey = (key: DestinationKey) => destinations.find((item) => item.key === key);
  if (pathname === "/machines" && (section === "requests" || section === "solicitudes"))
    return byKey("requests");
  if (pathname === "/account" && section === "configuracion") return byKey("configuration");
  if (pathname === "/account" && section === "transferencias") return byKey("transfers");
  if ((pathname === "/account" && section === "usuarios") || pathname.startsWith("/account/users/"))
    return byKey("users");
  if (pathname === "/maintenance" && view.length === 1 && view[0] === "list")
    return byKey("activities");
  if (pathname === "/maintenance/parts") return byKey("parts");
  if (pathname === "/maintenance/tickets" || pathname.startsWith("/maintenance/tickets/"))
    return byKey("tickets");
  if (
    pathname === "/maintenance/work-orders" ||
    pathname.startsWith("/maintenance/work-orders/") ||
    pathname === "/maintenance/synchronization"
  )
    return byKey("orders");
  return destinationOf(pathname, destinations);
}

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
  "/maintenance/parts",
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
