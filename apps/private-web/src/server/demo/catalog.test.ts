import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  accountCatalogEntrySchema,
  catalogEntrySchema,
  machineComponentsSchema,
} from "@ice24/contracts";
import { demoApiResponse } from "./api";
import { defaultDemoState } from "./state";
import { DEMO_ACCOUNTS, DEMO_MODELS, demoIds } from "./fixtures";

describe("UXD-27 fictional session catalog", () => {
  it("persists create, edit, add and retire, enforcing account, scope and expected version", async () => {
    const state = defaultDemoState();
    const now = Date.parse("2026-10-20T16:00:00Z");
    const call = (path: string, method = "GET", body?: unknown, version = 1, extra = {}) =>
      demoApiResponse(
        path,
        {
          method,
          ...(body ? { body: JSON.stringify(body) } : {}),
          headers: { "idempotency-key": randomUUID(), "if-match": String(version) },
        },
        { ...state, ...extra },
        now,
      );
    const definition = {
      name: "Filtro ficticio UXD-27",
      description: "Descripción ficticia",
      iconKey: "filter",
      isSparePart: true,
      compatibleModelIds: [DEMO_MODELS[0].id],
    };
    const created = await call("account-catalog-entries", "POST", {
      ...definition,
      code: "PART27",
      kind: "component",
    });
    expect(created.status).toBe(201);
    const entry = accountCatalogEntrySchema.parse(await created.json());
    expect(entry.partNumber).toBeUndefined();
    expect((await call(`account-catalog-entries/${entry.id}`)).status).toBe(200);
    expect(
      (await call(`account-catalog-entries/${entry.id}`, "GET", undefined, 1, { account: "bajio" }))
        .status,
    ).toBe(404);
    expect(
      (
        await call(`account-catalog-entries/${entry.id}`, "PATCH", definition, 1, {
          persona: "admin",
        })
      ).status,
    ).toBe(403);
    expect((await call(`admin/catalogs/${demoIds.catalog(1)}`, "PATCH", definition)).status).toBe(
      403,
    );
    const changed = await call(`account-catalog-entries/${entry.id}`, "PATCH", {
      ...definition,
      partNumber: "DEMO27",
      supplier: "Ficticio",
    });
    expect(accountCatalogEntrySchema.parse(await changed.json())).toMatchObject({
      version: 2,
      partNumber: "DEMO27",
    });
    expect((await call(`account-catalog-entries/${entry.id}`, "PATCH", definition)).status).toBe(
      412,
    );
    const machine = DEMO_ACCOUNTS.polar.machines.find((row) => row.modelId === DEMO_MODELS[0].id)!;
    const reason = { reason: "Prueba ficticia de asociación", confirmation: true };
    expect(
      (
        await call(`machines/${machine.id}/components`, "POST", {
          componentCatalogId: entry.id,
          ...reason,
        })
      ).status,
    ).toBe(201);
    const configured = machineComponentsSchema.parse(
      await (await call(`machines/${machine.id}/components`)).json(),
    );
    expect(
      configured.current.find((row) => row.componentCatalogId === entry.id)?.component,
    ).toMatchObject({ description: definition.description, iconKey: "filter", scope: "ACCOUNT" });
    expect(
      (await call(`account-catalog-entries/${entry.id}/retire`, "POST", reason, 2)).status,
    ).toBe(200);
    expect(
      accountCatalogEntrySchema.parse(
        await (await call(`account-catalog-entries/${entry.id}`)).json(),
      ).status,
    ).toBe("retired");
    const official = await call(`admin/catalogs/${demoIds.catalog(1)}`, "PATCH", definition, 1, {
      persona: "platform",
    });
    expect(official.status).toBe(200);
    expect(catalogEntrySchema.parse(await official.json()).data).toMatchObject(definition);
    const visible = catalogEntrySchema.array().parse(await (await call("catalogs")).json());
    expect(visible.find((row) => row.id === demoIds.catalog(1))?.data).toMatchObject(definition);
  });
});
