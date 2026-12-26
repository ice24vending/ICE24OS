import { expect, it } from "vitest";
import { workOrderExecutionSchema, usedPartsQuerySchema } from "./evidence.js";
import { offlineOrderPackageSchema, offlineSyncOperationSchema } from "./offline.js";

const id = "10000000-0000-4000-8000-000000000001";
const part = { code: "F1", name: "Filtro", lot: "DEMO", quantity: 1, unit: "pieza" };
const execution = {
  checklist: [],
  fields: {},
  diagnosis: "",
  activitiesPerformed: "",
  parts: [part],
  tests: "",
  recommendation: "",
  evidence: [],
  result: "conforming",
  followup: "",
};
it("limits literal part searches to the name length", () => {
  expect(usedPartsQuerySchema.parse({ q: "  %_  " })).toEqual({ q: "%_", page: 1 });
  expect(usedPartsQuerySchema.safeParse({ q: "a".repeat(160) }).success).toBe(true);
  expect(usedPartsQuerySchema.safeParse({ q: "a".repeat(161) }).success).toBe(false);
});
it("keeps unlinked, linked and explicitly installed parts distinct", () => {
  const linked = { ...part, componentCatalogId: id };
  for (const item of [
    part,
    linked,
    { ...linked, installed: true },
    { ...part, installed: false },
  ]) {
    const payload = { ...execution, parts: [item] };
    expect(workOrderExecutionSchema.parse(payload)).toEqual(payload);
  }
  for (const item of [
    { ...part, installed: true },
    { ...part, componentCatalogId: "bad" },
    { ...linked, installed: "true" },
    { ...linked, price: 2 },
  ]) {
    expect(workOrderExecutionSchema.safeParse({ ...execution, parts: [item] }).success).toBe(false);
  }
});
it("accepts old operations and treats malformed clocks as missing", () => {
  const op = {
    id,
    leaseId: id,
    deviceId: id,
    orderId: id,
    expectedVersion: 1,
    action: "close",
    execution,
  };
  expect(offlineSyncOperationSchema.parse(op)).toEqual(op);
  for (const executedAt of ["error", null, 1, "2026-02-30T10:00:00Z"])
    expect(offlineSyncOperationSchema.parse({ ...op, executedAt }).executedAt).toBeUndefined();
  expect(offlineOrderPackageSchema.shape.execution.parse(execution)).toEqual(execution);
  expect(offlineOrderPackageSchema.shape.partCatalog.parse(undefined)).toBeUndefined();
});
