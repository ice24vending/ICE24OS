import { afterEach, expect, it, vi } from "vitest";
import type { BrowserSession } from "../session/session";

const call = vi.hoisted(() => vi.fn());
vi.mock("../session/supabase-auth", () => ({ callPrivateApi: call }));
import { loadNotificationTimeZone } from "./time-zone";

const session = { accessToken: "local-test", contextId: "context" } as BrowserSession;
const summary = { badge: 0, unread: 0, pinned: 0, acknowledged: 0, inProgress: 0, resolved: 0 };
afterEach(() => call.mockReset());

it("reads only the notification metadata in the caller's context", async () => {
  call.mockResolvedValue(Response.json({ ...summary, timeZone: "Europe/Madrid" }));
  expect(await loadNotificationTimeZone(session)).toBe("Europe/Madrid");
  expect(call).toHaveBeenCalledWith("notifications/summary", session, expect.any(Object));
  expect(call).toHaveBeenCalledTimes(1);
});

it.each([{}, { timeZone: null }, { timeZone: "Unrecognized/Zone" }])(
  "reports unavailable metadata without inventing a zone: %j",
  async (data) => {
    call.mockResolvedValue(Response.json({ ...summary, ...data }));
    expect(await loadNotificationTimeZone(session)).toBeNull();
  },
);

it("handles denied and unreachable metadata without hiding the notification itself", async () => {
  call.mockResolvedValue(new Response(null, { status: 403 }));
  expect(await loadNotificationTimeZone(session)).toBeNull();
  call.mockRejectedValue(new Error("unreachable"));
  expect(await loadNotificationTimeZone(session)).toBeNull();
});
