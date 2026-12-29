import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  offlineOrderPackageSchema,
  offlineSyncOperationSchema,
  type OfflineOrderPackage,
  type WorkOrderExecution,
} from "@ice24/contracts";
import {
  readProtectedRecord,
  retryQueuedOperation,
  saveOfflineBundle,
  synchronizeNext,
} from "@ice24/offline";
import {
  jsonBlob,
  localMetadata,
  offlineDb,
  queueLocalClosure,
  readLocalExecution,
  readLocalOrder,
  saveLocalDraft,
  saveLocalEvidenceFile,
  storeLocalOrder,
} from "./local-orders";
import { synchronizeLocal } from "./synchronize";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { demoWorkOrders } from "../../server/demo/work-orders";

const id = (number: number) => `10000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const owner = { accountId: id(1), userId: id(2) };
function packet(guided = true): OfflineOrderPackage {
  const order = structuredClone(
    demoWorkOrders(new DemoRequest(defaultDemoState(), Date.now()))[3]!,
  );
  if (guided)
    order.definition.executionGuide = {
      version: 1,
      diagnosis: [{ code: "NORMAL", label: "Diagnóstico ficticio sin anomalías" }],
      activitiesPerformed: [{ code: "CLEAN", label: "Limpieza ficticia realizada" }],
      tests: [{ code: "FLOW", label: "Comprobación ficticia de flujo" }],
      recommendation: [{ code: "REVISIT", label: "Revisita ficticia" }],
      allowNoRecommendation: true,
    };
  else delete order.definition.executionGuide;
  return offlineOrderPackageSchema.parse({
    formatVersion: 1,
    ...owner,
    order,
    execution: null,
    lease: {
      id: id(3),
      deviceId: id(4),
      userId: owner.userId,
      downloadedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    },
    policy: "F7-D03-proposal",
  });
}
function captured(guided = true): WorkOrderExecution {
  return {
    checklist: ["ISOLATE", "FILTER"],
    fields: { pressure: 2.5, checked: true },
    diagnosis: "Excepción ficticia descrita por el técnico",
    activitiesPerformed: "Limpieza de prueba",
    tests: "Comprobación ficticia",
    recommendation: "Recomendación particular ficticia",
    parts: [
      {
        code: "ACTUAL",
        name: "Pieza ficticia realmente usada",
        quantity: 1,
        unit: "pieza",
        lot: "LOT-TEST",
      },
    ],
    evidence: [
      { type: "reading", requirementCode: "READING", value: 2.5, unit: "bar" },
      { type: "signature", requirementCode: "SIGN", name: "Técnico ficticio", confirmed: true },
      { type: "photo", requirementCode: "PHOTO", fileId: id(5), fileVersionId: id(5) },
    ],
    result: "observations",
    followup: "Seguimiento ficticio registrado sin perder la lectura",
    ...(guided
      ? {
          guided: {
            version: 1 as const,
            diagnosis: ["__other__"],
            activitiesPerformed: ["CLEAN"],
            tests: ["FLOW"],
            recommendation: ["__other__"],
          },
        }
      : {}),
  };
}
beforeEach(async () => {
  await offlineDb.open();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await offlineDb.delete();
});
async function pendingPhoto(value: OfflineOrderPackage) {
  const photoId = id(5);
  await saveOfflineBundle(
    offlineDb,
    [
      {
        store: "evidence",
        input: localMetadata(value, photoId),
        payload: new Blob(["fictional-photo"]),
      },
      {
        store: "evidence",
        input: localMetadata(value, `${photoId}:original`),
        payload: new Blob(["fictional-original"]),
      },
      {
        store: "operations",
        input: localMetadata(value, photoId),
        payload: jsonBlob({ localId: photoId }),
      },
    ],
    {
      ...owner,
      id: photoId,
      action: "work-order-photo",
      state: "pending",
      createdAt: new Date().toISOString(),
    },
  );
}

it("opens a new format-1 download with every guided answer empty and no planned part consumed", async () => {
  const value = packet();
  await storeLocalOrder(value);
  const execution = await readLocalExecution(value);
  expect(execution.guided).toEqual({
    version: 1,
    diagnosis: [],
    activitiesPerformed: [],
    tests: [],
    recommendation: [],
  });
  expect(execution.checklist).toEqual([]);
  expect(execution.parts).toEqual([]);
  expect(execution.evidence).toEqual([]);
});

it.each([false, true])(
  "reopens legacy/guided=%s drafts intact against their downloaded definition",
  async (guided) => {
    const value = packet(guided);
    const execution = captured(guided);
    await storeLocalOrder(value);
    await saveLocalDraft(value, execution);
    offlineDb.close();
    await offlineDb.open();
    const reopened = await readLocalOrder(owner, value.order.id);
    expect(reopened?.formatVersion).toBe(1);
    expect(reopened?.order.definition).toEqual(value.order.definition);
    expect(await readLocalExecution(reopened!)).toEqual(execution);
    if (guided) {
      value.order.definition.executionGuide!.diagnosis[0]!.label = "Versión posterior ficticia";
      expect(
        (await readLocalOrder(owner, value.order.id))?.order.definition.executionGuide?.diagnosis[0]
          ?.label,
      ).toBe("Diagnóstico ficticio sin anomalías");
    }
  },
);

it("does not infer guided answers for a downloaded historical execution or draft", async () => {
  const value = packet();
  value.execution = captured(false);
  await storeLocalOrder(value);
  expect(await readLocalExecution(value)).toEqual(value.execution);
  await saveLocalDraft(value, { ...value.execution, tests: "Prueba histórica editada" });
  expect((await readLocalExecution(value)).guided).toBeUndefined();
});

it("retires only the replaced signature upload when saving an offline draft", async () => {
  const value = packet();
  await storeLocalOrder(value);
  await pendingPhoto(value);
  vi.stubGlobal("navigator", { storage: { estimate: async () => ({}) } });
  const file = await saveLocalEvidenceFile(
    value,
    new File(["trazo"], "firma.png", { type: "image/png" }),
  );
  const before = captured();
  before.evidence[1] = {
    type: "signature",
    name: "Luz Prado",
    jobTitle: "Encargada",
    requirementCode: "SIGN",
    confirmed: true,
    confirmedAt: "2026-10-20T16:00:00.000Z",
    ...file,
  };
  await saveLocalDraft(value, before);
  expect(await readLocalExecution(value)).toEqual(before);
  const after = {
    ...before,
    evidence: before.evidence.filter((item) => item.type !== "signature"),
  };
  await saveLocalDraft(value, after, before);
  expect(await readLocalExecution(value)).toEqual(after);
  expect((await offlineDb.pendingOperations.get(file.fileId))?.state).toBe("resolved");
  expect((await offlineDb.pendingOperations.get(id(5)))?.state).toBe("pending");
});

it.each([false, true])(
  "synchronizes legacy/guided=%s with stable retry identity and intact evidence",
  async (guided) => {
    const value = packet(guided);
    const execution = captured(guided);
    await storeLocalOrder(value);
    await pendingPhoto(value);
    await saveLocalDraft(value, execution);
    const operationId = await queueLocalClosure(value, execution);
    expect((await offlineDb.pendingOperations.get(operationId))?.dependencies).toEqual([id(5)]);
    await synchronizeNext(
      offlineDb,
      owner,
      async () => ({ status: "accepted", value: { fileId: id(6), fileVersionId: id(7) } }),
      Date.now(),
      ["work-order-photo"],
    );
    const deliveries: { key: string; version: string; data: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path === "/api/synchronization/health")
          return Response.json({ ...owner, contextId: id(8), csrfToken: "fixture-token" });
        expect(path).toBe("/api/synchronization/operations");
        const form = init!.body as FormData;
        deliveries.push({
          key: String(form.get("key")),
          version: String(form.get("version")),
          data: JSON.parse(String(form.get("data"))),
        });
        if (deliveries.length === 1) throw new Error("Respuesta interrumpida");
        return Response.json({
          status: "accepted",
          order: {
            ...value.order,
            state: "with_observations",
            rowVersion: value.order.rowVersion + 1,
          },
        });
      }),
    );
    await synchronizeLocal(owner);
    expect((await offlineDb.pendingOperations.get(operationId))?.state).toBe("failed");
    expect(await readLocalExecution(value)).toEqual(execution);
    await retryQueuedOperation(offlineDb, owner, operationId);
    await synchronizeLocal(owner);
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1]).toEqual(deliveries[0]);
    const sent = offlineSyncOperationSchema.parse(deliveries[1]!.data);
    expect(sent.id).toBe(operationId);
    expect(sent.expectedVersion).toBe(value.order.rowVersion);
    expect(sent.execution).toEqual({
      ...execution,
      evidence: execution.evidence.map((item) =>
        item.type === "photo" ? { ...item, fileId: id(6), fileVersionId: id(7) } : item,
      ),
    });
    expect((await offlineDb.pendingOperations.get(operationId))?.state).toBe("loaded");
    expect(await synchronizeLocal(owner)).toBe(false);
    expect(deliveries).toHaveLength(2);
    expect(
      await (await readProtectedRecord(offlineDb, "evidence", owner, `${id(5)}:original`))?.text(),
    ).toBe("fictional-original");
  },
);

it("retains a version conflict without automatic retries or mutation of guided answers", async () => {
  const value = packet();
  const execution = { ...captured(), evidence: [] };
  await storeLocalOrder(value);
  const operationId = await queueLocalClosure(value, execution);
  const fetch = vi.fn(async (path: string) =>
    path === "/api/synchronization/health"
      ? Response.json({ ...owner, contextId: id(8), csrfToken: "fixture-token" })
      : Response.json({
          status: "conflict",
          message: "La versión del servidor cambió",
          conflictId: id(9),
        }),
  );
  vi.stubGlobal("fetch", fetch);
  await synchronizeLocal(owner);
  expect((await offlineDb.pendingOperations.get(operationId))?.state).toBe("conflict");
  expect(await synchronizeLocal(owner)).toBe(false);
  expect(
    fetch.mock.calls.filter(([path]) => path === "/api/synchronization/operations"),
  ).toHaveLength(1);
  const stored = await readProtectedRecord(offlineDb, "operations", owner, operationId);
  expect(offlineSyncOperationSchema.parse(JSON.parse(await stored!.text())).execution).toEqual(
    execution,
  );
  expect(await readLocalExecution(value)).toEqual(execution);
});
