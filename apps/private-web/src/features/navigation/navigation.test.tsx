import { machineAccessSchema } from "@ice24/contracts";
import type * as Bell from "../notifications/bell";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("../notifications/bell", async (importOriginal) => ({
  ...(await importOriginal<typeof Bell>()),
  useNotificationSummary: () => ({ badge: 4, pinned: 0 }),
}));
import { describe, expect, it, vi } from "vitest";

import { DemoRequest, equipmentWorkspace, capabilities } from "../../server/demo/api";
import { DEMO_PERSONAS, type DemoPersonaKey } from "../../server/demo/personas";
import { defaultDemoState } from "../../server/demo/state";
import {
  sanitaryDestinations,
  TEMPLATES_DESTINATION,
  BOTTOM_LIMIT,
  DESTINATIONS,
  authorizedDestinations,
  bottomDestinations,
  breadcrumbsFor,
  currentDestination,
  linkLabel,
  groupsOf,
  sectionOf,
} from "./destinations";
import { helpTips } from "./help-tips";
import { PrivateShell } from "./private-shell";

let pathname = "/audit";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

/** Capabilities of a persona, decided by the real `authorize()` over the seeded role grants. */
const capabilitiesOf = (persona: DemoPersonaKey, mode: "ACTIVE" | "SUSPENDED" = "ACTIVE") =>
  capabilities(new DemoRequest({ ...defaultDemoState(), persona, mode }, Date.now()));
const menuOf = (persona: DemoPersonaKey) =>
  authorizedDestinations(
    capabilitiesOf(persona),
    machineAccessSchema.parse(
      equipmentWorkspace(new DemoRequest({ ...defaultDemoState(), persona }, Date.now())),
    ),
  );
const keysOf = (persona: DemoPersonaKey) => menuOf(persona).map((destination) => destination.key);

