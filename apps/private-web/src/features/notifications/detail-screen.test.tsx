// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Notification } from "@ice24/contracts";
import { AccessProvider } from "../account-shell/access-provider";
import { readOnlyNotice } from "../account-shell/access";
import { NotificationDetailScreen } from "./detail-screen";

const id = "30000000-0000-4000-8000-000000000002";
const now = "2026-10-06T12:00:00.000Z";
const unread: Notification = {
  id,
  type: "machine.out_of_service",
  priority: "high",
  title: "Despachadora Centro está fuera de servicio",
  message: "El técnico reportó una falla en el compresor.",
  recipientUserId: id,
  relatedResource: { type: "machine", id },
  status: "unread",
  pinned: false,
  sentChannels: ["in_app"],
  escalationLevel: 0,
  occurredAt: now,
  readAt: null,
  acknowledgedAt: null,
  inProgressAt: null,
  resolvedAt: null,
  attentionResource: null,
  resolutionResource: null,
  conditionOpen: true,
  emailDelivery: null,
  audit: { createdAt: now, createdBy: id, updatedAt: now, updatedBy: id, version: 1 },
};
const fetchMock = vi.fn();
const posts = () =>
  fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
const screenFor = (initial: Notification | null, mode: "ACTIVE" | "READ_ONLY" = "ACTIVE") => (
  <AccessProvider initialMode={mode} initialNotice={readOnlyNotice(null, true)} billingOwner>
    <NotificationDetailScreen
      id={id}
      contextId="c"
      csrfToken="t"
      initial={initial}
      failure={null}
      backHref="/notifications?filtro=en-atencion&cursor=pagina-dos"
      timeZone="America/Mexico_City"
      initialNow={Date.parse(now)}
    />
  </AccessProvider>
);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("alert detail route (UXD-18)", () => {
  it("does not record a read during rendering, mounting, remounting or focus", async () => {
    const html = renderToString(screenFor(unread));
    expect(html).toContain('data-page-ready="false"');
    expect(fetchMock).not.toHaveBeenCalled();

    const view = render(screenFor(unread));
    screen.getByRole("button", { name: "Marcar leída" }).focus();
    view.rerender(screenFor(unread));
    expect(posts()).toHaveLength(0);
    expect(screen.getByRole("main").getAttribute("data-page-ready")).toBe("true");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(unread.title);
    expect(document.title).toBe(`${unread.title} · ICE24 OS`);
    const returnHref = screen.getByRole("link", { name: "Volver a avisos" }).getAttribute("href")!;
    const returnUrl = new URL(returnHref, "https://ice24.invalid");
    expect(returnUrl.pathname).toBe("/notifications");
    expect(Object.fromEntries(returnUrl.searchParams)).toEqual({
      filtro: "en-atencion",
      cursor: "pagina-dos",
      volverA: `fila-${id}`,
    });
    view.unmount();
    render(screenFor(unread));
    expect(posts()).toHaveLength(0);
  });

  it("records an explicit read in a read-only account without acknowledging it", async () => {
    const user = userEvent.setup();
    const read = { ...unread, status: "read", readAt: now, audit: { ...unread.audit, version: 2 } };
    fetchMock.mockImplementation(async () => Response.json(read));
    render(screenFor(unread, "READ_ONLY"));
    await user.click(screen.getByRole("button", { name: "Marcar leída" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]![0]).toBe(`/api/notifications/${id}/read`);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar leída" })).toBeNull());
    expect(screen.getByRole("button", { name: "Marcar enterado" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Esto no marca enterado ni resuelve");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it.each([1, 3])(
    "keeps the latest authorized version when the query after a confirmed read returns version %i",
    async (queryVersion) => {
      const user = userEvent.setup();
      const read: Notification = {
        ...unread,
        status: "read",
        readAt: now,
        audit: { ...unread.audit, version: 2 },
      };
      let queried: Notification =
        queryVersion === 1 ? unread : { ...read, audit: { ...read.audit, version: queryVersion } };
      const expectedVersion = Math.max(read.audit.version, queryVersion);
      fetchMock.mockImplementation(async (url: string) => {
        if (url.endsWith("/read")) return Response.json(read);
        if (url.endsWith("/acknowledge")) {
          queried = {
            ...read,
            status: "acknowledged",
            acknowledgedAt: now,
            audit: { ...read.audit, version: expectedVersion + 1 },
          };
          return Response.json(queried);
        }
        return Response.json(queried);
      });
      render(screenFor(unread));
      await user.click(screen.getByRole("button", { name: "Marcar leída" }));
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Marcar leída" })).toBeNull(),
      );
      const acknowledge = screen.getByRole("button", { name: "Marcar enterado" });
      await waitFor(() => expect(acknowledge.getAttribute("aria-disabled")).not.toBe("true"));
      expect(screen.getByRole("article").getAttribute("data-status")).toBe("read");
      await user.click(acknowledge);
      await waitFor(() => expect(posts()).toHaveLength(2));
      const command = posts().find(([url]) => String(url).endsWith("/acknowledge"))!;
      expect(((command[1] as RequestInit).body as FormData).get("version")).toBe(
        String(expectedVersion),
      );
    },
  );

  it("keeps the state unconfirmed and offers retry when an explicit read is rejected", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      Response.json({ message: "Sin permiso", code: "ACCOUNT_READ_ONLY" }, { status: 403 }),
    );
    render(screenFor(unread, "READ_ONLY"));
    await user.click(screen.getByRole("button", { name: "Marcar leída" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(await screen.findByText("No se pudo marcar como leída")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marcar leída" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar lectura" })).toBeTruthy();
  });

  it("keeps the same idempotency key when retrying an unconfirmed explicit read", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      Response.json({ message: "No disponible", code: "DEPENDENCY_UNAVAILABLE" }, { status: 503 }),
    );
    render(screenFor(unread));
    await user.click(screen.getByRole("button", { name: "Marcar leída" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    await user.click(await screen.findByRole("button", { name: "Reintentar lectura" }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    const bodies = posts().map(([, init]) => (init as RequestInit).body as FormData);
    expect(bodies[0]!.get("key")).toBe(bodies[1]!.get("key"));
    expect(bodies[0]!.get("version")).toBe(bodies[1]!.get("version"));
  });

  it("shows operational labels, account dates and original time instants", () => {
    render(screenFor(unread));
    expect(screen.getByText("Máquina fuera de servicio")).toBeTruthy();
    expect(screen.queryByText("machine.out_of_service")).toBeNull();
    expect(screen.getByText(/Fechas en la zona de la cuenta: America\/Mexico_City/)).toBeTruthy();
    expect(screen.getByText("6 oct 2026, 06:00")).toBeTruthy();
    expect(document.querySelector(`time[datetime="${now}"]`)).toBeTruthy();
  });

  it("preserves a confirmed transition when the following read fails and retries only the query", async () => {
    const user = userEvent.setup();
    const confirmed = {
      ...unread,
      status: "acknowledged",
      readAt: now,
      acknowledgedAt: now,
      audit: { ...unread.audit, version: 2 },
    };
    let queryFails = true;
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      init.method === "POST"
        ? Response.json(confirmed)
        : queryFails
          ? Response.json({ message: "Servicio no disponible" }, { status: 503 })
          : Response.json(confirmed),
    );
    render(screenFor(unread));
    await user.click(screen.getByRole("button", { name: "Marcar enterado" }));
    await screen.findByText("No fue posible actualizar el detalle");
    expect(screen.getByRole("article").getAttribute("data-status")).toBe("acknowledged");
    expect(screen.getByRole("status").textContent).toContain("El cambio quedó auditado");
    expect(screen.queryByRole("button", { name: "Marcar enterado" })).toBeNull();
    expect(posts()).toHaveLength(1);
    queryFails = false;
    await user.click(screen.getByRole("button", { name: "Reintentar consulta" }));
    await waitFor(() =>
      expect(screen.queryByText("No fue posible actualizar el detalle")).toBeNull(),
    );
    expect(posts()).toHaveLength(1);
    expect(screen.getByRole("article").getAttribute("data-status")).toBe("acknowledged");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it.each([401, 403, 404])(
    "removes private detail when the query after a confirmed read returns %i",
    async (status) => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
        init.method === "POST"
          ? Response.json({
              ...unread,
              status: "read",
              readAt: now,
              audit: { ...unread.audit, version: 2 },
            })
          : Response.json({ message: "El aviso no está disponible." }, { status }),
      );
      render(screenFor(unread));
      await user.click(screen.getByRole("button", { name: "Marcar leída" }));
      await screen.findByText("El aviso no está disponible.");
      expect(screen.queryByRole("article")).toBeNull();
      expect(screen.queryByText(unread.title)).toBeNull();
      expect(screen.queryByText(unread.message)).toBeNull();
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Aviso");
      expect(screen.queryByRole("button", { name: "Marcar leída" })).toBeNull();
      expect(posts()).toHaveLength(1);
    },
  );

  it("explains an alert that is no longer available, with the way back", () => {
    render(screenFor(null));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Aviso");
    expect(screen.getByText("Este aviso ya no está disponible.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver a avisos" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
