// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import SubscriptionPage from "../../app/(account)/subscription/page";
import { BranchesPage } from "../branches/page";
import { DemoRequest, subscriptionView } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoBrowserSession } from "../../server/demo/session";

const state = defaultDemoState();
const session = { ...demoBrowserSession(state), accessToken: "ordinary-session" };
vi.mock("../../server/session/session", () => ({ readBrowserSession: async () => session }));
vi.mock("../../server/account/shell", () => ({
  guardDestination: async () => null,
  loadAccountShell: async () => ({ billingOwner: true }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/branches/new",
}));
vi.mock("../../server/session/supabase-auth", () => ({
  callPrivateApi: async (path: string) =>
    Response.json(
      path === "subscription"
        ? subscriptionView(new DemoRequest(state, Date.now()))
        : { items: [] },
    ),
}));
vi.mock("../equipment/configuration-client", () => ({
  createEquipmentClient: () => ({
    get: async () => ({ accessMode: "ACTIVE", canManage: true, accountWide: true }),
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it("keeps the per-account price and real management action without a demo session", async () => {
  vi.stubEnv("ICE24_DEMO_MODE", "1");
  const html = renderToStaticMarkup(await SubscriptionPage({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("$399.00");
  expect(html).toContain("MXN al mes por cuenta");
  expect(html).toContain("Usuarios, sucursales y máquinas ilimitados");
  expect(html).toContain("Gestionar suscripción");
  expect(html).not.toContain("por sucursal");
  expect(html).not.toContain("Ver comprobantes");
});
it("keeps the original new-branch form without estimates outside a demo session", async () => {
  vi.stubEnv("ICE24_DEMO_MODE", "1");
  render(await BranchesPage({ create: true }));
  expect(await screen.findByRole("button", { name: "Crear sucursal" })).toBeTruthy();
  expect(screen.queryByText("Impacto en la suscripción")).toBeNull();
  expect(document.body.textContent).not.toMatch(/\$|MXN|Proporcional/u);
});
