"use client";
import {
  hasEvidenceFile,
  offlineOrderPackageSchema,
  workOrderExecutionSchema,
  type OfflineOrderPackage,
  type WorkOrderExecution,
} from "@ice24/contracts";
import {
  Ice24OfflineDatabase,
  OfflineStorageError,
  allowOfflineOwner,
  allowOfflineOrder,
  commitProtectedRecords,
  discardQueuedOperation,
  prepareProtectedRecord,
  readProtectedRecord,
  saveOfflineBundle,
  type OfflineOwner,
  type RecordInput,
} from "@ice24/offline";
export const offlineDb = new Ice24OfflineDatabase();
export async function localRouteCapacity(owner: OfflineOwner) {
  const stores = [offlineDb.orders, offlineDb.drafts, offlineDb.evidence, offlineDb.operations];
  const usage = await offlineDb.transaction("r", stores, async () => {
    let deviceBytes = 0;
    const orderBytes: Record<string, number> = {};
    for (const table of stores)
      for (const row of await table.toArray()) {
        deviceBytes += row.bytes;
        if (row.accountId === owner.accountId && row.userId === owner.userId)
          orderBytes[row.orderId] = (orderBytes[row.orderId] ?? 0) + row.bytes;
      }
    return { deviceBytes, orderBytes };
  });
  const browser = await navigator.storage.estimate();
  return {
    ...usage,
    browserFreeBytes:
      browser.quota === undefined ? undefined : Math.max(0, browser.quota - (browser.usage ?? 0)),
  };
}
export const localMetadata = (packet: OfflineOrderPackage, id = packet.order.id): RecordInput => ({
  accountId: packet.accountId,
  userId: packet.userId,
  id,
  orderId: packet.order.id,
  packageVersion: packet.order.rowVersion,
  downloadedAt: packet.localTime?.downloadedAt ?? Date.parse(packet.lease.downloadedAt),
  expiresAt: packet.localTime?.expiresAt ?? Date.parse(packet.lease.expiresAt),
});
export const jsonBlob = (value: unknown) =>
  new Blob([JSON.stringify(value)], { type: "application/json" });
export async function readLocalOrder(owner: OfflineOwner, id: string) {
  const blob = await readProtectedRecord(offlineDb, "orders", owner, id);
  return blob ? offlineOrderPackageSchema.parse(JSON.parse(await blob.text())) : undefined;
}
export async function readLocalExecution(packet: OfflineOrderPackage): Promise<WorkOrderExecution> {
  const draft = await readProtectedRecord(offlineDb, "drafts", packet, packet.order.id);
  if (draft) return workOrderExecutionSchema.parse(JSON.parse(await draft.text()));
  if (packet.execution) return structuredClone(packet.execution);
  return {
    checklist: [],
    fields: {},
    diagnosis: "",
    activitiesPerformed: "",
    parts: [],
    tests: "",
    recommendation: "",
    evidence: [],
    result: "conforming",
    followup: "",
    ...("executionGuide" in packet.order.definition && packet.order.definition.executionGuide
      ? {
          guided: {
            version: 1 as const,
            diagnosis: [],
            activitiesPerformed: [],
            tests: [],
            recommendation: [],
          },
        }
      : {}),
  };
}
export async function storeLocalOrder(packet: OfflineOrderPackage) {
  allowOfflineOwner(packet);
  allowOfflineOrder(packet, packet.order.id);
  const now = Date.now();
  packet.localTime = {
    downloadedAt: now,
    expiresAt: now + Date.parse(packet.lease.expiresAt) - Date.parse(packet.lease.downloadedAt),
  };
  await saveOfflineBundle(offlineDb, [
    { store: "orders", input: localMetadata(packet), payload: jsonBlob(packet) },
  ]);
}
export async function saveLocalDraft(
  packet: OfflineOrderPackage,
  execution: WorkOrderExecution,
  previous?: WorkOrderExecution,
) {
  const draft = await prepareProtectedRecord(
    offlineDb,
    "drafts",
    localMetadata(packet),
    jsonBlob(execution),
  );
  // A replaced signature must not be uploaded later just because it was once
  // confirmed offline. Keep the old draft and queue together if a write fails.
  await offlineDb.transaction("rw", offlineDb.tables, async () => {
    await commitProtectedRecords(offlineDb, [draft]);
    for (const item of previous?.evidence ?? []) {
      if (item.type !== "signature" || !item.fileId || item.fileId !== item.fileVersionId) continue;
      const id = item.fileId;
      if (execution.evidence.some((entry) => hasEvidenceFile(entry) && entry.fileId === id))
        continue;
      const op = await offlineDb.pendingOperations.get(id);
      if (
        op?.action === "work-order-photo" &&
        op.href === `/offline-work.html?order=${packet.order.id}` &&
        (op.state === "pending" || op.state === "failed")
      ) {
        await discardQueuedOperation(offlineDb, packet, id);
      }
    }
  });
}
/** Both photos and signature PNGs use the existing encrypted image queue. */
export async function saveLocalEvidenceFile(
  packet: OfflineOrderPackage,
  prepared: File,
  original?: File,
) {
  const storage = await navigator.storage.estimate();
  // Reserve space for a photo original when there is a compressed derivative; IndexedDB still enforces
  // the actual quota atomically if another tab consumes space after this estimate.
  if (
    storage.quota !== undefined &&
    storage.quota - (storage.usage ?? 0) < (original?.size ?? 0) + prepared.size + 4096
  )
    throw new OfflineStorageError("storage_full");
  const id = crypto.randomUUID();
  const sha256 = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", await prepared.arrayBuffer())),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  await saveOfflineBundle(
    offlineDb,
    [
      { store: "evidence", input: localMetadata(packet, id), payload: prepared },
      ...(original
        ? [
            {
              store: "evidence" as const,
              input: localMetadata(packet, id + ":original"),
              payload: original,
            },
          ]
        : []),
      {
        store: "operations",
        input: localMetadata(packet, id),
        payload: jsonBlob({
          localId: id,
          machineId: packet.order.machineId,
          fileName: prepared.name,
          mediaType: prepared.type,
          sha256,
        }),
      },
    ],
    {
      id,
      accountId: packet.accountId,
      userId: packet.userId,
      action: "work-order-photo",
      createdAt: new Date().toISOString(),
      state: "pending",
      href: `/offline-work.html?order=${packet.order.id}`,
    },
  );

  return { fileId: id, fileVersionId: id, sha256 };
}
export async function queueLocalClosure(
  packet: OfflineOrderPackage,
  execution: WorkOrderExecution,
) {
  const id = crypto.randomUUID();
  const files = execution.evidence.flatMap((e) =>
    hasEvidenceFile(e) && e.fileVersionId === e.fileId ? [e.fileId] : [],
  );
  const operation = {
    id,
    orderId: packet.order.id,
    leaseId: packet.lease.id,
    deviceId: packet.lease.deviceId,
    expectedVersion: packet.order.rowVersion,
    action: "close",
    executedAt: new Date().toISOString(),
    execution,
  };
  await saveOfflineBundle(
    offlineDb,
    [
      { store: "drafts", input: localMetadata(packet), payload: jsonBlob(execution) },
      { store: "operations", input: localMetadata(packet, id), payload: jsonBlob(operation) },
    ],
    {
      id,
      accountId: packet.accountId,
      userId: packet.userId,
      action: "work-order-close",
      state: "pending",
      createdAt: new Date().toISOString(),
      expectedVersion: packet.order.rowVersion,
      dependencies: files,
      href: `/offline-work.html?order=${packet.order.id}`,
    },
  );
  return id;
}
