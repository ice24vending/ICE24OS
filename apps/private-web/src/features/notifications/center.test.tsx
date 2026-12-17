// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Notification, NotificationPage } from "@ice24/contracts";
import { NotificationCenter } from "./center";
import { FILTERS, type FilterId } from "./filters";

const id = "11111111-1111-4111-8111-111111111111";
const now = "2026-10-06T12:00:00.000Z";
const critical: Notification = {
  id,
  type: "subscription.payment_failed",
  priority: "critical",
  title: "Pago de suscripción rechazado",
  message: "Stripe rechazó el cobro; la cuenta pasó a modo lectura.",
  recipientUserId: id,
  relatedResource: { type: "subscription", id },
  status: "read",
  pinned: true,
  sentChannels: ["in_app", "email"],
  escalationLevel: 0,
  occurredAt: now,
  readAt: now,
  acknowledgedAt: null,
  inProgressAt: null,
  resolvedAt: null,
  attentionResource: null,
  resolutionResource: null,
  conditionOpen: true,
  emailDelivery: { status: "delivered", updatedAt: now },
  audit: { createdAt: now, createdBy: id, updatedAt: now, updatedBy: id, version: 2 },
};
const unreadHigh: Notification = {
  ...critical,
  id: "22222222-2222-4222-8222-222222222222",
  type: "machine.out_of_service",
  priority: "high",
  title: "Despachadora fuera de servicio",
  status: "unread",
  pinned: false,
  readAt: null,
  relatedResource: { type: "machine", id },
};
const page = (items: Notification[], cursor: string | null = null): NotificationPage => ({
  items,
  page: { hasMore: cursor !== null, nextCursor: cursor },
});
const element = (
  items: Notification[],
  failure: { kind: "forbidden" | "error"; message: string } | null = null,
  initialFilter: FilterId = "todas",
  cursor: string | null = null,
) => (
  <NotificationCenter
    initialFilter={initialFilter}
    contextId="c"
    csrfToken="t"
    timeZone="America/Mexico_City"
    initialNow={Date.parse(now)}
    initialSummary={{ badge: 1, unread: 1, pinned: 1, acknowledged: 0, inProgress: 0, resolved: 0 }}
    initialPinned={failure ? null : page(items.filter((item) => item.pinned))}
    initialPage={failure ? null : page(items, cursor)}
    initialFailure={failure}
  />
);
const center = (...args: Parameters<typeof element>) => renderToStaticMarkup(element(...args));
const wideScreen = (matches: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
const resultFor = (url: string, items: Notification[]) =>
  url.includes("view=summary")
    ? { badge: 1, unread: 1, pinned: 1, acknowledged: 0, inProgress: 0, resolved: 0 }
    : page(url.includes("pinned=true") ? items.filter((item) => item.pinned) : items);
/** Totals the API confirmed; «—» is an unknown one. */
const filterCounts = () =>
  within(screen.getByRole("region", { name: "Resumen de avisos" }))
    .queryAllByRole("link")
    .filter((link) => /^\d+$/u.test(link.querySelector("strong")?.textContent ?? ""));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("notification center states (F5-11, F5-12, UXD-18)", () => {
  it("keeps a read critical alert pinned without duplicating its row or actions", () => {
    const html = center([critical]);
    expect(html).toContain("Fijada");
    expect(html).toContain("Leído, sin enterado");
    expect(html.match(/Pago de suscripción rechazado/gu)).toHaveLength(1);
    expect(html).not.toContain(">Marcar enterado</button>");
  });
  it("shows an empty state that is not mistaken for an error", () => {
    const html = center([]);
    expect(html).toContain('data-state="empty"');
    expect(html).not.toContain('role="alert"');
  });
  it("shows no alerts without permission and errors with retry instead of empty data", () => {
    const forbidden = center([], {
      kind: "forbidden",
      message: "No tienes permiso para consultar avisos en este contexto.",
    });
    expect(forbidden).toContain("Sin permiso");
    expect(forbidden).not.toContain("Filtrar avisos");
    const failed = center([], { kind: "error", message: "No fue posible cargar las alertas." });
    expect(failed).toContain(">Reintentar consulta</button>");
    expect(failed).not.toContain('data-state="empty"');
  });
});

describe("reliable alert selection and filters (UXD-18)", () => {
  it("shows the full long critical message on demand and keeps reading distinct from acknowledgement", async () => {
    wideScreen(true);
    const message = "La máquina requiere una revisión del sistema de refrigeración. ".repeat(12);
    const acting: Notification = {
      ...unreadHigh,
      status: "in_progress",
      acknowledgedAt: now,
      inProgressAt: now,
    };
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(element([{ ...critical, message }, acting]));
    const rows = document.querySelectorAll(".alert-row");
    expect(rows[0]?.querySelector(".alert-row-status")?.textContent).toContain(
      "Lectura: Leído, sin enterado",
    );
    expect(rows[1]?.querySelector(".alert-row-status")?.textContent).toContain("Enterado");
    expect(rows[1]?.querySelector(".alert-attention")?.textContent).toContain("En atención");
    await userEvent.setup().click(within(rows[0] as HTMLElement).getByRole("link"));
    const detail = screen.getByRole("region", { name: "Detalle del aviso" });
    expect(detail.textContent).toContain(message);
    expect(within(detail).getByRole("button", { name: "Marcar enterado" })).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("offers distinct filters once and identifies the active one beyond color", () => {
    wideScreen(true);
    render(element([critical], null, "criticas-sin-enterado"));
    const filters = screen.getByRole<HTMLSelectElement>("combobox", { name: "Filtrar avisos" });
    expect([...filters.options].map((option) => option.label)).toEqual(
      FILTERS.map((option) => option.label),
    );
    expect(filters.value).toBe("criticas-sin-enterado");
    expect(screen.getAllByText(critical.title)).toHaveLength(1);
  });
  it("reads the list as a table in the chosen order and carries both to the detail", async () => {
    wideScreen(false);
    const fetchMock = vi.fn(async (url: string) => Response.json(resultFor(url, [unreadHigh])));
    vi.stubGlobal("fetch", fetchMock);
    render(element([unreadHigh]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "Tabla" }));
    for (const name of ["Prioridad", "Lectura", "Atención"])
      expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Ordenar por"), "priority");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes("sort=priority"))).toBe(true),
    );
    expect(window.location.search).toBe("?orden=priority&vista=lista");
    expect(
      (await screen.findByRole("link", { name: `Ver detalle ${unreadHigh.title}` })).getAttribute(
        "href",
      ),
    ).toBe(`/notifications/${unreadHigh.id}?orden=priority&vista=lista`);
  });
  it("keeps a plain detail route with its filter and return-focus anchor on narrow screens", () => {
    wideScreen(false);
    render(element([unreadHigh], null, "no-enteradas"));
    const link = screen.getByRole("link", { name: "Ver detalle" });
    expect(link.getAttribute("href")).toBe(`/notifications/${unreadHigh.id}?filtro=no-enteradas`);
    expect(link.getAttribute("id")).toBe(`fila-${unreadHigh.id}`);
    expect(link.hasAttribute("data-row-link")).toBe(true);
    expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
  });
  it("keeps the list usable beside the panel and returns focus to the selected row", async () => {
    wideScreen(true);
    const other: Notification = { ...unreadHigh, status: "read", readAt: now };
    const acknowledged: Notification = { ...critical, status: "acknowledged", pinned: false };
    render(element([other, acknowledged], null, "criticas"));
    const user = userEvent.setup();
    const [first, second] = screen.getAllByRole("link", { name: "Ver detalle" });
    await user.click(first!);
    // The list stays in the page: another row can be opened without closing the panel.
    await user.click(second!);
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    expect(document.activeElement).toBe(
      within(panel).getByRole("heading", { name: "Detalle del aviso" }),
    );
    expect(within(panel).getByRole("link", { name: "Abrir página" }).getAttribute("href")).toBe(
      second!.getAttribute("href"),
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
    expect(document.activeElement).toBe(second);
  });
  it("opens another alert while a read is in flight and registers both reads", async () => {
    wideScreen(true);
    const second: Notification = {
      ...unreadHigh,
      id: unreadHigh.id.replace(/.$/u, "f"),
      title: "Segundo aviso",
    };
    const list = [unreadHigh, second];
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    const fetchMock = vi.fn(async (url: string) => {
      if (!url.endsWith("/read")) return Response.json(resultFor(url, list));
      const index = list.findIndex((item) => url.includes(item.id));
      if (index === 0) await held;
      const item = list[index]!;
      list[index] = {
        ...item,
        status: "read",
        readAt: now,
        audit: { ...item.audit, version: item.audit.version + 1 },
      };
      return Response.json(list[index]);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([...list]));
    const user = userEvent.setup();
    const links = screen.getAllByRole("link", { name: "Ver detalle" });
    await user.click(links[0]!);
    await user.click(links[1]!);
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    expect(within(panel).getByText("Segundo aviso")).toBeTruthy();
    await act(async () => release?.());
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.map(([url]) => url).filter((url) => url.endsWith("/read")),
      ).toEqual([unreadHigh, second].map(({ id }) => `/api/notifications/${id}/read`)),
    );
  });
  it("does not select or mutate on mounting, focusing or refreshing", async () => {
    wideScreen(true);
    const fetchMock = vi.fn(async (url: string) => Response.json(resultFor(url, [unreadHigh])));
    vi.stubGlobal("fetch", fetchMock);
    render(element([unreadHigh]));
    expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
    const link = screen.getByRole("link", { name: "Ver detalle" });
    link.focus();
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: /Actualizar/u }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      fetchMock.mock.calls.some(([url]) =>
        /\/(read|acknowledge|start-attention|resolve)$/u.test(url),
      ),
    ).toBe(false);
    expect(link.hasAttribute("aria-current")).toBe(false);
    expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
  });
  it("selects after a click and confirms reading without acknowledging or unpinning", async () => {
    wideScreen(true);
    const unreadCritical = { ...critical, status: "unread" as const, readAt: null };
    let current: Notification = unreadCritical;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/read")) {
        current = {
          ...unreadCritical,
          status: "read",
          readAt: now,
          audit: { ...critical.audit, version: 3 },
        };
        return Response.json(current);
      }
      return Response.json(resultFor(url, [current]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([unreadCritical]));
    const link = screen.getByRole("link", { name: "Ver detalle" });
    await userEvent.setup().click(link);
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await waitFor(() =>
      expect(panel.querySelector('.ids-alert[data-status="read"]')).not.toBeNull(),
    );
    expect(link.getAttribute("aria-current")).toBe("true");
    expect(link.getAttribute("aria-controls")).toBe(panel.parentElement!.id);
    expect(document.activeElement?.textContent).toBe("Detalle del aviso");
    expect(panel.textContent).toContain("Fijada");
    expect(current.acknowledgedAt).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/read"))).toHaveLength(1);
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/acknowledge"))).toBe(false);
  });
  it("keeps a rejected read unread and the selected detail usable", async () => {
    wideScreen(true);
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/read")
        ? Response.json(
            { message: "No disponible", code: "DEPENDENCY_UNAVAILABLE" },
            { status: 503 },
          )
        : Response.json(resultFor(url, [unreadHigh])),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(element([unreadHigh]));
    await userEvent.setup().click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/read"))).toHaveLength(1),
    );
    expect(panel.textContent).toContain("No leída");
    expect(within(panel).getByRole("button", { name: "Marcar enterado" })).toBeTruthy();
  });
  it("retains a confirmed transition when the following query fails", async () => {
    wideScreen(true);
    const updated: Notification = {
      ...critical,
      status: "acknowledged",
      acknowledgedAt: now,
      pinned: false,
      audit: { ...critical.audit, version: critical.audit.version + 1 },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith("/acknowledge")
          ? Response.json(updated)
          : Response.json(
              { message: "Consulta temporalmente no disponible", code: "DEPENDENCY_UNAVAILABLE" },
              { status: 503 },
            ),
      ),
    );
    render(element([critical]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
    await waitFor(() =>
      expect(panel.querySelector('.ids-alert[data-status="acknowledged"]')).not.toBeNull(),
    );
    await screen.findByRole("button", { name: "Reintentar consulta" });
    expect(document.querySelector('.alert-row[data-status="acknowledged"]')).not.toBeNull();
    expect(document.querySelector(".alert-row-pinned")).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar consulta" })).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Marcar enterado" })).toBeNull();
  });
  it("keeps a conflict beside its detail action with only one recovery message", async () => {
    wideScreen(true);
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/start-attention")
        ? Response.json(
            { message: "El aviso cambió desde que lo consultaste.", code: "PRECONDITION_FAILED" },
            { status: 412 },
          )
        : Response.json(resultFor(url, [critical])),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(element([critical]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await user.click(within(panel).getByRole("button", { name: "Atender" }));
    await screen.findByText("El aviso cambió desde que lo consultaste.");
    expect(screen.getAllByText("El aviso cambió desde que lo consultaste.")).toHaveLength(1);
    expect(within(panel).getByText("El aviso cambió desde que lo consultaste.")).toBeTruthy();
    expect(document.querySelector(".alert-list")?.textContent).not.toContain(
      "El aviso cambió desde que lo consultaste.",
    );
  });

  it.each(["todas", "criticas-sin-enterado", "no-enteradas"] as const)(
    "keeps confirmed read and acknowledgement versions against stale queries in %s",
    async (filter) => {
      wideScreen(true);
      const initial: Notification = {
        ...critical,
        status: "unread",
        readAt: null,
        audit: { ...critical.audit, version: 1 },
      };
      const read: Notification = {
        ...initial,
        status: "read",
        readAt: now,
        audit: { ...initial.audit, version: 2 },
      };
      const acknowledged: Notification = {
        ...read,
        status: "acknowledged",
        acknowledgedAt: now,
        pinned: false,
        audit: { ...read.audit, version: 3 },
      };
      let queried = initial;
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/read")) return Response.json(read);
        if (url.endsWith("/acknowledge")) {
          expect((init?.body as FormData).get("version")).toBe("2");
          return Response.json(acknowledged);
        }
        if (url.endsWith(`/${initial.id}`)) return Response.json(queried);
        return Response.json(resultFor(url, [queried]));
      });
      vi.stubGlobal("fetch", fetchMock);
      render(element([initial], null, filter));
      const user = userEvent.setup();
      await user.click(screen.getByRole("link", { name: "Ver detalle" }));
      const panel = screen.getByRole("region", { name: "Detalle del aviso" });
      await waitFor(() =>
        expect(document.querySelector(".alert-workspace")?.getAttribute("aria-busy")).toBeNull(),
      );
      expect(panel.querySelector('.ids-alert[data-status="read"]')).not.toBeNull();
      expect(document.querySelector('.alert-row[data-status="read"]')).not.toBeNull();
      expect(filterCounts()).toHaveLength(0);
      await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
      await waitFor(() =>
        expect(document.querySelector(".alert-workspace")?.getAttribute("aria-busy")).toBeNull(),
      );
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/acknowledge"))).toHaveLength(1);
      expect(panel.querySelector('.ids-alert[data-status="acknowledged"]')).not.toBeNull();
      expect(document.querySelector(".alert-row-pinned")).toBeNull();
      if (filter === "todas")
        expect(document.querySelector('.alert-row[data-status="acknowledged"]')).not.toBeNull();
      else expect(document.querySelectorAll(".alert-row")).toHaveLength(0);
      expect(filterCounts()).toHaveLength(0);
      queried = acknowledged;
      await user.click(screen.getByRole("button", { name: /Actualizar/u }));
      await waitFor(() => expect(filterCounts()).toHaveLength(3));
      expect(panel.querySelector('.ids-alert[data-status="acknowledged"]')).not.toBeNull();
    },
  );

  it("does not downgrade a confirmed row or selection when load more repeats an older version", async () => {
    wideScreen(true);
    const initial: Notification = {
      ...unreadHigh,
      audit: { ...unreadHigh.audit, version: 1 },
    };
    const confirmed: Notification = {
      ...initial,
      status: "read",
      readAt: now,
      audit: { ...initial.audit, version: 2 },
    };
    const other: Notification = {
      ...critical,
      id: "33333333-3333-4333-8333-333333333333",
      pinned: false,
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/read")) return Response.json(confirmed);
      const params = new URL(url, "http://localhost").searchParams;
      if (params.get("cursor") === "second") return Response.json(page([initial, other]));
      if (params.get("view") === "summary" || params.get("pinned") === "true")
        return Response.json(resultFor(url, [initial]));
      return Response.json(page([initial], "second"));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([initial], null, "todas", "second"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    await waitFor(() =>
      expect(document.querySelector(".alert-workspace")?.getAttribute("aria-busy")).toBeNull(),
    );
    await user.click(screen.getByRole("button", { name: "Cargar más avisos" }));
    await waitFor(() => expect(document.querySelectorAll(".alert-row")).toHaveLength(2));
    const row = document.getElementById(`fila-${initial.id}`)!.closest(".alert-row")!;
    expect(row.getAttribute("data-status")).toBe("read");
    expect(
      screen
        .getByRole("region", { name: "Detalle del aviso" })
        .querySelector('.ids-alert[data-status="read"]'),
    ).not.toBeNull();
    expect(filterCounts()).toHaveLength(0);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/read"))).toHaveLength(1);
  });

  it("does not resurrect a confirmation missing from authorized lists and a 404 detail", async () => {
    wideScreen(true);
    const initial = { ...critical, audit: { ...critical.audit, version: 1 } };
    const confirmed: Notification = {
      ...initial,
      status: "acknowledged",
      pinned: false,
      acknowledgedAt: now,
      audit: { ...initial.audit, version: 2 },
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/acknowledge")) return Response.json(confirmed);
      if (url.endsWith(`/${initial.id}`))
        return Response.json(
          { code: "NOT_FOUND", message: "Aviso no disponible" },
          { status: 404 },
        );
      return Response.json(resultFor(url, []));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([initial]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull(),
    );
    expect(document.querySelectorAll(".alert-row")).toHaveLength(0);
    expect(document.body.textContent).not.toContain(initial.title);
    expect(document.body.textContent).not.toContain(initial.message);
    await user.click(screen.getByRole("button", { name: /Actualizar/u }));
    await waitFor(() =>
      expect(document.querySelector(".alert-workspace")?.getAttribute("aria-busy")).toBeNull(),
    );
    expect(document.querySelectorAll(".alert-row")).toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
  });

  it("preserves a newer queried version after acknowledging and uses it for the next action", async () => {
    wideScreen(true);
    const initial: Notification = {
      ...critical,
      conditionOpen: false,
      audit: { ...critical.audit, version: 1 },
    };
    const confirmed: Notification = {
      ...initial,
      status: "acknowledged",
      pinned: false,
      acknowledgedAt: now,
      audit: { ...initial.audit, version: 2 },
    };
    let current: Notification = {
      ...confirmed,
      status: "in_progress",
      inProgressAt: now,
      audit: { ...confirmed.audit, version: 3 },
    };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/acknowledge")) return Response.json(confirmed);
      if (url.endsWith("/resolve")) {
        expect((init?.body as FormData).get("version")).toBe("3");
        current = {
          ...current,
          status: "resolved",
          resolvedAt: now,
          audit: { ...current.audit, version: 4 },
        };
        return Response.json(current);
      }
      return Response.json(resultFor(url, [current]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([initial]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
    await waitFor(() =>
      expect(panel.querySelector('.ids-alert[data-status="in_progress"]')).not.toBeNull(),
    );
    const resolve = within(panel).getByRole("button", { name: "Marcar resuelta" });
    await waitFor(() => expect(resolve.getAttribute("aria-disabled")).not.toBe("true"));
    await user.click(resolve);
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/resolve"))).toHaveLength(1),
    );
    expect(
      (fetchMock.mock.calls.find(([url]) => url.endsWith("/resolve"))![1]?.body as FormData).get(
        "version",
      ),
    ).toBe("3");
  });

  it("keeps the newer queried version after opening an unread notice", async () => {
    wideScreen(true);
    const initial: Notification = { ...unreadHigh, audit: { ...unreadHigh.audit, version: 1 } };
    const confirmed: Notification = {
      ...initial,
      status: "read",
      readAt: now,
      audit: { ...initial.audit, version: 2 },
    };
    let current: Notification = {
      ...confirmed,
      status: "acknowledged",
      acknowledgedAt: now,
      audit: { ...confirmed.audit, version: 3 },
    };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/read")) return Response.json(confirmed);
      if (url.endsWith("/start-attention")) {
        expect((init?.body as FormData).get("version")).toBe("3");
        current = {
          ...current,
          status: "in_progress",
          inProgressAt: now,
          audit: { ...current.audit, version: 4 },
        };
        return Response.json(current);
      }
      return Response.json(resultFor(url, [current]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([initial]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    await waitFor(() =>
      expect(panel.querySelector('.ids-alert[data-status="acknowledged"]')).not.toBeNull(),
    );
    const attend = within(panel).getByRole("button", { name: "Atender" });
    await waitFor(() => expect(attend.getAttribute("aria-disabled")).not.toBe("true"));
    await user.click(attend);
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/start-attention"))).toHaveLength(
        1,
      ),
    );
    expect(
      (
        fetchMock.mock.calls.find(([url]) => url.endsWith("/start-attention"))![1]?.body as FormData
      ).get("version"),
    ).toBe("3");
  });

  for (const status of [401, 403]) {
    it(`removes private content when a confirmed action is followed by a ${status} query`, async () => {
      wideScreen(true);
      const updated: Notification = {
        ...critical,
        status: "acknowledged",
        pinned: false,
        acknowledgedAt: now,
      };
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) =>
          url.endsWith("/acknowledge")
            ? Response.json(updated)
            : Response.json(
                {
                  message: "Acceso revocado",
                  code: status === 401 ? "AUTHENTICATION_REQUIRED" : "FORBIDDEN",
                },
                { status },
              ),
        ),
      );
      render(element([critical]));
      const user = userEvent.setup();
      await user.click(screen.getByRole("link", { name: "Ver detalle" }));
      const panel = screen.getByRole("region", { name: "Detalle del aviso" });
      await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
      await screen.findByText("Acceso revocado");
      expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
      expect(document.body.innerHTML).not.toContain(critical.title);
      expect(document.body.innerHTML).not.toContain(critical.message);
      expect(document.querySelector(".alert-message")?.textContent).not.toContain("quedó auditado");
    });

    it(`removes an earlier private confirmation when refreshing returns ${status}`, async () => {
      wideScreen(true);
      let revoked = false;
      const updated: Notification = {
        ...critical,
        status: "acknowledged",
        pinned: false,
        acknowledgedAt: now,
      };
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          if (url.endsWith("/acknowledge")) return Response.json(updated);
          if (revoked)
            return Response.json(
              {
                message: "Acceso revocado",
                code: status === 401 ? "AUTHENTICATION_REQUIRED" : "FORBIDDEN",
              },
              { status },
            );
          return Response.json(resultFor(url, [updated]));
        }),
      );
      render(element([critical]));
      const user = userEvent.setup();
      await user.click(screen.getByRole("link", { name: "Ver detalle" }));
      const panel = screen.getByRole("region", { name: "Detalle del aviso" });
      await user.click(within(panel).getByRole("button", { name: "Marcar enterado" }));
      await waitFor(() =>
        expect(document.querySelector(".alert-message")?.textContent).toContain(critical.title),
      );
      revoked = true;
      await user.click(screen.getByRole("button", { name: /Actualizar/u }));
      await screen.findByText("Acceso revocado");
      expect(document.body.innerHTML).not.toContain(critical.title);
      expect(document.body.innerHTML).not.toContain(critical.message);
      expect(document.querySelector(".alert-message")?.textContent).not.toContain("quedó auditado");
      expect(screen.queryByRole("combobox", { name: "Filtrar avisos" })).toBeNull();
    });
  }
  it("explains that resolving waits for the linked condition and keeps the button focusable", async () => {
    wideScreen(true);
    render(element([{ ...critical, status: "acknowledged", pinned: false, acknowledgedAt: now }]));
    await userEvent.setup().click(screen.getByRole("link", { name: "Ver detalle" }));
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    const resolve = within(panel).getByRole("button", { name: "Marcar resuelta" });
    expect(resolve.getAttribute("aria-disabled")).toBe("true");
    expect(resolve.hasAttribute("disabled")).toBe(false);
    expect(
      document.getElementById(resolve.getAttribute("aria-describedby")!)?.textContent,
    ).toContain("cuando la causa esté cerrada");
  });
  it("keeps pinned, critical and unacknowledged queries distinct and clears previous selection", async () => {
    wideScreen(true);
    const fetchMock = vi.fn(async (url: string) => Response.json(resultFor(url, [critical])));
    vi.stubGlobal("fetch", fetchMock);
    render(element([critical]));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Ver detalle" }));
    const filters = screen.getByRole("combobox", { name: "Filtrar avisos" });
    for (const [label, key, value, filter] of [
      ["Críticas sin enterado", "pinned", "true", "criticas-sin-enterado"],
      ["Críticas", "priority", "critical", "criticas"],
      ["No enteradas", "unacknowledged", "true", "no-enteradas"],
    ] as const) {
      fetchMock.mockClear();
      await user.selectOptions(filters, label);
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(
            ([url]) => new URL(url, "http://localhost").searchParams.get(key) === value,
          ),
        ).toBe(true),
      );
      expect(window.location.search).toBe(`?filtro=${filter}`);
      expect(
        fetchMock.mock.calls.some(([url]) =>
          /\/(read|acknowledge|start-attention|resolve)$/u.test(url),
        ),
      ).toBe(false);
      expect(screen.queryByRole("region", { name: "Detalle del aviso" })).toBeNull();
    }
  });

  it("does not replace the current filter with an older response arriving late", async () => {
    wideScreen(true);
    const resolved: Notification = {
      ...unreadHigh,
      status: "resolved",
      title: "Evidencia revisada",
      resolvedAt: now,
    };
    let releaseCritical: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(async (url: string) => {
      const params = new URL(url, "http://localhost").searchParams;
      if (params.get("priority") === "critical")
        return new Promise<Response>((resolve) => {
          releaseCritical = resolve;
        });
      if (params.get("status") === "resolved") return Response.json(page([resolved]));
      return Response.json(resultFor(url, [critical]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([critical]));
    const user = userEvent.setup();
    const filters = screen.getByRole("combobox", { name: "Filtrar avisos" });
    await user.selectOptions(filters, "Críticas");
    await waitFor(() => expect(releaseCritical).toBeTypeOf("function"));
    await user.selectOptions(filters, "Resueltas");
    await screen.findByText(resolved.title);
    await act(async () => {
      releaseCritical!(Response.json(page([critical])));
    });
    expect(window.location.search).toBe("?filtro=resueltas");
    expect(document.querySelector(".alert-list")?.textContent).toContain(resolved.title);
    expect(document.querySelector(".alert-list")?.textContent).not.toContain(critical.title);
  });

  it("keeps loaded pages and their selected detail after refreshing", async () => {
    wideScreen(true);
    const second: Notification = { ...unreadHigh, status: "read", readAt: now };
    const fetchMock = vi.fn(async (url: string) => {
      const params = new URL(url, "http://localhost").searchParams;
      if (params.get("cursor") === "second") return Response.json(page([second]));
      if (params.get("view") === "summary" || params.get("pinned") === "true")
        return Response.json(resultFor(url, [critical]));
      return Response.json(page([critical], "second"));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(element([critical], null, "todas", "second"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cargar más avisos" }));
    await waitFor(() =>
      expect(screen.getAllByRole("link", { name: "Ver detalle" })).toHaveLength(2),
    );
    await user.click(document.getElementById(`fila-${second.id}`)!);
    const panel = screen.getByRole("region", { name: "Detalle del aviso" });
    expect(panel.textContent).toContain(second.title);
    await user.click(screen.getByRole("button", { name: /Actualizar/u }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url.includes("cursor=second"))).toHaveLength(2),
    );
    expect(screen.getAllByRole("link", { name: "Ver detalle" })).toHaveLength(2);
    expect(document.getElementById(`fila-${second.id}`)?.getAttribute("aria-current")).toBe("true");
    expect(panel.textContent).toContain(second.title);
  });
});
