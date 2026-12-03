import { afterEach, expect, it, vi } from "vitest";

const call = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../../server/session/session", () => ({
  readBrowserSession: async () => ({
    accessToken: "local-test",
    contextId: "context",
    csrfToken: "csrf",
  }),
}));
vi.mock("../../server/session/supabase-auth", () => ({ callPrivateApi: call }));
vi.mock("../../server/account/shell", () => ({ guardDestination: async () => null }));
import NotificationCenterPage from "../../app/(account)/notifications/page";
import NotificationDetailPage from "../../app/(account)/notifications/[notificationId]/page";

const summary = {
  badge: 0,
  unread: 0,
  pinned: 0,
  acknowledged: 0,
  inProgress: 0,
  resolved: 0,
  timeZone: "America/Mexico_City",
};
const page = { items: [], page: { nextCursor: null, hasMore: false } };
afterEach(() => call.mockReset());

it("loads the filtered cursor page on a return instead of silently resetting to page one", async () => {
  call.mockImplementation(async (path: string) =>
    Response.json(path === "notifications/summary" ? summary : page),
  );
  const cursor = "opaque+/=";
  const { props } = await NotificationCenterPage({
    searchParams: Promise.resolve({ filtro: "resueltas", cursor }),
  });
  expect(props.initialCursor).toBe(cursor);
  expect(props.initialFilter).toBe("resueltas");
  const queries = call.mock.calls.map(([path]) => new URL(String(path), "https://ice24.invalid/"));
  const list = queries.find((url) => url.searchParams.get("status") === "resolved")!;
  expect(list.searchParams.get("cursor")).toBe(cursor);
  expect(list.searchParams.get("limit")).toBe("20");
  expect(call.mock.calls.every(([, , init]) => !(init as RequestInit).method)).toBe(true);
});

it("does not pass repeated cursors to the API", async () => {
  call.mockImplementation(async (path: string) =>
    Response.json(path === "notifications/summary" ? summary : page),
  );
  const { props } = await NotificationCenterPage({
    searchParams: Promise.resolve({ cursor: ["first", "second"] }),
  });
  expect(props.initialCursor).toBeNull();
  expect(call.mock.calls.some(([path]) => String(path).includes("cursor="))).toBe(false);
});

it("keeps the cursor in the detail's return route without making any mutation", async () => {
  call.mockImplementation(async (path: string) =>
    path === "notifications/summary" ? Response.json(summary) : new Response(null, { status: 404 }),
  );
  const { props } = await NotificationDetailPage({
    params: Promise.resolve({ notificationId: "30000000-0000-4000-8000-000000000002" }),
    searchParams: Promise.resolve({ filtro: "resueltas", cursor: "source-page" }),
  });
  expect(props.backHref).toBe("/notifications?filtro=resueltas&cursor=source-page");
  expect(call.mock.calls.every(([, , init]) => !(init as RequestInit).method)).toBe(true);
});
