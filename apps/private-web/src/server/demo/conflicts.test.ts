import { expect, it } from "vitest";
import type { OfflineOrderPackage } from "@ice24/contracts";
import { DemoRequest } from "./api";
import { defaultDemoState } from "./state";
import { demoWorkOrders } from "./work-orders";
import { conflictFixture } from "./conflict-fixture";
import { recordDemoConflict } from "./conflicts";
import { demoSyncConflicts } from "./offline-state";

it("marks guided-only changes as conflicts while preserving identical text", () => {
  const request = new DemoRequest(defaultDemoState(), Date.parse("2026-10-20T16:00:00Z"));
  const fixture = conflictFixture(demoWorkOrders(request)[3]!);
  const local = fixture.local;
  local.execution.guided = { version: 1, diagnosis: ["CLEAR"] };
  const packet: OfflineOrderPackage = {
    formatVersion: 1,
    accountId: request.account.id,
    userId: request.subject.userId,
    order: fixture.server.order,
    execution: { ...local.execution, guided: { version: 1, diagnosis: ["BLOCKED"] } },
    policy: "F7-D03-proposal",
    lease: {
      id: local.leaseId,
      deviceId: local.deviceId,
      userId: request.subject.userId,
      downloadedAt: fixture.createdAt,
      expiresAt: "2026-10-23T16:00:00.000Z",
    },
  };
  const result = recordDemoConflict(request, packet, local);
  const key = request.state.csrf + ":" + result.conflictId;
  try {
    const stored = demoSyncConflicts.get(key)!;
    expect(stored.local.execution.diagnosis).toBe(stored.server.execution?.diagnosis);
    expect(stored.fields).toEqual(["diagnosis"]);
  } finally {
    demoSyncConflicts.delete(key);
  }
});