describe("destination registry", () => {
  it.each([
    ["/summary", "Inicio"],
    ["/machines", "Operación"],
    ["/maintenance/tickets/123", "Operación"],
    ["/files", "Documentos"],
    ["/audit", "Administración"],
    ["/ice24", "ICE24"],
    ["/profile", "Mi cuenta"],
    ["/plantillas/detalle/123", "Demo"],
  ])("uses the real menu group for %s", (path, group) => {
    expect(sectionOf(path)).toBe(group);
  });

  it("does not invent a section for unknown destinations", () => {
    expect(sectionOf("/unknown")).toBeUndefined();
  });
  it("declares each destination once with its permission, module and placement", () => {
    expect(new Set(DESTINATIONS.map((d) => d.key)).size).toBe(DESTINATIONS.length);
    expect(new Set(DESTINATIONS.map((d) => d.href)).size).toBe(DESTINATIONS.length);
    for (const destination of DESTINATIONS) {
      expect(destination.permission).toMatch(/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/);
      expect(destination.module).not.toBe("");
    }
  });

  // Positive and negative per role (AppFlow FL-02): what each persona sees and never sees.
  const operating = [
    "summary",
    "branches",
    "machines",
    "requests",
    "maintenance",
    "activities",
    "tickets",
    "orders",
    "parts",
    "notifications",
  ];
  const administration = ["account", "users", "transfers", "configuration"];
  it.each<[DemoPersonaKey, string[]]>([
    ["owner", [...operating, "files", ...administration, "subscription", "audit", "profile"]],
    ["admin", [...operating, "files", "profile"]],
    ["technician", [...operating, "files", "profile"]],
    ["readonly", [...operating, "files", ...administration, "audit", "profile"]],
    ["ice24", [...operating, ...administration, "subscription", "ice24", "profile"]],
    [
      "platform",
      [
        ...operating,
        "files",
        ...administration,
        "subscription",
        "audit",
        "jobs",
        "ice24",
        "profile",
      ],
    ],
  ])("%s sees exactly its authorized destinations", (persona, expected) => {
    expect(keysOf(persona)).toEqual(expected);
  });

  it.each(Object.keys(DEMO_PERSONAS) as DemoPersonaKey[])(
    "gives every visible menu entry a distinct icon for %s",
    (persona) => {
      const access = capabilitiesOf(persona);
      const icons = groupsOf([
        ...menuOf(persona),
        ...sanitaryDestinations(access.permissions),
        TEMPLATES_DESTINATION,
      ]).flatMap(([, items]) => items.map((item) => item.icon));
      expect(new Set(icons).size).toBe(icons.length);
    },
  );
  it("covers every demo persona", () => {
    expect(Object.keys(DEMO_PERSONAS).sort()).toEqual(
      ["owner", "admin", "technician", "readonly", "ice24", "platform"].sort(),
    );
  });

  it("shows nothing for a suspended account (deny by default)", () => {
    expect(authorizedDestinations(capabilitiesOf("owner", "SUSPENDED"))).toEqual([]);
  });

  it("hides an MFA destination until the session is verified", () => {
    const granted = { permissions: ["jobs.admin-read"], mfaVerified: false, accountWide: true };
    expect(authorizedDestinations(granted)).toEqual([]);
    expect(authorizedDestinations({ ...granted, mfaVerified: true }).map((d) => d.key)).toEqual([
      "jobs",
    ]);
  });

  it("hides the account settings from a context limited to branches or machines", () => {
    const granted = { permissions: ["equipment.read"], mfaVerified: false, accountWide: false };
    expect(authorizedDestinations(granted).map((d) => d.key)).toEqual([
      "summary",
      "branches",
      "machines",
      "requests",
    ]);
    expect(authorizedDestinations({ ...granted, accountWide: true }).map((d) => d.key)).toContain(
      "account",
    );
  });

  it("sends the browser only drawing data, never permissions", () => {
    for (const destination of authorizedDestinations(capabilitiesOf("platform")))
      expect(Object.keys(destination).sort()).toEqual(
        ["group", "href", "icon", "key", "label", "placement"].sort(),
      );
  });

  it("keeps the bottom bar within five items with «Más»", () => {
    for (const persona of Object.keys(DEMO_PERSONAS) as DemoPersonaKey[])
      expect(
        bottomDestinations(authorizedDestinations(capabilitiesOf(persona))).length,
      ).toBeLessThanOrEqual(BOTTOM_LIMIT);
    expect(BOTTOM_LIMIT + 1).toBeLessThanOrEqual(5);
  });

  it("keeps administration last and exposes only authorized children", () => {
    const menu = groupsOf(menuOf("platform"));
    expect(
      menu.map(([parent, items]) => [
        parent,
        items.map((item) =>
          ["branches", "machines"].includes(item.key) ? item.label : linkLabel(item),
        ),
      ]),
    ).toEqual([
      ["General", ["Resumen", "Avisos"]],
      ["Equipos", ["Sucursales", "Máquinas", "Solicitudes"]],
      [
        "Mantenimiento",
        ["Calendario", "Actividades", "Tickets", "Órdenes", "Insumos y refacciones"],
      ],
      ["Documentos", ["Archivos privados"]],
      [
        "Administración",
        [
          "Configuración",
          "Usuarios",
          "Transferencias",
          "Componentes y frecuencias",
          "Suscripción",
          "Auditoría",
          "Centro de trabajos",
          "Administración ICE24",
        ],
      ],
    ]);
  });

  it.each([
    ["maintenance.tickets-read", ["Tickets"]],
    ["maintenance.orders-read", ["Órdenes", "Insumos y refacciones"]],
    ["maintenance.read", ["Calendario", "Actividades"]],
  ] as const)("keeps %s independent of the other maintenance permissions", (permission, labels) => {
    const menu = groupsOf(
      authorizedDestinations({ permissions: [permission], accountWide: false, mfaVerified: false }),
    );
    expect(menu.map(([p, children]) => [p, children.map(linkLabel)])).toEqual([
      ["Mantenimiento", labels],
    ]);
  });

  it.each([
    ["/machines?open=true&pestana=solicitudes", "requests"],
    ["/machines?pestana=requests", "requests"],
    ["/machines/abc", "machines"],
    ["/account?pestana=usuarios", "users"],
    ["/account?pestana=configuracion", "configuration"],
    ["/account/users/invite", "users"],
    ["/account?pestana=transferencias", "transfers"],
    ["/maintenance?view=list", "activities"],
    ["/maintenance?view=calendar", "maintenance"],
    ["/maintenance/parts", "parts"],
    ["/maintenance/work-orders/1/review", "orders"],
    ["/maintenance/tickets/new", "tickets"],
  ])("selects the correct child for %s", (path, key) => {
    const url = new URL(path, "https://example.test");
    const active = (persona: DemoPersonaKey) =>
      currentDestination(url.pathname, url.searchParams, menuOf(persona));
    expect(active("owner")?.key).toBe(key);
    if (path.startsWith("/account")) expect(active("technician")).toBeUndefined();
  });

  it("filters action tips by role, authorized destinations and MFA", () => {
    const tips = (persona: DemoPersonaKey) =>
      helpTips(authorizedDestinations(capabilitiesOf(persona)), capabilitiesOf(persona));
    expect(tips("readonly")).toEqual({});
    expect(tips("technician").orders?.[0]).toBe("Registra el trabajo");
    expect(tips("owner").orders?.[0]).toBe("Revisa el cierre");
    expect(tips("owner").users).toBeDefined();
    const owner = capabilitiesOf("owner");
    expect(
      helpTips(authorizedDestinations(owner), { ...owner, mfaVerified: false }).users,
    ).toBeUndefined();
    expect(helpTips([], owner)).toEqual({});
  });

  it.each(Object.keys(DEMO_PERSONAS) as DemoPersonaKey[])(
    "keeps Mantenimiento among the mobile shortcuts for %s; Avisos stays on the top bell (UXD-28)",
    (persona) => {
      expect(
        bottomDestinations(authorizedDestinations(capabilitiesOf(persona))).map((item) => item.key),
      ).toEqual(["summary", "machines", "maintenance", "profile"]);
      expect(BOTTOM_LIMIT).toBe(4);
    },
  );

  it("builds breadcrumbs from the route under its destination", () => {
    const destinations = authorizedDestinations(capabilitiesOf("owner"));
    expect(breadcrumbsFor("/audit", destinations)).toEqual([
      { label: "Auditoría", href: "/audit" },
    ]);
    expect(breadcrumbsFor("/branches/sucursal-centro", destinations)).toEqual([
      { label: "Sucursales", href: "/branches" },
      { label: "Sucursal centro", href: "/branches/sucursal-centro" },
    ]);
    // Section-tab siblings show the tabs instead of a trail; their deeper pages keep it (UXD-15).
    expect(breadcrumbsFor("/maintenance/work-orders", destinations)).toEqual([
      { label: "Mantenimiento", href: "/maintenance" },
    ]);
    expect(breadcrumbsFor("/maintenance/tickets/new", destinations)).toEqual([
      { label: "Mantenimiento", href: "/maintenance" },
      { label: "Tickets", href: "/maintenance/tickets" },
      { label: "Reportar falla", href: "/maintenance/tickets/new" },
    ]);
    // A path of a destination the viewer cannot open gets no crumbs.
    expect(breadcrumbsFor("/jobs/abc", destinations)).toEqual([]);
  });
});

