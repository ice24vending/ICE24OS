import { describe, expect, it, vi } from "vitest";
import {
  machineAttentionSchema,
  machineOverviewSchema,
  maintenancePageSchema,
  ticketPageSchema,
} from "@ice24/contracts";
import { demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
const now = Date.parse("2026-11-22T18:00:00Z");
describe("machine overview demo", () => {
  it("has varied dates, tickets, states and names; role changes preserve values and scope", async () => {
    const state = defaultDemoState();
    const rows = machineOverviewSchema
      .array()
      .parse(await (await demoApiResponse("machines/overview", {}, state, now)).json());
    expect(rows).toHaveLength(8);
    expect(new Set(rows.map((row) => row.openTickets)).size).toBeGreaterThan(1);
    expect(new Set(rows.map((row) => row.lastMaintenanceAt)).size).toBeGreaterThan(4);
    expect(rows.some((row) => row.lastMaintenanceAt === null)).toBe(true);
    expect(
      rows.some((row) => row.nextMaintenanceAt && Date.parse(row.nextMaintenanceAt) < now),
    ).toBe(true);
    for (const persona of ["admin", "technician", "readonly"] as const) {
      const scoped = machineOverviewSchema
        .array()
        .parse(
          await (await demoApiResponse("machines/overview", {}, { ...state, persona }, now)).json(),
        );
      expect(scoped).toEqual(
        rows.filter((row) => persona === "readonly" || row.branch_id === state.branch),
      );
    }
    const other = machineOverviewSchema
      .array()
      .parse(
        await (
          await demoApiResponse("machines/overview", {}, { ...state, account: "bajio" }, now)
        ).json(),
      );
    expect(other.every((row) => !rows.some((own) => own.id === row.id))).toBe(true);
  });
  it.each([undefined, "operation", "empty"] as const)(
    "every machine total equals the list it links to (%s)",
    async (maintenance) => {
      const state = { ...defaultDemoState(), ...(maintenance ? { maintenance } : {}) };
      const read = async (path: string) => (await demoApiResponse(path, {}, state, now)).json();
      const attention = machineAttentionSchema.array().parse(await read("machines/attention"));
      for (const machine of machineOverviewSchema.array().parse(await read("machines/overview"))) {
        const row = machineAttentionSchema.parse(await read(`machines/${machine.id}/attention`));
        const count = async (due: string) =>
          maintenancePageSchema.parse(
            await read(`maintenance/activities?limit=100&machineId=${machine.id}&due=${due}`),
          ).items.length;
        const tickets = async (metric: string) =>
          ticketPageSchema.parse(await read(`tickets?machineId=${machine.id}&metric=${metric}`))
            .total;
        expect(row).toMatchObject({
          overdue: await count("overdue"),
          upcoming: await count("upcoming"),
          openTickets: await tickets("open"),
          urgentTickets: await tickets("highPriority"),
        });
        expect(machine.openTickets).toBe(row.openTickets);
        expect(attention.find((item) => item.id === machine.id)).toEqual(
          row.overdue || row.upcoming || row.urgentTickets ? row : undefined,
        );
      }
    },
  );
  it("supports successful empty and read-only data, failure with reference, slow and offline", async () => {
    const state = defaultDemoState();
    expect(
      await (
        await demoApiResponse("machines/overview", {}, { ...state, scenario: "empty" }, now)
      ).json(),
    ).toEqual([]);
    expect(
      (await demoApiResponse("machines/overview", {}, { ...state, mode: "READ_ONLY" }, now)).ok,
    ).toBe(true);
    const error = await demoApiResponse(
      "machines/overview",
      {},
      { ...state, network: "error" },
      now,
    );
    expect(error.status).toBe(503);
    expect((await error.json()).error.correlationId).toBeTruthy();
    await expect(
      demoApiResponse("machines/overview", {}, { ...state, network: "offline" }, now),
    ).rejects.toThrow();
    vi.useFakeTimers();
    try {
      const response = demoApiResponse("machines/overview", {}, { ...state, network: "slow" }, now);
      await vi.runAllTimersAsync();
      expect((await response).ok).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
