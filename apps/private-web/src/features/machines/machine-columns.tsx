import type { MachineOverview } from "@ice24/contracts";
import { StatusTag, type TableColumn } from "@ice24/ui";
import "./machine-columns.css";
import { maintenanceDate, OPERATION } from "./model";

export function MachineStatus({ row }: { row: MachineOverview }) {
  const status = OPERATION[row.operational_status];
  return (
    <StatusTag family="status" tone={status.tone} dimension="Estado operativo">
      {status.label}
    </StatusTag>
  );
}

/** Quick view and inventory use the same identity, state and branch-local date. */
export const machineColumns: TableColumn<MachineOverview>[] = [
  {
    id: "name",
    header: "Nombre / folio",
    cell: (row) => (
      <div>
        <strong>{row.name}</strong>
        <span className="machine-folio">{row.machine_code}</span>
      </div>
    ),
    mobile: "title",
  },
  { id: "branch", header: "Sucursal", cell: (row) => row.branchName },
  { id: "status", header: "Estado operativo", cell: (row) => <MachineStatus row={row} /> },
  {
    id: "next",
    header: "Próximo mantenimiento",
    cell: (row) => maintenanceDate(row.nextMaintenanceAt, row.timezone, "Sin fecha"),
  },
];
