import { describe, it, expect } from "vitest";
import { demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
import { DEMO_ACCOUNTS } from "./fixtures";
import {
  workOrderPageSchema,
  workOrderDetailSchema,
  workOrderExecutionDetailSchema,
} from "@ice24/contracts";
describe("work orders demo scope and contracts", () => {
  it.each(["owner", "admin", "technician", "readonly", "ice24", "platform"] as const)(
    "validates %s scoped orders and assignment permissions",
    async (persona) => {
      const state = { ...defaultDemoState(), persona };
      const page = workOrderPageSchema.parse(
        await (await demoApiResponse("work-orders", {}, state)).json(),
      );
      expect(page.items.length).toBeGreaterThan(0);
      const detail = workOrderDetailSchema.parse(
        await (await demoApiResponse(`work-orders/${page.items[0]!.id}`, {}, state)).json(),
      );
      expect(detail.actions.find((a) => a.action === "start")?.allowed).toBe(
        persona === "technician",
      );
      const options = await demoApiResponse(
        "work-orders/options/ticket/70000000-0000-4000-8000-000000000384",
        {},
        state,
      );
      expect(options.status).toBe(["owner", "admin"].includes(persona) ? 200 : 403);
    },
  );
  it("includes one open order from a critical ticket whose activity is not critical", async () => {
    const page = workOrderPageSchema.parse(
      await (await demoApiResponse("work-orders", {}, defaultDemoState())).json(),
    );
    const fromTicket = page.items.filter((o) => o.ticketPriority === "critical");
    expect(
      fromTicket.map((o) => [o.state, "criticality" in o.definition && o.definition.criticality]),
    ).toEqual([["upcoming", "medium"]]);
  });
  it.each(["normal", "operation"] as const)(
    "keeps final states and a reviewed completed order in the %s fixture",
    async (maintenance) => {
      const state = { ...defaultDemoState(), maintenance };
      const page = workOrderPageSchema.parse(
        await (await demoApiResponse("work-orders?view=assigned", {}, state)).json(),
      );
      for (const expected of [
        "completed",
        "with_observations",
        "nonconforming",
        "corrected",
        "cancelled",
      ])
        expect(page.items.some((order) => order.state === expected)).toBe(true);
      const completed = page.items.find((order) => order.state === "completed")!;
      const detail = workOrderDetailSchema.parse(
        await (await demoApiResponse(`work-orders/${completed.id}`, {}, state)).json(),
      );
      const execution = workOrderExecutionDetailSchema.parse(
        await (await demoApiResponse(`work-orders/${completed.id}/execution`, {}, state)).json(),
      );
      expect(detail.order.state).toBe("completed");
      expect(execution.canReview).toBe(true);
      expect(execution.reviews).toHaveLength(1);
      expect(execution.reviews[0]).toMatchObject({
        action: "review",
        revisionId: execution.revisions[0]!.id,
      });
      expect(detail.events).toContainEqual(
        expect.objectContaining({
          operation: "WorkOrderReviewed",
          state: "completed",
          reason: execution.reviews[0]!.reason,
        }),
      );
      expect(Date.parse(execution.reviews[0]!.createdAt)).toBeGreaterThan(
        Date.parse(execution.revisions[0]!.createdAt),
      );
      const cancelled = page.items.find((order) => order.state === "cancelled")!;
      const cancelledExecution = workOrderExecutionDetailSchema.parse(
        await (await demoApiResponse(`work-orders/${cancelled.id}/execution`, {}, state)).json(),
      );
      expect(cancelledExecution.reviews).toEqual([]);
      expect(cancelledExecution.canReview).toBe(false);
    },
  );
  it("rejects foreign orders and disabled module and does not pretend downloaded storage", async () => {
    const state = defaultDemoState();
    expect(
      (await demoApiResponse("work-orders/10000000-0000-4000-8000-000000000bb8", {}, state)).status,
    ).toBe(404);
    expect(
      (await demoApiResponse("work-orders", {}, { ...state, maintenance: "disabled" })).status,
    ).toBe(403);
    expect(
      (await (await demoApiResponse("work-orders?view=downloaded", {}, state)).json()).items,
    ).toEqual([]);
  });
  it.each(["normal", "operation"] as const)(
    "keeps nonconforming reviews, correction results and reopening history honest in %s",
    async (maintenance) => {
      const state = { ...defaultDemoState(), maintenance };
      const page = workOrderPageSchema.parse(
        await (await demoApiResponse("work-orders?view=assigned", {}, state)).json(),
      );
      for (const [status, result] of [
        ["completed", "conforming"],
        ["with_observations", "observations"],
        ["nonconforming", "nonconforming"],
        ["corrected", "nonconforming"],
      ]) {
        const order = page.items.find((item) => item.state === status)!;
        const execution = workOrderExecutionDetailSchema.parse(
          await (await demoApiResponse(`work-orders/${order.id}/execution`, {}, state)).json(),
        );
        expect(execution.revisions[0]!.execution.result).toBe(result);
        if (result !== "conforming")
          expect(execution.revisions[0]!.execution.followup).toContain("Seguimiento");
        if (status === "nonconforming") {
          expect(execution.reviews).toHaveLength(1);
          expect(execution.reviews[0]!.reason).toContain("resultado no conforme");
          const detail = workOrderDetailSchema.parse(
            await (await demoApiResponse(`work-orders/${order.id}`, {}, state)).json(),
          );
          expect(detail.events.at(-1)).toMatchObject({
            operation: "WorkOrderReviewed",
            state: "nonconforming",
          });
        }
      }
      const reopened = page.items.find((order) => order.folio === "OT-000004")!;
      const detail = workOrderDetailSchema.parse(
        await (await demoApiResponse(`work-orders/${reopened.id}`, {}, state)).json(),
      );
      expect(detail.order.state).toBe("in_progress");
      expect(detail.events.map((event) => [event.operation, event.state])).toEqual([
        ["WorkOrderCreated", "scheduled"],
        ["WorkOrderClosed", "nonconforming"],
        ["WorkOrderReopened", "in_progress"],
      ]);
      expect(detail.events.at(-1)!.reason).toContain("demostración");
    },
  );
  it("does not move the recorded review to another order when filtering by machine", async () => {
    const machine = DEMO_ACCOUNTS.polar.machines[1]!;
    const state = {
      ...defaultDemoState(),
      focus: { branchId: machine.branchId, machineId: machine.id },
    };
    const page = workOrderPageSchema.parse(
      await (
        await demoApiResponse(`work-orders?view=assigned&machineId=${machine.id}`, {}, state)
      ).json(),
    );
    const completed = page.items.find((order) => order.state === "completed")!;
    expect(completed.folio).toBe("OT-000015");
    const execution = workOrderExecutionDetailSchema.parse(
      await (await demoApiResponse(`work-orders/${completed.id}/execution`, {}, state)).json(),
    );
    expect(execution.reviews).toEqual([]);
    expect(execution.canReview).toBe(true);
  });
});
