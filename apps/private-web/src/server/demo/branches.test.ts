import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DemoRequest, demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
import { demoBranchAudit } from "./branches";
import { branchOverviewPageSchema, type BranchOverview } from "@ice24/contracts";

describe("UXD-02 demo branches", () => {
  const state = () => ({ ...defaultDemoState(), csrf: randomBytes(24).toString("base64url") });
  it("provides varied scoped summaries and redacts names outside account-users scope", async () => {
    const s = state();
    const owner = (await (
      await demoApiResponse("branches/overview", {}, s)
    ).json()) as BranchOverview[];
    expect(owner).toHaveLength(4);
    expect(new Set(owner.map((row) => row.data.address)).size).toBe(4);
    expect(owner.find((row) => row.status === "archived")?.data).toMatchObject({
      latitude: 25.7466,
      longitude: -100.4061,
    });
    const adminState = { ...s, persona: "admin" as const };
    const admin = (await (
      await demoApiResponse("branches/overview", {}, adminState)
    ).json()) as BranchOverview[];
    expect(admin.map((row) => row.id)).toEqual([s.branch]);
    expect(admin[0]!.responsible).toBe("Asignado");
    expect(admin[0]!.machineCounts).toEqual(owner[0]!.machineCounts);
    const next = `branches/overview?cursor=${owner[1]!.id}`;
    expect(await (await demoApiResponse(next, {}, s)).json()).toEqual(owner.slice(2));
    expect((await demoApiResponse(next, {}, adminState)).status).toBe(404);
    expect(
      (await demoApiResponse(`branches/${owner[1]!.id}/overview`, {}, adminState)).status,
    ).toBe(404);
    expect(
      await (
        await demoApiResponse("branches/overview", {}, { ...s, persona: "technician" })
      ).json(),
    ).toEqual([]);
  });
  it("validates postal codes and the merged coordinates before updating the demo", async () => {
    const s = state();
    const list = async () =>
      branchOverviewPageSchema.parse(
        await (await demoApiResponse("branches/overview", {}, s)).json(),
      );
    const pending = (await list()).find((row) => row.data.latitude === null)!;
    expect(pending.data).toMatchObject({ postalCode: "01231", longitude: null });
    expect(pending.machineCounts).not.toEqual({});
    const edit = (version: number, body: object) =>
      demoApiResponse(
        `branches/${pending.id}`,
        {
          method: "PATCH",
          headers: { "idempotency-key": JSON.stringify(body), "if-match": String(version) },
          body: JSON.stringify(body),
        },
        s,
      );
    const version = pending.row_version;
    for (const body of [{ latitude: 0 }, { postalCode: 12345 }, { postalCode: "1234" }]) {
      const response = await edit(version, body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_FAILED");
    }
    expect((await edit(version, { latitude: 0, longitude: 0 })).status).toBe(200);
    expect((await edit(version + 1, { longitude: null })).status).toBe(400);
    const changed = await edit(version + 1, { latitude: 1 });
    expect((await changed.json()).data).toMatchObject({
      latitude: 1,
      longitude: 0,
      postalCode: "01231",
    });
    const clear = { latitude: null, longitude: null, postalCode: "" };
    expect((await edit(version + 2, clear)).status).toBe(200);
    expect((await list()).find((row) => row.id === pending.id)?.data).toMatchObject(clear);
  });
  it("creates and patches per session, preserves metadata, validates version and audits once", async () => {
    const s = state();
    const rows = (await (
      await demoApiResponse("branches/overview", {}, s)
    ).json()) as BranchOverview[];
    const input = {
      ...rows[0]!.data,
      code: "NUEVA-01",
      latitude: 25.12345678,
      longitude: -100.87654321,
    };
    const post = {
      method: "POST",
      headers: { "idempotency-key": "create" },
      body: JSON.stringify(input),
    };
    const created = (await (await demoApiResponse("branches", post, s)).json()) as BranchOverview;
    expect(created.row_version).toBe(1);
    expect(await (await demoApiResponse("branches", post, s)).json()).toEqual(created);
    const edit = {
      method: "PATCH",
      headers: { "idempotency-key": "edit", "if-match": "1" },
      body: JSON.stringify({ name: "Nombre nuevo" }),
    };
    const updated = (await (
      await demoApiResponse(`branches/${created.id}`, edit, s)
    ).json()) as BranchOverview;
    expect(updated.data).toEqual({ ...input, name: "Nombre nuevo" });
    expect(
      (
        await demoApiResponse(
          `branches/${created.id}`,
          { ...edit, headers: { ...edit.headers, "idempotency-key": "stale" } },
          s,
        )
      ).status,
    ).toBe(409);
    expect((await demoApiResponse(`branches/${created.id}`, {}, state())).status).toBe(404);
    expect(demoBranchAudit(new DemoRequest(s, Date.now())).map((event) => event.operation)).toEqual(
      ["BRANCH_CREATED", "BRANCH_UPDATED"],
    );
  });
  it("rejects duplicates, writes without permission and account read-only mode", async () => {
    const s = state();
    const row = (
      (await (await demoApiResponse("branches/overview", {}, s)).json()) as BranchOverview[]
    )[0]!;
    const post = {
      method: "POST",
      headers: { "idempotency-key": "duplicate" },
      body: JSON.stringify(row.data),
    };
    const duplicate = await demoApiResponse("branches", post, s);
    expect(duplicate.status).toBe(400);
    expect((await duplicate.json()).error.details).toEqual({ field: "code", reason: "duplicate" });
    for (const persona of ["admin", "technician", "readonly"] as const)
      expect((await demoApiResponse("branches", post, { ...s, persona })).status).toBe(403);
    expect((await demoApiResponse("branches", post, { ...s, mode: "READ_ONLY" })).status).toBe(403);
    expect(
      await (await demoApiResponse("branches/overview", {}, { ...s, scenario: "empty" })).json(),
    ).toEqual([]);
  });
});
