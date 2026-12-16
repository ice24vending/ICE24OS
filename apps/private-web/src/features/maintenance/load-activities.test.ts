import { expect, it } from "vitest";
import { demoApiResponse } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { loadActivities } from "./load-activities";

const read = async (query: URLSearchParams) => {
  const params = new URLSearchParams(query);
  params.set("limit", "1");
  return demoApiResponse(
    `maintenance/activities?${params}`,
    {},
    defaultDemoState(),
    Date.parse("2026-10-20T16:00:00Z"),
  );
};
it("reads an entire calendar even from a paginated list and preserves its filters", async () => {
  const query = new URLSearchParams("due=overdue");
  const first = await loadActivities(query, false, read);
  expect(first.page?.items).toHaveLength(1);
  query.set("cursor", first.page!.nextCursor!);
  const all = await loadActivities(query, true, read);
  expect(all.page?.items).toHaveLength(first.page!.totals!.overdue);
  expect(all.page?.items[0]).toEqual(first.page?.items[0]);
  expect(all.page?.nextCursor).toBeNull();
});
it("discards a partial calendar on failed, invalid or repeated pages", async () => {
  for (const next of [
    new Response(null, { status: 403 }),
    Response.json({}),
    await read(new URLSearchParams()),
  ]) {
    const result = await loadActivities(new URLSearchParams(), true, async (query) =>
      query.has("cursor") ? next : read(query),
    );
    expect(result.page).toBeUndefined();
    expect(result.response?.status).toBe(next.status);
  }
});
