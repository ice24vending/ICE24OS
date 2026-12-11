import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DemoRequest, capabilities } from "../../server/demo/api";
import { DEMO_PERSONAS, type DemoPersonaKey } from "../../server/demo/personas";
import { defaultDemoState } from "../../server/demo/state";
import {
  BOTTOM_LIMIT,
  DESTINATIONS,
  authorizedDestinations,
  bottomDestinations,
  breadcrumbsFor,
  groupsOf,
  sectionOf,
} from "./destinations";
import { PrivateShell } from "./private-shell";

let pathname = "/audit";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

/** Capabilities of a persona, decided by the real `authorize()` over the seeded role grants. */
const capabilitiesOf = (persona: DemoPersonaKey, mode: "ACTIVE" | "SUSPENDED" = "ACTIVE") =>
  capabilities(new DemoRequest({ ...defaultDemoState(), persona, mode }, Date.now()));
const keysOf = (persona: DemoPersonaKey) =>
  authorizedDestinations(capabilitiesOf(persona)).map((destination) => destination.key);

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
  it.each<[DemoPersonaKey, string[]]>([
    [
      "owner",
      [
        "summary",
        "branches",
        "machines",
        "notifications",
        "account",
        "subscription",
        "audit",
        "files",
        "profile",
      ],
    ],
    // Branch- and machine-scoped roles never see the account settings.
    ["admin", ["summary", "branches", "machines", "notifications", "files", "profile"]],
    ["technician", ["summary", "branches", "machines", "notifications", "files", "profile"]],
    [
      "readonly",
      ["summary", "branches", "machines", "notifications", "account", "audit", "files", "profile"],
    ],
    [
      "ice24",
      [
        "summary",
        "branches",
        "machines",
        "notifications",
        "account",
        "subscription",
        "ice24",
        "profile",
      ],
    ],
    [
      "platform",
      [
        "summary",
        "branches",
        "machines",
        "notifications",
        "account",
        "subscription",
        "audit",
        "jobs",
        "ice24",
        "files",
        "profile",
      ],
    ],
  ])("%s sees exactly its authorized destinations", (persona, expected) => {
    const withMaintenance = [...expected];
    withMaintenance.splice(withMaintenance.indexOf("machines") + 1, 0, "maintenance");
    expect(keysOf(persona)).toEqual(withMaintenance);
  });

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

  it("places Documentos after Administración and ICE24, immediately before Mi cuenta", () => {
    expect(
      groupsOf(authorizedDestinations(capabilitiesOf("platform"))).map(([group]) => group),
    ).toEqual(["Inicio", "Operación", "Administración", "ICE24", "Documentos", "Mi cuenta"]);
  });

  it.each(Object.keys(DEMO_PERSONAS) as DemoPersonaKey[])(
    "keeps Mantenimiento among the mobile shortcuts for %s; Avisos stays on the top bell (UXD-28)",
    (persona) => {
      expect(
        bottomDestinations(authorizedDestinations(capabilitiesOf(persona))).map((item) => item.key),
      ).toEqual(
        persona === "ice24"
          ? ["summary", "machines", "maintenance", "profile"]
          : ["summary", "machines", "maintenance", "files"],
      );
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
        destinations={authorizedDestinations(capabilitiesOf(persona))}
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
    for (const href of ["/audit", "/jobs", "/subscription"])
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
    // The user appears once, in the topbar, as the way into «Mi perfil».
    expect(html.match(/Laura Méndez/gu)?.length).toBe(1);
    expect(html).toContain(">Más<");
  });

  it("explains a menu that could not be loaded instead of guessing it", () => {
    const html = render("owner", false);
    expect(html).toContain("No fue posible cargar tu menú");
    expect(html).not.toContain('href="/audit"');
  });
});
