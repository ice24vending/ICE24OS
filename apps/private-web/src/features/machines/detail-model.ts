import type { MachineDetail, MachineAccess } from "@ice24/contracts";
export {
  machineDetailSchema,
  machineAccessSchema,
  machineBranchSchema,
  machineTransferSchema,
} from "@ice24/contracts";
export type {
  MachineDetail,
  MachineAccess,
  MachineBranch,
  MachineTransfer,
} from "@ice24/contracts";
import { machineConfigurationMode, type ConfigurationMode } from "../equipment/configuration-model";
import { listBackHref, nextPath } from "../navigation/deep-links";
import { formatCivilDate, formatOperationalDate } from "../shared/operational-time";

export function machinePermissions(
  machine: MachineDetail,
  access: MachineAccess,
  permissions: readonly string[],
  canWrite: boolean,
) {
  const active =
    canWrite && access.accessMode === "ACTIVE" && machine.operational_status !== "retired";
  const configuration = machineConfigurationMode(
    access.configuration,
    active ? "ACTIVE" : "READ_ONLY",
    machine.branch_id,
  );
  const panel = (permission: string): ConfigurationMode =>
    permissions.includes(permission) ? configuration : "role-read-only";
  return {
    manage: permissions.includes("equipment.manage") && access.canManage,
    write: active,
    components: panel("equipment.machine-components-manage"),
    frequencies: panel("equipment.machine-frequencies-manage"),
    createOwn: access.configuration?.accountCatalog ?? false,
    report: active && permissions.includes("maintenance.tickets-create"),
    tickets: permissions.includes("maintenance.tickets-read"),
    maintenance: permissions.includes("maintenance.read"),
    audit: permissions.includes("audit.read"),
    assign: active && permissions.includes("maintenance.orders-assign"),
  };
}
/** Section of the record a link can open directly (`?apartado=frequencies`). */
export const SECTION_PARAM = "apartado";

/** Return only to a known collection or its originating branch. */
export function machineReturn(from: unknown): { href: string; name: string } {
  const path = nextPath(from);
  const pathname = path && new URL(path, "http://ice24.invalid").pathname;
  if (path && pathname === "/summary") return { href: path, name: "Resumen" };
  if (path && pathname === "/maintenance") {
    const view = new URL(path, "http://ice24.invalid").searchParams.get("view");
    if (view === "calendar" || view === "list")
      return { href: path, name: view === "calendar" ? "el calendario" : "actividades" };
  }
  if (path && pathname && /^\/branches\/[0-9a-f-]{36}$/.test(pathname))
    return { href: path, name: "la sucursal" };
  return { href: listBackHref(from, "/machines"), name: "Máquinas" };
}
/** Day of a record: civil dates keep their day; instants use the zone given (shared helper). */
export function recordDate(value: string | null | undefined, timezone = "America/Mexico_City") {
  if (!value || Number.isNaN(Date.parse(value))) return "Sin registro";
  return value.length === 10
    ? formatCivilDate(value)
    : formatOperationalDate(value, timezone, { dateOnly: true });
}
export const PUBLICATION = {
  private: "Privada",
  pending: "Pendiente",
  published: "Publicada",
  withdrawn: "Retirada de publicación",
};
