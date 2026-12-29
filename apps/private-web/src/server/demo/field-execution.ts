import { randomUUID } from "node:crypto";
import {
  workOrderExecutionSchema,
  workOrderTransitionSchema,
  workOrderReviewSchema,
  type WorkOrder,
  type WorkOrderExecutionDetail,
} from "@ice24/contracts";
import { assessWorkOrderExecution, validateGuidedExecution } from "@ice24/domain";
import type { DemoRequest } from "./api";
import { demoWorkOrders } from "./work-orders";
import {
  demoOfflineKey,
  demoFieldOrders,
  demoOfflinePackages,
  demoOfflineReceipts,
} from "./offline-state";
import { verifyDemoEvidence } from "./field-evidence";

const error = (status: number) =>
  Response.json({ message: "Revisa la ejecución de demostración." }, { status });
/** Only field exercises created in this session can be closed or corrected. */
export function demoFieldExecution(request: DemoRequest, route: string, init: RequestInit) {
  const [, id, action] = route.split("/");
  const order = demoWorkOrders(request).find((o) => o.id === id);
  if (!order) return error(404);
  const key = demoOfflineKey(request, order.id);
  const previous = demoFieldOrders.get(key);
  if (action !== "execution" && !previous) return;
  const correct = action === "reviews",
    closing = action === "transitions";
  if (
    !request.authorize(
      correct ? "maintenance.orders-review" : "maintenance.orders-execute",
      "WRITE",
    ).allowed ||
    (!correct && order.assigneeId !== request.subject.userId)
  )
    return error(403);
  const headers = new Headers(init.headers),
    retry = headers.get("idempotency-key");
  if (!retry) return error(400);
  const receipt = JSON.stringify([key, request.subject.userId, route, retry]);
  const input = JSON.stringify([init.body, headers.get("if-match")]);
  const prior = demoOfflineReceipts.get(receipt);
  if (prior) return prior.input === input ? Response.json(prior.value) : error(409);
  if (
    headers.get("if-match") !== `W/"${order.rowVersion}"` ||
    demoOfflinePackages.has(key) ||
    (correct
      ? !["completed", "with_observations", "nonconforming"].includes(order.state)
      : order.state !== "in_progress")
  )
    return error(409);
  const body: unknown = JSON.parse(typeof init.body === "string" ? init.body : "null");
  const review = correct ? workOrderReviewSchema.safeParse(body).data : undefined;
  const execution = closing
    ? previous?.revisions[0]?.execution
    : correct
      ? review?.execution
      : workOrderExecutionSchema.safeParse(body).data;
  if (!execution || validateGuidedExecution(order.definition, execution).length) return error(400);
  const invalid = verifyDemoEvidence(request, order, execution, correct || closing);
  if (invalid) return invalid;
  if ((correct || closing) && !assessWorkOrderExecution(order.definition, execution).complete)
    return error(409);
  const result = {
    conforming: "complete",
    observations: "observe",
    nonconforming: "reject",
  } as const;
  if (
    closing &&
    workOrderTransitionSchema.safeParse(body).data?.action !== result[execution.result]
  )
    return error(409);
  const updated: WorkOrder = {
    ...order,
    rowVersion: order.rowVersion + 1,
    state: correct
      ? "corrected"
      : closing
        ? execution.result === "conforming"
          ? "completed"
          : execution.result === "observations"
            ? "with_observations"
            : "nonconforming"
        : "in_progress",
  };
  const revisions: WorkOrderExecutionDetail["revisions"] = [
    {
      id: randomUUID(),
      actorId: request.subject.userId,
      createdAt: new Date(request.now).toISOString(),
      version: (previous?.revisions[0]?.version ?? 0) + 1,
      kind: correct ? "correction" : closing ? "closure" : "draft",
      reason: review?.reason ?? "Ejercicio de demostración",
      execution: structuredClone(execution),
    },
    ...(previous?.revisions ?? []),
  ];
  if (demoFieldOrders.size >= 500) demoFieldOrders.delete(demoFieldOrders.keys().next().value!);
  demoFieldOrders.set(key, { order: updated, revisions: revisions.slice(0, 100) });
  demoOfflineReceipts.set(receipt, { input, value: updated });
  return Response.json(updated);
}