describe("PrivateShell", () => {
  const render = (persona: DemoPersonaKey, menuAvailable = true) =>
    renderToStaticMarkup(
      <PrivateShell
        destinations={menuAvailable ? menuOf(persona) : []}
        tips={{}}
        menuAvailable={menuAvailable}
        userName="Laura Méndez"
        contextId="c"
        csrfToken="t"
        selector={{
          current: {
            accountId: "a",
            accountName: "Hielo Polar",
            roles: "Propietario de cuenta",
            readOnly: false,
          },
          accounts: [],
          options: { branches: [], machines: [] },
          branch: null,
          machine: null,
          focusLost: false,
        }}
      >
        <main id="main-content">Contenido</main>
      </PrivateShell>,
    );

  it("exposes the configuration link only with confirmed workspace access", () => {
    const href = 'href="/account?pestana=configuracion"';
    expect(render("owner")).toContain(href);
    expect(render("readonly")).toContain(href);
    expect(render("admin")).not.toContain(href);
    expect(
      authorizedDestinations(capabilitiesOf("owner"), null).map((item) => item.key),
    ).not.toContain("configuration");
  });

  it("renders landmarks: header, main navigation, bottom navigation and the page main", () => {
    const html = render("owner");
    expect(html).toContain('<header class="shell-topbar"');
    expect(html.match(/aria-label="Navegación principal"/g)).toHaveLength(2); // sidebar + drawer
    expect(html).toContain('aria-label="Navegación inferior"');
    expect(html).toContain('<main id="main-content">');
  });

  it("marks the current destination with aria-current", () => {
    pathname = "/audit";
    const html = render("owner");
    expect(html).toMatch(
      /aria-current="page"[^>]*href="\/audit"|href="\/audit"[^>]*aria-current="page"/,
    );
  });

  it("does not render links to unauthorized destinations", () => {
    const html = render("technician");
    for (const href of [
      "/audit",
      "/jobs",
      "/subscription",
      "/account",
      "/account?pestana=usuarios",
      "/account?pestana=transferencias",
      "/account?pestana=configuracion",
    ])
      expect(html).not.toContain(`href="${href}"`);
    expect(html).toContain('href="/files"');
  });

  it("shows the context, the user and the controls with accessible names", () => {
    const html = render("owner");
    expect(html).toContain("Hielo Polar");
    expect(html).toContain("Laura Méndez");
    expect(html).toContain('aria-label="Abrir menú"');
    expect(html).toContain('aria-label="Cerrar menú"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="Contraer menú"');
    expect(html).toContain('aria-controls="shell-sidebar"');
    expect(html).toContain("4 avisos relevantes");
    expect(html).toContain("Avisos: 4 relevantes");
    expect(html).toContain('class="alert-badge" aria-hidden="true">4</span>');
    expect(html).toContain('aria-label="ICE24 OS"');
    expect(html).not.toContain("shell-menu__parent");
    expect(html.match(/Laura Méndez/gu)?.length).toBe(2);
    expect(html).toContain(">Más<");
  });

  it("explains a menu that could not be loaded instead of guessing it", () => {
    const html = render("owner", false);
    expect(html).toContain("No fue posible cargar tu menú");
    expect(html).not.toContain('href="/audit"');
  });

  it("keeps the topbar profile link when the menu is unavailable", () => {
    pathname = "/profile";
    const profile = render("owner", false);
    pathname = "/audit";
    expect(render("owner", false)).toContain('href="/profile"');
    expect(profile).toMatch(/<a [^>]*href="\/profile"[^>]*aria-current="page"/);
  });
});
