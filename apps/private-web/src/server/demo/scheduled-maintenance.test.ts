import { describe, expect, it } from "vitest";
import { maintenancePageSchema, maintenanceSummarySchema } from "@ice24/contracts";
import { demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
import { DEMO_ACCOUNTS, demoUserId } from "./fixtures";

describe("F7 maintenance demo matches authorized contracts", () => {
  it.each(["owner", "admin", "technician", "readonly", "ice24"] as const)(
    "lists only the reach of %s",
    async (persona) => {
      const state = { ...defaultDemoState(), persona };
      const page = maintenancePageSchema.parse(
        await (await demoApiResponse("maintenance/activities", {}, state)).json(),
      );
      expect(page.items.length).toBeGreaterThan(0);
      if (persona === "admin" || persona === "technician")
        expect(page.items.every((row) => row.branchId === state.branch)).toBe(true);
      const denied = maintenancePageSchema.parse(
        await (
          await demoApiResponse(
            `maintenance/activities?machineId=${DEMO_ACCOUNTS.bajio.machines[0]!.id}`,
            {},
            state,
          )
        ).json(),
      );
      expect(denied.items).toEqual([]);
    },
  );
  it("KPI counts upcoming only, while the relative list retains overdue in the active context", async () => {
    const state = {
      ...defaultDemoState(),
      focus: { branchId: DEMO_ACCOUNTS.polar.branches[0]!.id, machineId: null },
    };
    const summary = maintenanceSummarySchema.parse(
      await (await demoApiResponse("maintenance/summary", {}, state)).json(),
    );
    const page = maintenancePageSchema.parse(
      await (await demoApiResponse("maintenance/activities?period=next7days", {}, state)).json(),
    );
    expect(summary.upcoming).toBe(page.items.filter((item) => item.state === "upcoming").length);
    expect(page.items.some((item) => item.state === "overdue")).toBe(true);
    expect(page.items.length).toBeGreaterThan(summary.upcoming);
    const overdue = maintenancePageSchema.parse(
      await (await demoApiResponse("maintenance/activities?state=overdue", {}, state)).json(),
    );
    expect(overdue.items.length).toBeGreaterThan(0);
  });
  it("N1 retains the same eight overdue records when the seven-day filter is added", async () => {
    const state = defaultDemoState();
    const read = async (query: string) =>
      maintenancePageSchema.parse(
        await (
          await demoApiResponse(
            `maintenance/activities?${query}`,
            {},
            state,
            Date.parse("2026-10-20T16:00:00Z"),
          )
        ).json(),
      );
    const all = await read("state=overdue");
    expect(all.items).toHaveLength(8);
    for (const period of ["today", "next7days", "next30days", "month"])
      expect((await read(`state=overdue&period=${period}`)).items).toEqual(all.items);
    const machine = all.items[0]!.machineId;
    expect((await read(`state=overdue&period=next7days&machineId=${machine}`)).items).toHaveLength(
      1,
    );
  });
  it("responsible options and names survive pagination and empty filtered results", async () => {
    const state = defaultDemoState();
    const read = async (query: string) =>
      maintenancePageSchema.parse(
        await (await demoApiResponse(`maintenance/activities?${query}`, {}, state)).json(),
      );
    const first = await read("limit=1");
    expect(first.assignees).toEqual([{ id: demoUserId("technician"), name: "Ana Torres" }]);
    const next = await read(`limit=1&cursor=${first.nextCursor}`);
    expect(next.assignees).toEqual(first.assignees);
    const empty = await read(`state=cancelled&assigneeId=${demoUserId("technician")}`);
    expect(empty.items).toEqual([]);
    expect(empty.assignees).toEqual(first.assignees);
    const assigned = await read(`assigneeId=${demoUserId("technician")}`);
    expect(assigned.items).toHaveLength(8);
    expect(assigned.items.every((item) => item.assigneeName === "Ana Torres")).toBe(true);
    expect((await read("assigneeId=unassigned")).items.every((item) => !item.assigneeId)).toBe(
      true,
    );
  });
  it("rejects invalid custom ranges through the demo API", async () => {
    expect(
      (
        await demoApiResponse(
          "maintenance/activities?period=custom&from=2026-12-01&to=2026-11-01",
          {},
          defaultDemoState(),
        )
      ).status,
    ).toBe(400);
  });
  it("denies disabled module and revoked technician", async () => {
    for (const maintenance of ["disabled", "revoked"] as const) {
      const response = await demoApiResponse(
        "maintenance/summary",
        {},
        { ...defaultDemoState(), persona: "technician", maintenance },
      );
      expect(response.status).toBe(403);
    }
  });
});
