import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { workOrderDetailSchema } from "@ice24/contracts";
import { DemoRequest, demoApiResponse } from "./api";
import { demoWorkOrders } from "./work-orders";
import { defaultDemoState, DEMO_COOKIE, encodeDemoState, type DemoState } from "./state";
import { demoIds } from "./fixtures";
import { loadSanitary, sanitaryRecordHref } from "./sanitary";
import { loadAccountShell } from "../account/shell";
import { demoBrowserSession } from "./session";
import { sanitaryDestinations } from "../../features/navigation/destinations";

let state: DemoState;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === DEMO_COOKIE ? { value: encodeDemoState(state) } : undefined),
  }),
}));

beforeEach(() => {
  vi.stubEnv("ICE24_DEMO_MODE", "1");
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("Unexpected external request"))),
  );
  state = defaultDemoState();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("UXD-39 · sesión, alcance y orden de ejemplo", () => {
  it("resuelve un único vínculo desde ambas fichas y conserva el responsable de la orden", async () => {
    const { records } = await loadSanitary();
    const linked = records.filter((row) => row.order);
    expect(linked).toHaveLength(1);
    const record = linked[0]!;
    const { order } = workOrderDetailSchema.parse(
      await (await demoApiResponse(`work-orders/${record.order!.id}`, {}, state)).json(),
    );
    expect(order.definition.category).toBe("sanitation");
    expect(order.assigneeName).toBe(record.responsible);
    expect(order.machineCode).toBe(record.machine.code);
    const shell = await loadAccountShell(demoBrowserSession(state));
    const permissions = shell.capabilities!.permissions;
    expect(sanitaryRecordHref(order, state, permissions)).toBe(`/sanitario/bitacora/${record.id}`);
    expect(
      sanitaryRecordHref({ ...order, id: demoIds.job(2004) }, state, permissions),
    ).toBeUndefined();
    expect(sanitaryRecordHref(order, undefined, permissions)).toBeUndefined();
    expect(sanitaryRecordHref(order, state, [])).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("sólo una orden de la demo usa la definición de sanitización", () => {
    const orders = demoWorkOrders(new DemoRequest(state, Date.now()));
    expect(
      orders.filter((item) => item.definition.code === "SAN-15").map((item) => item.id),
    ).toEqual([demoIds.job(2014)]);
  });
  it.each(["owner", "admin", "technician", "readonly", "ice24", "platform"] as const)(
    "acota datos y acciones de %s",
    async (persona) => {
      state = { ...state, persona, branch: demoIds.branch(2) };
      const { records, canRegister } = await loadSanitary();
      const shell = await loadAccountShell(demoBrowserSession(state));
      const menu = shell.destinations.filter((item) => item.group === "Control sanitario");
      expect(menu).toHaveLength(persona === "ice24" ? 0 : 3);
      expect(records.length > 0).toBe(persona !== "ice24");
      expect(canRegister).toBe(persona === "owner" || persona === "admin");
      if (persona === "admin" || persona === "technician") {
        expect(records.every((item) => item.machine.branch === "Cumbres")).toBe(true);
        expect(records.some((item) => item.order)).toBe(false);
      }
    },
  );
  it("no mezcla cuentas ni duplica la relación en escenarios alternos", async () => {
    state = { ...state, account: "bajio", branch: demoIds.branch(3), mode: "READ_ONLY" };
    const { records, canRegister } = await loadSanitary();
    expect(canRegister).toBe(false);
    expect(records.length).toBeGreaterThan(0);
    expect(records.every((item) => !item.order && !item.machine.code.includes("MTY"))).toBe(true);
    state = { ...defaultDemoState(), maintenance: "operation" };
    expect((await loadSanitary()).records.some((item) => item.order)).toBe(false);
    state = {
      ...defaultDemoState(),
      focus: { branchId: demoIds.branch(1), machineId: demoIds.machine(1) },
    };
    expect((await loadSanitary()).records.map((item) => item.machine.code)).toEqual([
      "ICE24-MTY-0001",
    ]);
  });
  it("oculta enlaces y datos sin permiso incluso por URL", async () => {
    state = { ...state, maintenance: "disabled" };
    expect((await loadSanitary()).records).toEqual([]);
    expect(sanitaryDestinations(["equipment.read"])).toEqual([]);
  });
  it("devuelve 404 en producción aun con cookie de demo", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(loadSanitary()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  });
});
