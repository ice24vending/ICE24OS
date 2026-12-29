import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  destinations: [] as { key: string }[],
  capabilities: { permissions: ["maintenance.read", "maintenance.orders-read"] } as object | null,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../../server/session/session", () => ({
  readBrowserSession: async () => ({ contextId: "context", csrfToken: "csrf" }),
}));
vi.mock("../../server/session/supabase-auth", () => ({ callPrivateApi: mocks.call }));
vi.mock("../../server/account/shell", () => ({
  guardDestination: async () => null,
  loadAccountShell: async () => ({
    capabilities: mocks.capabilities,
    destinations: mocks.destinations,
  }),
}));
vi.mock("../../server/demo/session", () => ({ demoStateOf: () => null }));
import SummaryPage from "../../app/(account)/summary/page";
it("starts tasks alongside machines, alerts and the maintenance summary before any response resolves", async () => {
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  mocks.call.mockImplementation(async () => {
    await barrier;
    return new Response(null, { status: 503 });
  });
  const page = SummaryPage();
  await vi.waitFor(() => expect(mocks.call).toHaveBeenCalledTimes(5));
  const paths = mocks.call.mock.calls.map(([path]) => String(path));
  expect(paths).toContain("machines/overview");
  expect(paths.some((path) => path.startsWith("maintenance/activities?"))).toBe(true);
  expect(paths.filter((path) => path.startsWith("work-orders?"))).toHaveLength(1);
  release();
  expect((await page).props.data.tasks).toBeNull();
});

it("reports unknown capabilities as a failed task query, never as missing permission (SR-05 C5)", async () => {
  mocks.capabilities = null;
  mocks.call.mockResolvedValue(new Response(null, { status: 503 }));
  const { props } = await SummaryPage();
  mocks.capabilities = { permissions: ["maintenance.read", "maintenance.orders-read"] };
  expect(props.data.activities.denied).toBe(false);
  expect(props.data.tasks).toBeNull();
});

it("passes the notification account zone without querying account configuration", async () => {
  mocks.call.mockReset();
  mocks.capabilities = { permissions: ["notifications.read"] };
  mocks.call.mockImplementation(async (path: string) =>
    path === "notifications/summary"
      ? Response.json({
          badge: 0,
          unread: 0,
          pinned: 0,
          acknowledged: 0,
          inProgress: 0,
          resolved: 0,
          timeZone: "Europe/Madrid",
        })
      : new Response(null, { status: 503 }),
  );
  const { props } = await SummaryPage();
  mocks.capabilities = { permissions: ["maintenance.read", "maintenance.orders-read"] };
  expect(props.notificationTimeZone).toBe("Europe/Madrid");
  expect(mocks.call.mock.calls.some(([path]) => String(path).startsWith("accounts/"))).toBe(false);
  expect(mocks.call.mock.calls.some(([path]) => path === "notifications/summary")).toBe(true);
});

afterEach(() => {
  mocks.destinations = [];
  mocks.capabilities = { permissions: ["maintenance.read", "maintenance.orders-read"] };
});
it.each([
  [[], false, false, false, false, false],
  [["maintenance.tickets-create"], false, false, false, false, false],
  [
    ["maintenance.tickets-read", "maintenance.tickets-create", "maintenance.read"],
    false,
    true,
    true,
    false,
    false,
  ],
  [
    ["maintenance.orders-read", "maintenance.orders-review", "files.upload"],
    false,
    false,
    false,
    true,
    false,
  ],
  [
    ["maintenance.orders-read", "maintenance.orders-review", "files.upload"],
    true,
    false,
    false,
    true,
    true,
  ],
] as const)(
  "permits only existing shortcuts for %j with sanitary destination %s",
  async (permissions, sanitary, report, calendar, orders, reading) => {
    mocks.capabilities = { permissions };
    mocks.destinations = sanitary ? [{ key: "bitacora" }] : [];
    mocks.call.mockImplementation(async () => new Response(null, { status: 503 }));
    const { props } = await SummaryPage();
    expect(props).toMatchObject({
      canReport: report,
      canCalendar: calendar,
      canOrders: orders,
      canRegister: reading,
    });
  },
);
