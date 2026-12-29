import { describe, expect, it, vi } from "vitest";
import { branchReturn, branchRows, loadBranches, machineTotal, matchingBranches } from "./model";
import { branch } from "./test-fixture";
describe("branch list model", () => {
  it("reads beyond 200 without presenting missing counts or partial totals", async () => {
    const rows = Array.from({ length: 201 }, (_, index) => ({
      ...branch,
      account_id: "a0000000-0000-4000-8000-000000000001",
      id: `b0000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    }));
    const first = rows.slice(0, 200);
    const get = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(rows.slice(200));
    expect(await loadBranches({ get })).toEqual(rows);
    expect(get).toHaveBeenLastCalledWith(`branches/overview?cursor=${first.at(-1)!.id}`);
    get.mockResolvedValueOnce(first).mockResolvedValueOnce(first);
    await expect(loadBranches({ get })).rejects.toThrow("repetida");
    get.mockResolvedValueOnce(first).mockRejectedValueOnce(new Error("Página no disponible"));
    await expect(loadBranches({ get })).rejects.toThrow("Página no disponible");
    get.mockResolvedValueOnce([{ ...rows[0], machineCounts: undefined }]);
    await expect(loadBranches({ get })).rejects.toThrow();
  });
  it("finds a postal code in a mixed directory without bypassing city filters", () => {
    const pending = {
      ...branch,
      id: "b",
      data: { ...branch.data, postalCode: "01234", latitude: null, longitude: null },
    };
    expect(matchingBranches([branch, pending], "01234", "")).toEqual([pending]);
    expect(matchingBranches([branch, pending], "01234", "Otra ciudad")).toEqual([]);
  });
  it("searches accents, filters status and sorts numerically", () => {
    const rows = [branch, { ...branch, id: "b", status: "archived" as const, machineCounts: {} }];
    expect(
      branchRows(matchingBranches(rows, "juarez", ""), "active", {
        columnId: "name",
        direction: "ascending",
      }),
    ).toEqual([branch]);
    expect(matchingBranches(rows, "juarez", "Otra ciudad")).toEqual([]);
    expect(branchRows(rows, "", { columnId: "machines", direction: "ascending" })[0]!.id).toBe("b");
    expect(
      branchRows(rows, "fuera-de-servicio", { columnId: "name", direction: "ascending" }),
    ).toEqual([branch]);
    expect(machineTotal(branch)).toBe(4);
  });
  it("preserves list filters but rejects unrelated return paths", () => {
    expect(branchReturn("/branches?q=centro&vista=bloques&volverA=fila-1")).toBe(
      "/branches?q=centro&vista=bloques",
    );
    for (const path of [
      "https://example.com/branches",
      "//example.com/branches",
      "/branches/new",
      "/branches/../account",
    ])
      expect(branchReturn(path)).toBe("/branches");
  });
});
