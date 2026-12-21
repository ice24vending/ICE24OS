import { describe, expect, it } from "vitest";
import { calculateBranchPricing } from "./branch-pricing";
import { demoApiResponse } from "./api";
import { demoQuote } from "./quote";
import { defaultDemoState } from "./state";

const start = "2026-04-01T06:00:00Z";
const end = "2026-05-01T06:00:00Z";
const timeZone = "America/Mexico_City";
const now = Date.parse("2026-04-30T18:00:00Z");
const branch = { createdAt: start, archivedAt: null, machineCounts: { available: 20 } };

describe("UXD-40A · Mantenimiento", () => {
  it("ignores machines and prices each active branch", () => {
    expect(calculateBranchPricing([branch], timeZone, now, { start, end })?.monthlyMinor).toBe(
      39900,
    );
    expect(
      calculateBranchPricing([branch, branch], timeZone, now, { start, end })?.monthlyMinor,
    ).toBe(79800);
  });
  it.each([
    ["2026-02-01", "2026-03-01", "2026-02-01", 28, 39900],
    ["2026-02-01", "2026-03-01", "2026-02-15", 14, 19950],
    ["2026-04-01", "2026-05-01", "2026-04-16", 15, 19950],
    ["2026-04-01", "2026-05-01", "2026-04-21", 10, 13300],
    ["2026-04-01", "2026-05-01", "2026-04-30", 1, 1330],
    ["2026-03-01", "2026-04-01", "2026-03-16", 16, 20594],
    ["2026-03-01", "2026-04-01", "2026-03-31", 1, 1287],
  ] as const)("counts %s to %s with activation %s", (first, next, day, remaining, amount) => {
    const date = (value: string) => value + "T12:00:00Z";
    const createdAt = date(day);
    const quote = calculateBranchPricing(
      [{ ...branch, createdAt }],
      timeZone,
      Date.parse(createdAt),
      { start: date(first), end: date(next) },
    );
    expect(quote).toMatchObject({
      monthlyMinor: 39900,
      cycle: { remaining, currentMinor: amount, todayMinor: amount },
    });
  });
  it("uses the account day at midnight and across daylight saving", () => {
    const createdAt = "2026-04-21T05:59:59Z";
    const quote = (zone: string) =>
      calculateBranchPricing([{ ...branch, createdAt }], zone, now, { start, end });
    expect(quote(timeZone)?.cycle?.currentMinor).toBe(14630);
    expect(quote("UTC")?.cycle?.currentMinor).toBe(13300);
    expect(
      calculateBranchPricing([], "America/New_York", Date.parse("2026-03-31T18:00:00Z"), {
        start: "2026-03-01T05:00:00Z",
        end: "2026-04-01T04:00:00Z",
      })?.cycle,
    ).toMatchObject({ days: 31, todayMinor: 1287 });
  });
  it("keeps an archived branch through this cycle without refund, then excludes it", () => {
    const old = { createdAt: "2026-03-01T12:00:00Z", archivedAt: "2026-04-01T05:59:59Z" };
    const recent = { ...old, archivedAt: "2026-04-21T06:00:00Z" };
    const added = { ...branch, createdAt: "2026-04-21T06:00:00Z" };
    const rows = [old, recent, added];
    expect(calculateBranchPricing(rows, timeZone, now, { start, end })).toMatchObject({
      active: 1,
      monthlyMinor: 39900,
      cycle: { billable: 2, currentMinor: 53200 },
    });
    expect(
      calculateBranchPricing(rows, timeZone, Date.parse(end), {
        start: end,
        end: "2026-06-01T06:00:00Z",
      })?.cycle,
    ).toMatchObject({ billable: 1, currentMinor: 39900 });
  });
  it("separates trial estimates, unavailable data and unauthorized reads", () => {
    const state = defaultDemoState();
    expect(demoQuote({ ...state, account: "bajio" })).toMatchObject({
      monthlyMinor: 119700,
      cycle: null,
    });
    expect(demoQuote({ ...state, persona: "admin" })).toBeNull();
    expect(demoQuote({ ...state, scenario: "empty" })).toBeNull();
    expect(demoQuote({ ...state, network: "error" })).toBeNull();
    expect(demoQuote({ ...state, network: "offline" })).toBeNull();
  });
  it("uses only this account and browser's additions, once, for preview and history", async () => {
    const state = defaultDemoState();
    const quote = () => demoQuote(state, undefined, now);
    expect(quote()).toMatchObject({
      active: 3,
      monthlyMinor: 119700,
      newMonthlyMinor: 159600,
      cycle: { billable: 4, currentMinor: 159600, todayMinor: 23940 },
    });
    const rows = await (await demoApiResponse("branches/overview", {}, state, now)).json();
    const post = {
      method: "POST",
      headers: { "idempotency-key": "new" },
      body: JSON.stringify({ ...rows[0].data, code: "OTRA" }),
    };
    for (let i = 0; i < 2; i++) await demoApiResponse("branches", post, state, now);
    expect(quote()).toMatchObject({
      active: 4,
      monthlyMinor: 159600,
      cycle: { billable: 5, currentMinor: 183540 },
    });
    expect(demoQuote({ ...state, account: "bajio" }, undefined, now)?.active).toBe(3);
    expect(demoQuote(defaultDemoState(), undefined, now)?.active).toBe(3);
    const { items } = await (await demoApiResponse("subscription/payments", {}, state, now)).json();
    expect(items.slice(0, 3).map((p: { amountMinor: number }) => p.amountMinor)).toEqual([
      23940, 159600, 159600,
    ]);
    const renewal = now + 18 * 86_400_000;
    expect(demoQuote(state, undefined, renewal)).toMatchObject({
      active: 4,
      cycle: { billable: 4, currentMinor: 159600, prorated: false },
    });
    const history = await (
      await demoApiResponse("subscription/payments", {}, state, renewal)
    ).json();
    expect(history.items.slice(0, 3).map((p: { amountMinor: number }) => p.amountMinor)).toEqual([
      159600, 23940, 159600,
    ]);
  });
});
