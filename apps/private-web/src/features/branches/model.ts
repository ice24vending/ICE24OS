import {
  BRANCH_OVERVIEW_PAGE_SIZE,
  branchOverviewPageSchema,
  type BranchOverview,
} from "@ice24/contracts";
import type { TableSort } from "@ice24/ui";
import type { EquipmentClient } from "../equipment/configuration-client";

/** Never publish a partial directory, including when an older server ignores the cursor. */
export async function loadBranches(client: Pick<EquipmentClient, "get">) {
  const rows: BranchOverview[] = [];
  const seen = new Set<string>();
  let path = "branches/overview";
  for (;;) {
    const page = branchOverviewPageSchema.parse(await client.get(path));
    for (const row of page) {
      if (seen.has(row.id)) throw new Error("El directorio devolvió una página repetida.");
      seen.add(row.id);
      rows.push(row);
    }
    if (page.length < BRANCH_OVERVIEW_PAGE_SIZE) return rows;
    path = `branches/overview?cursor=${page.at(-1)!.id}`;
  }
}

export const OPERATION: Record<
  string,
  { label: string; tone: "success" | "nodata" | "warning" | "danger" }
> = {
  available: { label: "Disponibles", tone: "success" },
  off: { label: "Apagadas", tone: "nodata" },
  maintenance: { label: "En mantenimiento", tone: "warning" },
  out_of_service: { label: "Fuera de servicio", tone: "danger" },
  suspended: { label: "Suspendidas", tone: "warning" },
};
export const machineTotal = (row: BranchOverview) =>
  Object.values(row.machineCounts).reduce((sum, count) => sum + count, 0);
/** Value of the list's state filter for branches with machines out of service. */
export const OUT_OF_SERVICE = "fuera-de-servicio";
export const outOfService = (row: BranchOverview) => row.machineCounts.out_of_service ?? 0;
export const address = (row: BranchOverview) =>
  [row.data.address, row.data.city, row.data.state].filter(Boolean).join(", ");
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function matchingBranches(rows: BranchOverview[], query: string, city: string) {
  const text = fold(query.trim());
  return rows.filter(
    (row) =>
      (!city || row.data.city === city) &&
      fold(
        [row.data.name, row.data.code, address(row), row.data.postalCode, row.responsible].join(
          " ",
        ),
      ).includes(text),
  );
}

export function matchesState(row: BranchOverview, state: string) {
  return !state || (state === OUT_OF_SERVICE ? outOfService(row) > 0 : row.status === state);
}

export function branchRows(rows: BranchOverview[], state: string, sort: TableSort) {
  const value = (row: BranchOverview): string | number => {
    switch (sort.columnId) {
      case "code":
        return row.data.code ?? "";
      case "address":
        return address(row);
      case "machines":
        return machineTotal(row);
      case OUT_OF_SERVICE:
        return outOfService(row);
      case "responsible":
        return row.responsible;
      case "status":
        return row.status;
      default:
        return row.data.name;
    }
  };
  return rows
    .filter((row) => matchesState(row, state))
    .sort(
      (a, b) =>
        (typeof value(a) === "number"
          ? Number(value(a)) - Number(value(b))
          : String(value(a)).localeCompare(String(value(b)), "es-MX", { numeric: true })) *
        (sort.direction === "descending" ? -1 : 1),
    );
}
/** Return only to this list, never to an arbitrary URL supplied by a visitor. */
export function branchReturn(value: string | null): string {
  if (!value?.startsWith("/branches")) return "/branches";
  const url = new URL(value, "https://ice24.invalid");
  if (url.pathname !== "/branches" || url.origin !== "https://ice24.invalid") return "/branches";
  url.searchParams.delete("volverA");
  return url.pathname + url.search;
}
