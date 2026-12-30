import type { WorkOrder, WorkOrderExecution } from "@ice24/contracts";
import { ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { catalogMetadata } from "../../equipment/catalog-metadata.js";
import { one, type Operation } from "../../equipment/equipment.database.js";
import {
  componentEvent,
  componentOrigin,
  dateOnly,
  insertComponent,
  type ConfigRow,
} from "../../equipment/machine-components.store.js";

type Reversal = "correct" | "reopen" | "cancel";
type Line = {
  revision_id: string;
  line_number: number;
  component_catalog_id: string;
  lot: string;
  installed_on: string;
  result_config_id?: string;
};
const ledger = "maintenance.component_installation_movements";

function compatible(data: Record<string, unknown>, modelId: string) {
  const models = catalogMetadata(data).compatibleModelIds;
  return !models.length || models.includes(modelId);
}

export async function partCatalog(client: PoolClient, accountId: string, order: WorkOrder) {
  const entries = await client.query(
    `select c.id, c.code, coalesce(c.data->>'name',c.code) as name, c.scope, c.data,
            m.model_id, cfg.id is not null as "onMachine"
      from equipment.machines m
      join equipment.catalog_entries c on c.kind='component' and c.status='active'
        and (c.scope='OFFICIAL' or c.account_id=m.account_id)
      left join equipment.machine_component_configs cfg on cfg.machine_id=m.id
        and cfg.component_catalog_id=c.id and cfg.valid_to is null and cfg.status='active'
      where m.id=$2 and m.account_id=$1 and m.branch_id=$3 order by name, c.code, c.id`,
    [accountId, order.machineId, order.branchId],
  );
  return entries.rows.flatMap(({ data, model_id, ...option }) =>
    compatible(data, model_id) ? [option] : [],
  );
}

async function installLines(
  client: PoolClient,
  op: Operation,
  order: WorkOrder,
  revisionId: string,
) {
  const revision = (
    await client.query<{ execution: WorkOrderExecution; day: string }>(
      `
 select e.execution,(coalesce(e.executed_at,e.created_at) at time zone
   coalesce(nullif(b.data->>'timezone',''),'America/Mexico_City'))::date::text as day
 from maintenance.work_order_executions e join equipment.branches b on b.account_id=e.account_id and b.id=$4
 where e.id=$1 and e.account_id=$2 and e.order_id=$3 and e.kind in ('closure','correction')
 and not exists(select 1 from ${ledger} m where m.order_id=e.order_id and m.revision_id=e.id)`,
      [revisionId, op.accountId, order.id, order.branchId],
    )
  ).rows[0];
  return (
    revision?.execution.parts.flatMap((part, index) =>
      part.installed && part.componentCatalogId
        ? [
            {
              revision_id: revisionId,
              line_number: index + 1,
              component_catalog_id: part.componentCatalogId,
              lot: part.lot,
              installed_on: revision.day,
            },
          ]
        : [],
    ) ?? []
  );
}

async function activeLines(client: PoolClient, op: Operation, order: WorkOrder) {
  return (
    await client.query<Line>(
      `select m.revision_id,m.line_number,m.component_catalog_id,m.lot,m.installed_on::text,m.result_config_id
 from ${ledger} m where m.order_id=$1 and m.account_id=$2 and m.kind='install'
 and not exists(select 1 from ${ledger} r where r.order_id=m.order_id and r.revision_id=m.revision_id
   and r.line_number=m.line_number and r.kind='reverse') order by m.line_number`,
      [order.id, op.accountId],
    )
  ).rows;
}

// A reversal creates a new configuration. Follow its provenance to the original installation.
// No producer means a manual edit or the original configuration, which always stops the walk.
async function source(client: PoolClient, accountId: string, id: string) {
  return (
    await client.query<{
      kind: string;
      previous_config_id: string | null;
      restored_from_id: string | null;
      reversed: boolean;
    }>(
      `
 select m.kind,m.previous_config_id,m.restored_from_id,exists(select 1 from ${ledger} r
 where r.order_id=m.order_id and r.revision_id=m.revision_id and r.line_number=m.line_number and r.kind='reverse') as reversed
 from ${ledger} m where m.account_id=$1 and m.result_config_id=$2
 and m.previous_config_id is distinct from m.result_config_id limit 1`,
      [accountId, id],
    )
  ).rows[0];
}

async function restoreTarget(
  client: PoolClient,
  accountId: string,
  current: string,
  install: string,
) {
  const producer = await source(client, accountId, current);
  if ((producer?.kind === "reverse" ? producer.restored_from_id : current) !== install) return null;
  let id = (await source(client, accountId, install))?.previous_config_id;
  while (id) {
    const prior = await source(client, accountId, id);
    if (prior?.kind === "reverse" && prior.restored_from_id) {
      id = prior.restored_from_id;
      continue;
    }
    if (prior?.kind === "install" && prior.reversed) {
      id = prior.previous_config_id;
      continue;
    }
    const config = (
      await client.query<ConfigRow>(
        "select * from equipment.machine_component_configs where id=$1",
        [id],
      )
    ).rows[0]!;
    return { config, restored: prior?.kind === "install" ? id : null };
  }
  return { config: null, restored: null };
}

function blocked(op: Operation, name: string, reason: "retired" | "incompatible") {
  return new ConflictException({
    error: {
      code: "CONFLICT",
      message: `La pieza ${name} está retirada o es incompatible. Corrige la orden.`,
      correlationId: op.correlationId,
      timestamp: new Date().toISOString(),
      details: { part: name, componentConflict: reason },
    },
  });
}

// The caller has already locked the order, then the account's machine FOR UPDATE.
export async function recordInstallations(
  client: PoolClient,
  op: Operation,
  order: WorkOrder,
  action: "review" | Reversal,
  revisionId?: string | null,
) {
  const installing = action === "review";
  const lines: Line[] = installing
    ? revisionId
      ? await installLines(client, op, order, revisionId)
      : []
    : await activeLines(client, op, order);
  if (!lines.length) return;
  const machine = await one(
    client,
    `select m.*,t.definition from equipment.machines m join equipment.template_versions t on t.id=m.template_id
 where m.id=$1 and m.account_id=$2 and m.branch_id=$3`,
    [order.machineId, op.accountId, order.branchId],
  );
  if (machine.operational_status === "retired")
    throw new ConflictException("La máquina está retirada.");
  for (const id of [...new Set(lines.map((line) => line.component_catalog_id))].sort()) {
    const group = lines.filter((line) => line.component_catalog_id === id);
    const first = group[0]!;
    const before = (
      await client.query<ConfigRow>(
        `select * from equipment.machine_component_configs
     where machine_id=$1 and component_catalog_id=$2 and valid_to is null for update`,
        [order.machineId, id],
      )
    ).rows[0];
    let after = before;
    let restored: string | null = null;
    const target =
      !installing && before && first.result_config_id
        ? await restoreTarget(client, op.accountId, before.id, first.result_config_id)
        : null;
    if (installing || target) {
      let origin = before?.origin;
      if (installing) {
        const entry = await one(
          client,
          `select * from equipment.catalog_entries where id=$1 and kind='component'
         and (scope='OFFICIAL' or account_id=$2) for share`,
          [id, op.accountId],
        );
        const name = String(entry.data.name ?? entry.code);
        if (entry.status !== "active") throw blocked(op, name, "retired");
        if (!compatible(entry.data, machine.model_id)) throw blocked(op, name, "incompatible");
        origin ??= componentOrigin(entry, machine.definition);
      }
      const time = (await client.query<{ at: string }>("select clock_timestamp()::text as at"))
        .rows[0]!.at;
      if (before)
        await client.query(
          "update equipment.machine_component_configs set valid_to=$2 where id=$1",
          [before.id, time],
        );
      const config = target?.config;
      restored = target?.restored ?? null;
      const status = installing ? "active" : (config?.status ?? "inactive");
      // Neither folios nor lots belong in general equipment history (different read scope).
      const reason = installing
        ? "Instalación por revisión de orden"
        : "Reversión de instalación de orden";
      after = await insertComponent(
        client,
        op,
        order.machineId,
        id,
        config?.origin ?? origin!,
        status,
        {
          time,
          reason,
          model: installing ? (before?.model ?? null) : (config?.model ?? null),
          installedOn: installing ? first.installed_on : dateOnly(config?.installed_on ?? null),
          warrantyUntil: dateOnly(config?.warranty_until ?? null),
        },
      );
      const event = !before
        ? "MACHINE_COMPONENT_ADDED"
        : before.status === status
          ? "MACHINE_COMPONENT_UPDATED"
          : status === "active"
            ? "MACHINE_COMPONENT_ACTIVATED"
            : "MACHINE_COMPONENT_DEACTIVATED";
      await componentEvent(
        client,
        op,
        op.accountId,
        order.machineId,
        event,
        reason,
        before ?? null,
        after,
      );
    }
    if (!after) throw new ConflictException("No hay configuración vigente para la pieza.");
    for (const line of group)
      await client.query(
        `insert into ${ledger}
     (account_id,branch_id,machine_id,order_id,revision_id,line_number,component_catalog_id,lot,installed_on,kind,action,actor_id,
      previous_config_id,result_config_id,restored_from_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          op.accountId,
          order.branchId,
          order.machineId,
          order.id,
          line.revision_id,
          line.line_number,
          id,
          line.lot,
          line.installed_on,
          installing ? "install" : "reverse",
          action,
          op.userId,
          before?.id ?? null,
          after.id,
          restored,
        ],
      );
  }
}
