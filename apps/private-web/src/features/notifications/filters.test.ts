import { describe, expect, it } from "vitest";
import { FILTERS, detailHref, filterHref, filterOf, parseCursor, parseFilter } from "./filters";

describe("notification return routes", () => {
  it("preserves every filter and the opaque source-page cursor through detail and return", () => {
    const cursor = "eyJpZCI6IjEyMyJ9+/=";
    for (const filter of FILTERS) {
      const detail = new URL(detailHref("record", filter.id, cursor), "https://ice24.invalid");
      expect(detail.pathname).toBe("/notifications/record");
      expect(parseCursor(detail.searchParams.get("cursor"))).toBe(cursor);
      const parsedFilter = parseFilter(detail.searchParams.get("filtro"));
      expect(parsedFilter).toBe(filter.id);
      const back = new URL(filterHref(parsedFilter, cursor), detail.origin);
      expect(back.pathname).toBe("/notifications");
      expect(back.searchParams.get("cursor")).toBe(cursor);
      expect(parseFilter(back.searchParams.get("filtro"))).toBe(filter.id);
    }
  });

  it("preserves existing first-page URLs and the distinct pinned query", () => {
    expect(filterHref("todas")).toBe("/notifications");
    expect(detailHref("record")).toBe("/notifications/record");
    expect(detailHref("record", "resueltas")).toBe("/notifications/record?filtro=resueltas");
    expect(filterOf("criticas-sin-enterado").query).toBe("pinned=true");
  });

  it.each([undefined, null, "", ["cursor", "other"], 23, "x".repeat(513)])(
    "does not forward a missing or malformed cursor: %j",
    (value) => expect(parseCursor(value)).toBeNull(),
  );

  it("encodes opaque text as one query value, so it cannot inject another filter or route", () => {
    const cursor = "abc&filtro=criticas#//example.com";
    const route = new URL(filterHref("resueltas", cursor), "https://ice24.invalid");
    expect(route.searchParams.getAll("filtro")).toEqual(["resueltas"]);
    expect(route.searchParams.get("cursor")).toBe(cursor);
    expect(route.hash).toBe("");
    expect(route.origin).toBe("https://ice24.invalid");
  });
});
