import { describe, expect, it } from "vitest";
import {
  maintenanceOpenApi,
  maintenancePageSchema,
  maintenanceSummarySchema,
  workOrderDetailSchema,
} from "@ice24/contracts";
import { demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
import { DEMO_ACCOUNTS, demoUserId } from "./fixtures";

describe("F7 maintenance demo matches authorized contracts", () => {
  it.each(["owner", "admin", "technician"] as const)(
    "matches each total across authorized pages for %s",
    async (persona) => {
      const state = { ...defaultDemoState(), persona };
      const read = async (query: string) =>
        maintenancePageSchema.parse(
          await (
            await demoApiResponse(
              `maintenance/activities?limit=1&${query}`,
              {},
              state,
              Date.parse("2026-10-20T16:00:00Z"),
            )
          ).json(),
        );
      const { totals } = await read("");
      for (const [metric, filter] of Object.entries({
        overdue: "due=overdue",
        upcoming: "due=upcoming",
        inProgress: "state=in_progress",
        unassigned: "due=unassigned",
      })) {
        const rows = [];
        let next: string | null = null;
        do {
          const page = await read(filter + (next ? `&cursor=${next}` : ""));
          rows.push(...page.items);
          next = page.nextCursor;
        } while (next && rows.length <= 23);
        expect(rows).toHaveLength(totals![metric as keyof typeof totals]!);
        if (persona !== "owner") expect(rows.every((a) => a.branchId === state.branch)).toBe(true);
        if (metric === "overdue") expect(rows.some((a) => a.state === "critical")).toBe(true);
      }
    },
  );
  it("documents an optional order and links its readable demo detail", async () => {
    const schema = maintenanceOpenApi.page;
    expect(schema).toMatchObject({
      properties: {
        items: {
          items: {
            properties: { workOrder: { required: ["id", "folio"] } },
            required: expect.not.arrayContaining(["workOrder"]),
          },
        },
      },
    });
    const state = { ...defaultDemoState(), maintenance: "operation" as const };
    const read = async (path: string) => (await demoApiResponse(path, {}, state)).json();
    const page = maintenancePageSchema.parse(await read("maintenance/activities"));
    const linked = page.items.find((item) => item.workOrder)!;
    const { order } = workOrderDetailSchema.parse(
      await read(`work-orders/${linked.workOrder!.id}`),
    );
    expect(linked.workOrder).toEqual({ id: order.id, folio: order.folio });
    expect(linked.assigneeName).toBe(order.assigneeName);
    expect(page.items.some((item) => !("workOrder" in item))).toBe(true);
  });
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
  it("N1 retains the same overdue records when the seven-day filter is added", async () => {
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
    expect(all.items).toHaveLength(3);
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
    expect(assigned.items).toHaveLength(2);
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
