import { describe, expect, it } from "vitest";
import {
  accountDetailsSchema,
  branchInputSchema,
  branchOverviewPageSchema,
  branchUpdateSchema,
  activityInputSchema,
  approvalInputSchema,
  machineMetadataSchema,
  machineOverviewSchema,
} from "./equipment.js";
describe("branch locations", () => {
  const input = {
    name: "Centro",
    address: "Dirección de prueba",
    timezone: "America/Mexico_City",
    schedule: "",
    publicPhone: "",
    ownerPhonePublic: false,
    referenceTemperature: null,
  };
  const pending = { latitude: null, longitude: null };
  it("preserves five digits, allows clearing and rejects other postal codes", () => {
    for (const postalCode of ["01234", ""]) {
      expect(branchInputSchema.parse({ ...input, postalCode }).postalCode).toBe(postalCode);
      expect(branchUpdateSchema.parse({ postalCode })).toEqual({ postalCode });
    }
    for (const postalCode of ["1234", "123456", "12a45", " 01234", 12345, null]) {
      expect(branchInputSchema.safeParse({ ...input, postalCode }).success).toBe(false);
      expect(branchUpdateSchema.safeParse({ postalCode }).success).toBe(false);
    }
  });
  it("normalizes missing coordinates only on complete records and preserves zero", () => {
    expect(branchInputSchema.parse(input)).toEqual({ ...input, ...pending });
    for (const pair of [
      pending,
      { latitude: 0, longitude: 0 },
      { latitude: -90, longitude: 180 },
    ]) {
      expect(branchInputSchema.parse({ ...input, ...pair })).toEqual({ ...input, ...pair });
      expect(branchUpdateSchema.parse(pair)).toEqual(pair);
    }
    expect(branchUpdateSchema.parse({ latitude: 0 })).toEqual({ latitude: 0 });
    expect(branchUpdateSchema.parse({ longitude: null })).toEqual({ longitude: null });
  });
  it("checks both coordinates even when stripping unknown directory keys", () => {
    const row = {
      id: "b0000000-0000-4000-8000-000000000001",
      account_id: "a0000000-0000-4000-8000-000000000001",
      status: "active",
      row_version: 1,
      machineCounts: {},
      responsible: "",
    };
    expect(
      branchOverviewPageSchema.parse([{ ...row, data: { ...input, extra: true } }])[0]!.data,
    ).toEqual({ ...input, ...pending });
    for (const pair of [
      { latitude: 0 },
      { longitude: 0 },
      { latitude: null, longitude: 1 },
      { latitude: 1, longitude: null },
      { latitude: 0, longitude: -181 },
    ]) {
      const data = { ...input, ...pair };
      expect(branchInputSchema.safeParse(data).success).toBe(false);
      expect(branchOverviewPageSchema.safeParse([{ ...row, data }]).success).toBe(false);
    }
  });
});

describe("Phase 4 input boundaries", () => {
  it("validates nullable maintenance dates and nonnegative integer ticket totals", () => {
    const row = {
      id: "c0000000-0000-4000-8000-000000000001",
      branch_id: "b0000000-0000-4000-8000-000000000001",
      name: "Despachadora Juárez",
      machine_code: "ICE24-MTY-0001",
      serialNumber: "DEMO-0001",
      branchName: "Centro",
      operational_status: "available",
      lastMaintenanceAt: null,
      nextMaintenanceAt: "2026-11-22T18:00:00.000Z",
      openTickets: 0,
      timezone: "America/Mexico_City",
    };
    expect(machineOverviewSchema.parse(row)).toEqual(row);
    for (const patch of [
      { openTickets: -1 },
      { openTickets: 1.5 },
      { lastMaintenanceAt: "ayer" },
      { operational_status: "unknown" },
    ])
      expect(machineOverviewSchema.safeParse({ ...row, ...patch }).success).toBe(false);
  });
  it("accepts optional branch metadata and partial edits without synthesizing omitted fields", () => {
    expect(branchUpdateSchema.parse({ name: "Nuevo nombre" })).toEqual({ name: "Nuevo nombre" });
    expect(
      branchUpdateSchema.parse({
        code: " cumbres-01 ",
        city: "Monterrey",
        state: "Nuevo León",
        notes: "Acceso lateral",
      }).code,
    ).toBe("CUMBRES-01");
    expect(branchUpdateSchema.safeParse({}).success).toBe(false);
    expect(branchUpdateSchema.safeParse({ code: "NO ESPACIOS" }).success).toBe(false);
    expect(branchUpdateSchema.safeParse({ notes: "a".repeat(2001) }).success).toBe(false);
    expect(branchUpdateSchema.safeParse({ account_id: "otra cuenta" }).success).toBe(false);
  });
  it("rejects coordinates outside the geographic range and unrecognized timezone", () => {
    const input = {
      name: "QA",
      address: "Synthetic",
      latitude: 19,
      longitude: -99,
      timezone: "America/Mexico_City",
      schedule: "",
      publicPhone: "",
      ownerPhonePublic: false,
      referenceTemperature: null,
    };
    expect(branchInputSchema.safeParse(input).success).toBe(true);
    expect(branchInputSchema.safeParse({ ...input, latitude: 91 }).success).toBe(false);
    expect(branchInputSchema.safeParse({ ...input, timezone: "Invalid/Zone" }).success).toBe(false);
    expect(branchInputSchema.safeParse({ ...input, accountId: "untrusted" }).success).toBe(false);
  });
  it("requires declared triggers and evidence minimums", () => {
    const input = {
      code: "CHECK",
      name: "Inspect",
      category: "inspection",
      triggerType: "time",
      frequencyDays: null,
      triggerDescription: "",
      responsibleRole: "TC",
      checklist: [{ code: "CHECK", label: "Check", required: true }],
      fields: [],
      evidenceRules: { required: true, minimumFiles: 0 },
      escalationRules: { afterHours: 24, notifyRole: "OW" },
      criticality: "medium",
    };
    expect(activityInputSchema.safeParse(input).success).toBe(false);
    expect(
      activityInputSchema.safeParse({
        ...input,
        frequencyDays: 7,
        evidenceRules: { required: true, minimumFiles: 1 },
      }).success,
    ).toBe(true);
    expect(
      activityInputSchema.safeParse({
        ...input,
        triggerType: "usage",
        evidenceRules: { required: false, minimumFiles: 0 },
      }).success,
    ).toBe(false);
  });
  it("a machine edit needs a change, and a reason to change status or branch", () => {
    const valid = (value: unknown) => machineMetadataSchema.safeParse(value).success;
    const reason = { reason: "Cambio autorizado", confirmation: true };
    expect(valid({ commercialBrand: "" })).toBe(true);
    expect(valid({ status: "off", ...reason })).toBe(true);
    expect(valid(reason)).toBe(false);
    expect(valid({ internalName: " " })).toBe(false);
    expect(valid({ status: "off" })).toBe(false);
    expect(valid({ toBranchId: crypto.randomUUID(), reason: reason.reason })).toBe(false);
    expect(valid({ status: "retired", ...reason })).toBe(false);
  });
  it("does not accept status escalation in account or approval inputs", () => {
    expect(accountDetailsSchema.safeParse({ access_mode: "ACTIVE" }).success).toBe(false);
    expect(approvalInputSchema.safeParse({ confirmation: false }).success).toBe(false);
  });
});
