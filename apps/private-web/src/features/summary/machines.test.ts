import { describe, expect, it, vi } from "vitest";
import { MACHINE_OVERVIEW_PAGE_SIZE } from "@ice24/contracts";
import { loadMachines } from "../machines/model";
import { DemoRequest } from "../../server/demo/api";
import { defaultDemoState } from "../../server/demo/state";
import { machineOverview } from "../../server/demo/machines";

describe("inventory shared by summary and machines", () => {
  const machines = machineOverview(
    new DemoRequest(defaultDemoState(), Date.parse("2026-10-20T16:00:00Z")),
  );
  const page = Array.from({ length: MACHINE_OVERVIEW_PAGE_SIZE }, (_, i) => ({
    ...machines[0]!,
    id: "d0000000-0000-4000-8000-" + String(i).padStart(12, "0"),
  }));
  it("uses the server's branch, name, date and ticket aggregate even beyond the first 200", async () => {
    const last = machines.at(-1)!;
    const get = vi.fn().mockResolvedValueOnce(page).mockResolvedValueOnce([last]);
    expect(await loadMachines(get, { machineId: last.id })).toEqual([last]);
    expect(get.mock.calls).toEqual([
      ["machines/overview"],
      ["machines/overview?cursor=" + page.at(-1)!.id],
    ]);
  });
  it("rejects malformed and repeated pages instead of publishing a partial count", async () => {
    for (const invalid of [
      [{ id: "m1" }],
      { items: [] },
      [{}],
      null,
      page,
      [{ ...machines[0], openTickets: undefined }],
    ])
      await expect(
        loadMachines(vi.fn().mockResolvedValueOnce(page).mockResolvedValueOnce(invalid)),
      ).rejects.toThrow();
  });
  it("does not invent a count when permissions are missing", async () => {
    expect(await loadMachines(async () => [{ ...machines[0], openTickets: null }])).toMatchObject([
      { openTickets: null },
    ]);
  });
  it("returns an empty list only for a successful empty response", async () => {
    expect(await loadMachines(async () => [])).toEqual([]);
    await expect(
      loadMachines(vi.fn().mockResolvedValueOnce(page).mockRejectedValueOnce(new Error("offline"))),
    ).rejects.toThrow("offline");
  });
});
