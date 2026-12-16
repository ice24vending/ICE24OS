import type { ScheduledActivity } from "@ice24/contracts";
import { withOrigin } from "../navigation/deep-links";
import { rowLinkId } from "../navigation/return-focus";
import { SECTION_PARAM } from "../machines/detail-model";

export function MaintenanceMachineLink({
  item,
  canRead,
  origin,
  frequency = false,
}: {
  item: Pick<ScheduledActivity, "machineId" | "machineCode" | "machineName" | "name" | "id">;
  canRead: boolean;
  origin?: string | undefined;
  frequency?: boolean;
}) {
  const text = `${item.machineCode} · ${item.machineName}`;
  const query = new URLSearchParams();
  if (frequency) query.set(SECTION_PARAM, "frequencies");
  const target = frequency ? "frecuencia" : "maquina";
  if (origin) query.set("actividad", `${target}-${item.id}`);
  const path = `/machines/${item.machineId}${query.size ? `?${query}` : ""}`;
  return canRead ? (
    <a
      className="maintenance-machine-link"
      href={origin ? withOrigin(path, origin) : path}
      title={text}
      id={origin ? rowLinkId(`${target}-${item.id}`) : undefined}
      data-row-link={origin ? true : undefined}
    >
      {frequency ? (
        <>
          Ver frecuencia
          <span className="ids-visually-hidden">
            {" "}
            de {item.name}, {item.machineCode}
          </span>
        </>
      ) : (
        text
      )}
    </a>
  ) : (
    <span>{text}</span>
  );
}
