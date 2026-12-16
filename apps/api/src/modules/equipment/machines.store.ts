import {
  assignTemplateSchema,
  MACHINE_OVERVIEW_PAGE_SIZE,
  machineMetadataSchema,
  moveInputSchema,
  operationalInputSchema,
  transitionInputSchema,
  type MachineAttention,
  type MachineOverview,
} from "@ice24/contracts";
import { authorize } from "@ice24/authorization";
import { MAINTENANCE_READ_VIEW } from "@ice24/database";
import { ConflictException, Inject, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import type { SecurityRequest } from "../../common/security/security-request.js";
import {
  EquipmentDatabase,
  audit,
  branch,
  expected,
  one,
  scope,
  versionHeader,
  type Operation,
} from "./equipment.database.js";
import { maintenanceDueSql } from "../maintenance/scheduling/scheduling.store.js";
import { ticketDisplayState } from "../tickets/infrastructure/tickets.store.js";
import { listMachineComponents } from "./machine-components.store.js";
import { listMachineFrequencies } from "./frequency-overrides.store.js";

export async function changePeriod(
  client: PoolClient,
  op: Operation,
  machineId: string,
  kind: string,
  reference: string,
  reason: string,
  time: string,
) {
  await client.query(
    "update equipment.machine_periods set valid_to=$3 where machine_id=$1 and kind=$2 and valid_to is null",
    [machineId, kind, time],
  );
  await client.query(
    "insert into equipment.machine_periods(machine_id,kind,reference_id,valid_from,actor_id,reason) values($1,$2,$3,$4,$5,$6)",
    [machineId, kind, reference, time, op.userId, reason],
  );
}
const readPermissions = (op: Operation) => (permission: string) =>
  authorize(op.subject, {
    accountId: op.accountId,
    permission,
    classification: "CONFIDENTIAL",
    operation: "READ",
  }).allowed;

@Injectable()
export class MachinesStore {
  constructor(@Inject(EquipmentDatabase) private readonly db: EquipmentDatabase) {}
  overview(request: SecurityRequest, cursor?: string) {
    // EquipmentDatabase enforces equipment.read; scope is identical to list(), including MACHINE grants.
    return this.db.run(request, "machines-overview", null, false, async (client, op) => {
      if (cursor)
        scope(
          op,
          await one(client, "select id,branch_id,account_id from equipment.machines where id=$1", [
            cursor,
          ]),
          "machine",
        );
      const can = readPermissions(op);
      // One data query: aggregates do not multiply tickets by activities or issue per-machine calls.
      return (
        await client.query<MachineOverview>(
          `
        with visible as (
          select * from equipment.machines where account_id=$1
            and ($2 or branch_id=any($3::uuid[]) or id=any($4::uuid[]))
            and ($5::uuid is null or (created_at,id) <
              (select created_at,id from equipment.machines where account_id=$1 and id=$5))
          order by created_at desc,id desc limit $6
        )
        select m.id,m.machine_code,coalesce(nullif(m.data->>'internalName',''),m.machine_code) as name,
          coalesce(m.data->>'serialNumber','') as "serialNumber",m.branch_id,
          coalesce(nullif(b.data->>'name',''),'Sin nombre') as "branchName",m.operational_status,
          (select to_char(max(e.created_at) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
            from maintenance.work_orders w
            join maintenance.work_order_executions e on e.order_id=w.id and e.account_id=w.account_id
            where $8::boolean and w.account_id=m.account_id and w.machine_id=m.id
              and ($2 or w.branch_id=any($3::uuid[]) or w.machine_id=any($4::uuid[]))
              and w.state<>'cancelled' and e.kind='closure') as "lastMaintenanceAt",
          (select to_char(min(p.due_at) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from (
            select a.due_at from ${MAINTENANCE_READ_VIEW} a
              where $7::boolean and a.account_id=m.account_id and a.machine_id=m.id and a.status in ('pending','in_progress')
                and ($2 or a.branch_id=any($3::uuid[]) or a.machine_id=any($4::uuid[]))
            union all
            select w.due_at from maintenance.work_orders w
              where $7::boolean and $8::boolean and w.account_id=m.account_id and w.machine_id=m.id
                and ($2 or w.branch_id=any($3::uuid[]) or w.machine_id=any($4::uuid[]))
                and w.state in ('scheduled','upcoming','overdue','in_progress')
          ) p) as "nextMaintenanceAt",
          case when $9::boolean then (select count(*)::int from maintenance.tickets t
            left join maintenance.work_orders w on w.id=t.work_order_id and w.account_id=t.account_id
            where t.account_id=m.account_id and t.machine_id=m.id
              and ($2 or t.branch_id=any($3::uuid[]) or t.machine_id=any($4::uuid[]))
              and (${ticketDisplayState}) in ('pending_assignment','in_progress')) end as "openTickets",
          coalesce(nullif(b.data->>'timezone',''),'America/Mexico_City') as timezone
        from visible m join equipment.branches b on b.id=m.branch_id and b.account_id=m.account_id
        order by m.created_at desc,m.id desc`,
          [
            op.accountId,
            op.subject.accountWide,
            [...op.subject.branchIds],
            [...op.subject.machineIds],
            cursor ?? null,
            MACHINE_OVERVIEW_PAGE_SIZE,
            can("maintenance.read"),
            can("maintenance.orders-read"),
            can("maintenance.tickets-read"),
          ],
        )
      ).rows;
    });
  }
  /**
   * Complete totals per machine. Same scope and conditions as `maintenance/activities?due=` and
   * `tickets?metric=`, so each figure equals its list. Without `id`, only machines that need
   * attention; with it, that machine even when every total is zero.
   */
  attention(request: SecurityRequest, id?: string) {
    return this.db.run(request, "machines-attention", null, false, async (client, op) => {
      if (id)
        scope(
          op,
          await one(client, "select * from equipment.machines where id=$1", [id]),
          "machine",
        );
      const can = readPermissions(op);
      const rows = (
        await client.query<MachineAttention>(
          `
        with activities as (
          select machine_id,count(*) filter (where ${maintenanceDueSql.overdue})::int as overdue,
            count(*) filter (where ${maintenanceDueSql.upcoming})::int as upcoming,
            min(due_at) filter (where ${maintenanceDueSql.overdue}) as overdue_since,
            min(due_at) filter (where ${maintenanceDueSql.upcoming}) as next_due
          from ${MAINTENANCE_READ_VIEW}
          where $5::boolean and account_id=$1::uuid and ($2::boolean or branch_id=any($3::uuid[]) or machine_id=any($4::uuid[]))
            and ($7::uuid is null or machine_id=$7)
          group by machine_id
        ), open_tickets as (
          select t.machine_id,count(*)::int as total,
            count(*) filter (where t.priority in ('high','critical'))::int as urgent
          from maintenance.tickets t
          left join maintenance.work_orders w on w.id=t.work_order_id and w.account_id=t.account_id
          where $6::boolean and t.account_id=$1::uuid
            and ($2::boolean or t.branch_id=any($3::uuid[]) or t.machine_id=any($4::uuid[]))
            and ($7::uuid is null or t.machine_id=$7)
            and (${ticketDisplayState}) in ('pending_assignment','in_progress')
          group by t.machine_id
        )
        select m.id,m.machine_code,coalesce(nullif(m.data->>'internalName',''),m.machine_code) as name,
          m.branch_id,coalesce(nullif(b.data->>'name',''),'Sin nombre') as "branchName",
          coalesce(nullif(b.data->>'timezone',''),'America/Mexico_City') as timezone,
          case when $5::boolean then coalesce(a.overdue,0) end as overdue,
          case when $5::boolean then coalesce(a.upcoming,0) end as upcoming,
          to_char(a.overdue_since at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "overdueSince",
          to_char(a.next_due at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextDueAt",
          case when $6::boolean then coalesce(t.total,0) end as "openTickets",
          case when $6::boolean then coalesce(t.urgent,0) end as "urgentTickets"
        from equipment.machines m
        join equipment.branches b on b.id=m.branch_id and b.account_id=m.account_id
        left join activities a on a.machine_id=m.id
        left join open_tickets t on t.machine_id=m.id
        where m.account_id=$1::uuid and ($2::boolean or m.branch_id=any($3::uuid[]) or m.id=any($4::uuid[]))
          and (m.id=$7::uuid or ($7::uuid is null and (a.overdue>0 or a.upcoming>0 or t.urgent>0)))
        order by least(a.overdue_since,a.next_due) nulls last,m.machine_code,m.id`,
          [
            op.accountId,
            op.subject.accountWide,
            [...op.subject.branchIds],
            [...op.subject.machineIds],
            can("maintenance.read"),
            can("maintenance.tickets-read"),
            id ?? null,
          ],
        )
      ).rows;
      return id ? rows[0]! : rows;
    });
  }
  list(request: SecurityRequest) {
    return this.db.run(
      request,
      "machines",
      null,
      false,
      async (client, op) =>
        (
          await client.query(
            `select * from equipment.machines where account_id=$1
      and ($2 or branch_id=any($3::uuid[]) or id=any($4::uuid[])) order by created_at desc,id limit 200`,
            [
              op.accountId,
              op.subject.accountWide,
              [...op.subject.branchIds],
              [...op.subject.machineIds],
            ],
          )
        ).rows,
    );
  }
  detail(
    request: SecurityRequest,
    id: string,
    section?:
      | "timeline"
      | "location-history"
      | "ownership-history"
      | "schedules"
      | "status"
      | "components"
      | "frequencies",
  ) {
    return this.db.run(request, `machine:${id}`, null, false, async (client, op) => {
      const machine = await one(
        client,
        section === "status"
          ? `select m.*,
        b.data->>'name' as "branchName",b.data->>'timezone' as timezone,
        t.data->>'name' as "modelName"
        from equipment.machines m join equipment.branches b on b.id=m.branch_id
        join equipment.technical_models t on t.id=m.model_id where m.id=$1`
          : "select * from equipment.machines where id=$1",
        [id],
      );
      scope(op, machine, "machine");
      if (section === "status") {
        // Only changes to the dimension itself establish its date. A label edit does not.
        // Events from former owners never disclose their reasons to the current account.
        const stamps = (
          await client.query<{ dimension: string; changed_at: Date | null; reason: string | null }>(
            `select d.dimension,e.occurred_at as changed_at,e.reason
          from (values ('operational'),('technical'),('sanitary'),('publication')) d(dimension)
          left join lateral (
            select occurred_at,reason from equipment.events
            where resource_id=$1 and account_id=$2
              and after_data->>(d.dimension || '_status') = $3::jsonb->>(d.dimension || '_status')
              and before_data->>(d.dimension || '_status') is distinct from after_data->>(d.dimension || '_status')
            order by occurred_at desc,id desc limit 1
          ) e on true`,
            [id, op.accountId, JSON.stringify(machine)],
          )
        ).rows;
        return {
          ...machine,
          conditionDates: Object.fromEntries(
            stamps.map((stamp) => [
              stamp.dimension,
              {
                changedAt: stamp.changed_at ? new Date(stamp.changed_at).toISOString() : null,
                reason: stamp.reason,
              },
            ]),
          ),
        };
      }
      if (section === "timeline")
        return (
          await client.query(
            `select event_type,reason,occurred_at from equipment.events
        where resource_id=$1 and event_type like 'MACHINE_%' order by occurred_at,id limit 200`,
            [id],
          )
        ).rows;
      if (section === "location-history" || section === "ownership-history")
        return (
          await client.query(
            `select p.kind,p.valid_from,p.valid_to,
        case when p.kind='ownership' and p.reference_id=$3 then p.reference_id
          when p.kind='location' and exists(select 1 from equipment.branches b where b.id=p.reference_id and b.account_id=$3) then p.reference_id
          else null end as reference_id
        from equipment.machine_periods p where machine_id=$1 and kind=$2 order by valid_from`,
            [id, section === "location-history" ? "location" : "ownership", op.accountId],
          )
        ).rows;
      if (section === "components") return listMachineComponents(client, op, id);
      if (section === "frequencies") return listMachineFrequencies(client, machine);
      if (section === "schedules")
        return (
          await client.query(
            // Open activities first: a long history must never push the next date out of the limit.
            "select * from equipment.scheduled_activities where machine_id=$1 order by (status in ('pending','in_progress')) desc,due_at nulls last,id limit 500",
            [id],
          )
        ).rows;
      return machine;
    });
  }
  update(
    request: SecurityRequest,
    id: string,
    body: unknown,
    action: "metadata" | "moves" | "retire" | "operational-status" | "template",
  ) {
    const input =
      action === "metadata"
        ? machineMetadataSchema.parse(body)
        : action === "moves"
          ? moveInputSchema.parse(body)
          : action === "operational-status"
            ? operationalInputSchema.parse(body)
            : action === "template"
              ? assignTemplateSchema.parse(body)
              : transitionInputSchema.parse(body);
    const edit = action === "metadata" ? machineMetadataSchema.parse(body) : undefined;
    return this.db.run(
      request,
      `machine:${id}:${action}`,
      input,
      true,
      async (client, op) => {
        const before = await one(
          client,
          "select * from equipment.machines where id=$1 for update",
          [id],
        );
        scope(op, before, "machine", action === "template");
        expected(before, versionHeader(request));
        if (before.operational_status === "retired")
          throw new ConflictException("Retired machines cannot be changed");
        const time = (
          await client.query<{ time: string }>("select clock_timestamp()::text as time")
        ).rows[0]!.time;
        // One edit records each change with its own event, so history, audit and condition dates
        // read the same as the separate commands. The move goes last: audit captures the branch.
        const steps = edit
          ? [
              ...(edit.internalName !== undefined || edit.commercialBrand !== undefined
                ? (["metadata"] as const)
                : []),
              ...(edit.status ? (["operational-status"] as const) : []),
              ...(edit.toBranchId ? (["moves"] as const) : []),
            ]
          : [action];
        const why = input.reason ?? "Machine labels updated";
        let row = before;
        for (const step of steps) {
          const previous = row;
          if (step === "moves") {
            const target = await branch(
              client,
              op,
              (edit ?? moveInputSchema.parse(input)).toBranchId!,
            );
            if (target.account_id !== before.account_id || target.id === before.branch_id)
              throw new ConflictException("Choose another branch in this account");
            await changePeriod(client, op, id, "location", target.id, why, time);
            row = await one(
              client,
              "update equipment.machines set branch_id=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [id, target.id],
            );
          } else if (step === "template") {
            const assignment = assignTemplateSchema.parse(input);
            const template = await one(
              client,
              "select * from equipment.template_versions where id=$1 and model_id=$2 and status='published' for share",
              [assignment.templateVersionId, before.model_id],
            );
            if (template.id === before.template_id)
              throw new ConflictException("Template is already assigned");
            await changePeriod(client, op, id, "template", template.id, assignment.reason, time);
            row = await one(
              client,
              "update equipment.machines set template_id=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [id, template.id],
            );
            await client.query(
              "insert into equipment.schedule_jobs(machine_id,template_id,effective_at) values($1,$2,$3)",
              [id, template.id, time],
            );
          } else if (step === "metadata") {
            row = await one(
              client,
              "update equipment.machines set data=data || $2::jsonb,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [
                id,
                JSON.stringify({
                  internalName: edit?.internalName,
                  commercialBrand: edit?.commercialBrand,
                }),
              ],
            );
          } else {
            row = await one(
              client,
              "update equipment.machines set operational_status=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [id, "status" in input ? input.status : "retired"],
            );
            if (step === "retire") {
              await client.query(
                "update equipment.scheduled_activities set status='cancelled' where machine_id=$1 and status='pending'",
                [id],
              );
              await client.query(
                "update equipment.transfers set status='cancelled',row_version=row_version+1 where machine_id=$1 and status in ('pending','approved')",
                [id],
              );
            }
          }
          await audit(
            client,
            op,
            row,
            `MACHINE_${step.toUpperCase().replaceAll("-", "_")}`,
            step === "metadata" ? "Machine labels updated" : why,
            previous,
          );
        }
        return row;
      },
      action === "template",
      Boolean(edit?.toBranchId),
    );
  }
}
