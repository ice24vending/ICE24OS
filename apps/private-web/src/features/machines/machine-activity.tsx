"use client";
import { useCallback, useState } from "react";
import { maintenancePageSchema } from "@ice24/contracts";
import { Card, SegmentedControl } from "@ice24/ui";
import { MachineHistory } from "../equipment/machine-history";
import { useResource } from "../equipment/machine-configuration";
import { SectionState } from "../equipment/configuration-ui";
import type { EquipmentClient } from "../equipment/configuration-client";
import { MaintenanceCalendar } from "../maintenance/maintenance-calendar";
import type { machinePermissions } from "./detail-model";

export function MachineActivity({
  machineId,
  client,
  calendar = false,
  permissions,
  contextId = "",
  timezone,
}: {
  machineId: string;
  client: EquipmentClient;
  calendar?: boolean;
  contextId?: string;
  timezone?: string | null | undefined;
  permissions: ReturnType<typeof machinePermissions>;
}) {
  const [path, setPath] = useState("timeline");
  const [cursor, setCursor] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  if (calendar)
    return permissions.maintenance ? (
      <MachineCalendar
        machineId={machineId}
        client={client}
        canAssign={permissions.assign}
        timezone={timezone ?? "America/Mexico_City"}
      />
    ) : (
      <p>Tu rol no permite consultar el calendario de mantenimiento.</p>
    );
  const options = [
    { value: "timeline", label: "Movimientos" },
    { value: "location-history", label: "Ubicación" },
    { value: "ownership-history", label: "Propiedad" },
    ...(permissions.maintenance ? [{ value: "maintenance", label: "Mantenimientos" }] : []),
    ...(permissions.tickets ? [{ value: "tickets", label: "Tickets" }] : []),
    ...(permissions.audit ? [{ value: "audit", label: "Auditoría" }] : []),
  ];
  return (
    <Card title="Historial">
      <SegmentedControl
        label="Tipo de historial"
        options={options}
        value={path}
        onChange={(next) => {
          setPath(next);
          setCursor(undefined);
        }}
      />
      <MachineHistory
        key={`${path}:${cursor}:${attempt}`}
        machineId={machineId}
        path={path}
        client={client}
        contextId={contextId}
        cursor={cursor}
        onPage={(next) => setCursor(next ?? undefined)}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    </Card>
  );
}
function MachineCalendar({
  machineId,
  client,
  canAssign,
  timezone,
}: {
  machineId: string;
  client: EquipmentClient;
  canAssign: boolean;
  timezone: string;
}) {
  const load = useCallback(
    async () =>
      maintenancePageSchema.parse(
        await client.get(`maintenance/activities?machineId=${machineId}&limit=100`),
      ),
    [client, machineId],
  );
  const { data, failure, reload } = useResource(load);
  if (!data) return <SectionState failure={failure} onRetry={reload} />;
  return (
    <Card title="Calendario" padding="flush" className="machine-detail__calendar">
      <MaintenanceCalendar
        items={data.items.filter((row) => row.machineId === machineId)}
        today={new Intl.DateTimeFormat("en-CA", {
          timeZone: timezone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date())}
        canAssign={canAssign}
        partial={!!data.nextCursor}
      />
      {!data.items.length && <p>Sin actividades programadas para esta máquina.</p>}
    </Card>
  );
}
