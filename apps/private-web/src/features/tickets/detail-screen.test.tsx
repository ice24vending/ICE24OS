// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const access = vi.hoisted(() => ({ canWrite: true, online: true, markReadOnly: vi.fn() }));
const navigation = vi.hoisted(() => ({
  query: "volver=%2Fmaintenance%2Ftickets%3Fpriority%3Dhigh",
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
}));
vi.mock("../account-shell/access-provider", () => ({ useAccountAccess: () => access }));
vi.mock("../context/unsaved-changes", () => ({
  useUnsavedChanges: vi.fn(),
  discardUnsavedChanges: vi.fn(),
}));
import { TicketDetailScreen } from "./detail-screen";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { DEMO_PERSONAS, ROLE_PERMISSIONS, type DemoPersonaKey } from "../../server/demo/personas";
const id = "70000000-0000-4000-8000-000000000384";
const linkedTicketId = "70000000-0000-4000-8000-000000000385";
const workOrderId = "10000000-0000-4000-8000-0000000007dd";
const props = { id, contextId: "context", csrfToken: "csrf", permissions: ROLE_PERMISSIONS.OW };
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      demoApiResponse(
        url.replace("/api/", ""),
        {},
        defaultDemoState(),
        Date.parse("2026-11-23T18:00:00Z"),
      ),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  access.canWrite = true;
  access.online = true;
  navigation.query = "volver=%2Fmaintenance%2Ftickets%3Fpriority%3Dhigh";
});
const loaded = () =>
  waitFor(() => expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true"));
describe("ticket detail", () => {
  it("returns from the breadcrumb to desde with filters, view and account context", async () => {
    const origin =
      "/maintenance/tickets?state=pending_assignment&priority=high&sort=recent&cuenta=account&sucursal=branch&vista=bloques";
    navigation.query = new URLSearchParams({
      desde: origin,
      volver: "/maintenance/tickets?priority=low&vista=lista",
    }).toString();
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const breadcrumb = screen.getByRole("navigation", { name: "Ruta de navegación" });
    expect(within(breadcrumb).getByRole("link", { name: "Tickets" }).getAttribute("href")).toBe(
      origin,
    );
  });
  it("keeps the legacy breadcrumb return when desde is absent", async () => {
    const origin = "/maintenance/tickets?priority=high&cuenta=account&sucursal=branch&vista=lista";
    navigation.query = new URLSearchParams({ volver: origin }).toString();
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const breadcrumb = screen.getByRole("navigation", { name: "Ruta de navegación" });
    expect(within(breadcrumb).getByRole("link", { name: "Tickets" }).getAttribute("href")).toBe(
      origin,
    );
  });
  it.each([
    "/maintenance/work-orders/70000000-0000-4000-8000-000000000201",
    "https://external.invalid/maintenance/tickets?priority=high",
    "//external.invalid/maintenance/tickets",
    "/maintenance/tickets/invalid",
    "/inventory",
    "",
  ])("uses the plain tickets breadcrumb for an ineligible desde: %s", async (origin) => {
    navigation.query = new URLSearchParams({
      desde: origin,
      volver: "/maintenance/tickets?priority=high&vista=bloques",
    }).toString();
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const breadcrumb = screen.getByRole("navigation", { name: "Ruta de navegación" });
    expect(within(breadcrumb).getByRole("link", { name: "Tickets" }).getAttribute("href")).toBe(
      "/maintenance/tickets",
    );
    if (origin.startsWith("/maintenance/work-orders/")) {
      expect(
        screen.getByRole("link", { name: "Volver a la orden" }).getAttribute("href"),
      ).toContain(origin);
    }
  });

  it("keeps maintenance navigation while loading and after loading", async () => {
    render(<TicketDetailScreen {...props} />);
    const expectNavigation = () => {
      const navigation = screen.getByRole("navigation", { name: "Mantenimiento" });
      expect(
        within(navigation).getByRole("link", { name: "Tickets" }).getAttribute("aria-current"),
      ).toBe("page");
      expect(within(navigation).getByRole("link", { name: "Órdenes" }).getAttribute("href")).toBe(
        "/maintenance/work-orders",
      );
    };
    expectNavigation();
    await loaded();
    expectNavigation();
  });
  it("orders the report, photos, diagnosis, assignment and history in one column", async () => {
    const response = await fetch("/api/tickets/" + id);
    const record = await response.json();
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ ...record, ticket: { ...record.ticket, diagnosis: null, evidenceIds: [] } }),
    );
    render(<TicketDetailScreen {...props} />);
    await loaded();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Descripción de la falla",
      "Fotos del reporte",
      "Diagnóstico",
      "Técnico y orden",
      "Seguimiento cronológico",
    ]);
    expect(document.querySelector(".ids-detail-layout__aside")).toBeNull();
    expect(screen.getByText(/se adjuntan al reportar/)).toBeTruthy();
    expect(screen.getByText("Falta registrar el diagnóstico.")).toBeTruthy();
    expect(screen.getByText("Sin técnico asignado.")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Guardar diagnóstico" })
        .classList.contains("ids-button--secondary"),
    ).toBe(true);
  });
  it("keeps the current diagnosis next to its labelled field and history", async () => {
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const input = screen.getByRole("textbox", { name: "Diagnóstico" }) as HTMLTextAreaElement;
    expect(input.value.length).toBeGreaterThanOrEqual(10);
    expect(
      document.querySelector(".uxd-tickets__stack form")?.previousElementSibling?.textContent,
    ).toBe(input.value);
    expect(screen.getByText("Diagnóstico actualizado")).toBeTruthy();
  });
  it("requests an audited file session and renders only its raster blob", async () => {
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = vi.fn(() => "blob:private-photo");
        static override revokeObjectURL = vi.fn();
      },
    );
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const requests: { url: string; body: FormData | undefined }[] = [];
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      requests.push({ url: String(url), body: init?.body as FormData | undefined });
      return String(url).startsWith("/api/files/")
        ? Response.json({
            url: "https://storage.example.test/private-signed-token",
            expiresAt: "2026-11-23T18:10:00Z",
          })
        : new Response(new Uint8Array([137, 80, 78, 71]), {
            headers: { "content-type": "image/png" },
          });
    });
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver foto 1" }));
    expect(
      (await screen.findByRole("img", { name: "Foto 1 del reporte de falla" })).getAttribute("src"),
    ).toBe("blob:private-photo");
    expect(requests[0]!.body?.get("csrfToken")).toBe("csrf");
    expect(document.body.innerHTML).not.toContain("private-signed-token");
  });
  it.each(["owner", "admin", "technician", "readonly"] as DemoPersonaKey[])(
    "shows only %s actions",
    async (persona) => {
      render(
        <TicketDetailScreen
          {...props}
          permissions={ROLE_PERMISSIONS[DEMO_PERSONAS[persona].role]}
        />,
      );
      await loaded();
      expect(!!screen.queryByRole("button", { name: "Guardar diagnóstico" })).toBe(
        persona !== "readonly",
      );
      expect(!!screen.queryByRole("link", { name: "Asignar técnico" })).toBe(
        ["owner", "admin"].includes(persona),
      );
      expect(screen.queryByRole("link", { name: "Ver orden de trabajo" })).toBeNull();
      expect(screen.getByText("Este ticket todavía no tiene una orden de trabajo.")).toBeTruthy();
      const links = screen.queryAllByRole("link", { name: /^Asignar técnico/ });
      expect(links).toHaveLength(["owner", "admin"].includes(persona) ? 2 : 0);
      if (["owner", "admin"].includes(persona)) {
        expect(links[0]!.getAttribute("href")).toBe(links[1]!.getAttribute("href"));
        expect(links[0]!.id).not.toEqual(links[1]!.id);
        expect(links[0]!.classList.contains("ids-button--primary")).toBe(true);
        expect(links[1]!.classList.contains("ids-button--secondary")).toBe(true);
        const assign = screen.getByRole("link", { name: "Asignar técnico" });
        expect(assign.closest("header")).toBeTruthy();
        expect(assign.id).toBe("fila-new-order");
        expect(assign.hasAttribute("data-row-link")).toBe(true);
      }
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByRole("link", { name: "Volver a tickets" }).getAttribute("href")).toContain(
        "priority=high",
      );
    },
  );
  it.each([
    { canWrite: false, online: true },
    { canWrite: true, online: false },
  ])("keeps the order link available with %o", async (mode) => {
    Object.assign(access, mode);
    render(<TicketDetailScreen {...props} id={linkedTicketId} />);
    await loaded();
    expect(screen.queryByRole("button", { name: "Guardar diagnóstico" })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Asignar técnico/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Ver orden de trabajo" }).closest("header"),
    ).toBeTruthy();
    expect(screen.getByText("Atención iniciada")).toBeTruthy();
  });
  it("shows neither action for a linked order without permission to read it", async () => {
    const permissions = props.permissions.filter(
      (permission) => permission !== "maintenance.orders-read",
    );
    render(<TicketDetailScreen {...props} id={linkedTicketId} permissions={permissions} />);
    await loaded();
    expect(screen.getByText("Asignado a Ana Torres")).toBeTruthy();
    expect(screen.getByText("OT-000014")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Ver orden de trabajo" })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Asignar técnico/ })).toBeNull();
  });
  it("keeps one top return and carries a nested origin and focus target to the order", async () => {
    const origin =
      "/maintenance/tickets?priority=high&vista=bloques&cuenta=account&sucursal=branch";
    navigation.query = new URLSearchParams({ desde: origin }).toString();
    render(<TicketDetailScreen {...props} id={linkedTicketId} />);
    await loaded();
    expect(screen.getAllByRole("link", { name: /^Volver a / })).toHaveLength(1);
    const back = new URL(
      screen.getByRole("link", { name: "Volver a tickets" }).getAttribute("href")!,
      "https://ice24.invalid",
    );
    expect(back.searchParams.get("cuenta")).toBe("account");
    expect(back.searchParams.get("vista")).toBe("bloques");
    const order = screen.getByRole("link", { name: "Ver orden de trabajo" });
    expect(order.closest("header")).toBe(
      screen.getByRole("heading", { level: 1 }).closest("header"),
    );
    expect(screen.queryByRole("link", { name: /^Asignar técnico/ })).toBeNull();
    expect(order.hasAttribute("data-row-link")).toBe(true);
    expect(order.id).toBe(`fila-${workOrderId}`);
    const href = new URL(order.getAttribute("href")!, "https://ice24.invalid");
    expect(href.pathname).toBe(`/maintenance/work-orders/${workOrderId}`);
    const nested = new URL(href.searchParams.get("desde")!, "https://ice24.invalid");
    expect(nested.pathname).toBe(`/maintenance/tickets/${linkedTicketId}`);
    expect(nested.searchParams.get("desde")).toBe(origin);
  });
  it("falls back safely for an invalid direct origin", async () => {
    navigation.query = "desde=https%3A%2F%2Fevil.invalid";
    render(<TicketDetailScreen {...props} />);
    await loaded();
    expect(screen.getByRole("link", { name: "Volver a tickets" }).getAttribute("href")).toMatch(
      /^\/maintenance\/tickets\?volverA=/,
    );
  });
  it("sends the current version and preserves the idempotency key and input after a failure", async () => {
    render(<TicketDetailScreen {...props} />);
    await loaded();
    const calls: FormData[] = [];
    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      calls.push(init!.body as FormData);
      return Response.json(
        {
          message: "Servicio no disponible",
          correlationId: "c0ffee00-0000-4000-8000-000000000099",
        },
        { status: 503 },
      );
    });
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("textbox", { name: "Motivo de la actualización" }),
      "Revisión del equipo",
    );
    for (let n = 0; n < 2; n++) {
      await user.click(screen.getByRole("button", { name: "Guardar diagnóstico" }));
      await screen.findByText("Servicio no disponible");
    }
    expect(calls).toHaveLength(2);
    expect(calls[0]!.get("version")).toBe("2");
    expect(calls[1]!.get("key")).toBe(calls[0]!.get("key"));
    expect(
      (screen.getByRole("textbox", { name: "Motivo de la actualización" }) as HTMLInputElement)
        .value,
    ).toBe("Revisión del equipo");
  });
});
