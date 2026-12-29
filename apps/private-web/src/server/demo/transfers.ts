import { transitionInputSchema } from "@ice24/contracts";
import type { DemoRequest } from "./api";
import { equipmentTransfers } from "./equipment";

interface Cancellation {
  id: string;
  key: string;
  reason: string;
  at: string;
  actor: DemoRequest["state"]["persona"];
}
const runtime = globalThis as typeof globalThis & {
  ice24DemoTransfers?: Map<string, Cancellation>;
};
const cancellations = (runtime.ice24DemoTransfers ??= new Map<string, Cancellation>());
const session = (request: DemoRequest) => request.state.csrf + ":" + request.account.id;

export function transferRows(request: DemoRequest) {
  const cancelled = cancellations.get(session(request));
  return equipmentTransfers(request).map((row) =>
    row.id === cancelled?.id
      ? { ...row, status: "cancelled" as const, row_version: row.row_version + 1 }
      : row,
  );
}

export function transferEvents(request: DemoRequest) {
  const cancelled = cancellations.get(session(request));
  return equipmentTransfers(request).flatMap((row, index) => {
    const start = Date.parse(row.created_at);
    const changes = [
      {
        operation: "TRANSFER_REQUESTED",
        actor: "owner" as DemoRequest["state"]["persona"],
        reason: row.data.reason as string,
        occurredAt: row.created_at,
      },
    ];
    if (row.status === "approved" || row.status === "executed")
      changes.push({
        operation: "TRANSFER_APPROVED",
        actor: "platform",
        reason: "Documentación verificada",
        occurredAt: new Date(start + 86400000).toISOString(),
      });
    if (row.executed_at)
      changes.push({
        operation: "TRANSFER_EXECUTED",
        actor: "platform",
        reason: "Cambio de titularidad completado",
        occurredAt: row.executed_at,
      });
    if (row.status === "rejected" || row.status === "cancelled")
      changes.push({
        operation: row.status === "rejected" ? "TRANSFER_REJECTED" : "TRANSFER_CANCELLED",
        actor: row.status === "rejected" ? "platform" : "owner",
        reason: row.data.reason,
        occurredAt: new Date(start + 86400000).toISOString(),
      });
    if (row.id === cancelled?.id)
      changes.push({
        operation: "TRANSFER_CANCELLED",
        actor: cancelled.actor,
        reason: cancelled.reason,
        occurredAt: cancelled.at,
      });
    return changes.map((change, i) => ({ ...change, entityId: row.id, n: 30 + index * 3 + i }));
  });
}

export function cancelDemoTransfer(request: DemoRequest, id: string, init: RequestInit) {
  const row = equipmentTransfers(request).find((item) => item.id === id);
  if (!row) return "missing";
  const headers = new Headers(init.headers);
  const key = headers.get("idempotency-key");
  let body: unknown;
  try {
    body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  } catch {
    return "invalid";
  }
  const input = transitionInputSchema.safeParse(body);
  if (!input.success || !key) return "invalid";
  const scope = session(request);
  const previous = cancellations.get(scope);
  if (previous?.key === key && previous.id === id && previous.reason === input.data.reason)
    return transferRows(request).find((item) => item.id === id);
  if (headers.get("if-match") !== String(row.row_version) || previous?.id === id) return "version";
  if (row.status !== "pending") return "conflict";
  if (cancellations.size >= 200) cancellations.delete(cancellations.keys().next().value!);
  cancellations.set(scope, {
    id,
    key,
    reason: input.data.reason,
    at: new Date(request.now).toISOString(),
    actor: request.state.persona,
  });
  return transferRows(request).find((item) => item.id === id);
}
