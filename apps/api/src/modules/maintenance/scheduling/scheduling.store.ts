import { authorize, type AuthorizationSubject } from "@ice24/authorization";
import {
  maintenanceQuerySchema,
  maintenancePageSchema,
  maintenanceSummarySchema,
  type MaintenanceQuery,
} from "@ice24/contracts";
import { MAINTENANCE_READ_VIEW, WORK_ORDER_SCOPE_SQL } from "@ice24/database";
import { ForbiddenException, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool } from "pg";
import type { SecurityRequest } from "../../../common/security/security-request.js";

/**
 * F7-D05, revised by UXD-22 (5e.7): «Próxima» only from the configured notice (`alert_at`); without
 * one there is no invented window. Time-derived states are projections; no job rewrites rows.
 */
export const maintenanceStateSql = `case when status<>'pending' then status
  when due_at<=now() and criticality='critical' then 'critical'
  when due_at<=now() then 'overdue'
  when alert_at<=now() then 'upcoming'
  else 'scheduled' end`;
/** Open work by due date, including what is already in progress. Shared by list and totals. */
export const maintenanceDueSql = {
  overdue: "(status in ('pending','in_progress') and due_at<=now())",
  upcoming: "(status in ('pending','in_progress') and due_at>now() and alert_at<=now())",
  unassigned: "(status in ('pending','in_progress') and assignee_id is null)",
} as const;

/** Open work first and by due date; usage-based work, without a date, goes after the dated one. */
const URGENCY = "(status in ('completed','cancelled')),coalesce(due_at,'infinity'),id";

export function maintenanceWhere(subject: AuthorizationSubject, query: MaintenanceQuery) {
  const values: unknown[] = [
    subject.membershipAccountId,
    subject.accountWide,
    [...subject.branchIds],
    [...subject.machineIds],
  ];
  const clauses = [
    "account_id=$1::uuid",
    "($2::boolean or branch_id=any($3::uuid[]) or machine_id=any($4::uuid[]))",
  ];
  const bind = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  if (query.state) clauses.push(`(${maintenanceStateSql})=${bind(query.state)}`);
  if (query.due) clauses.push(maintenanceDueSql[query.due]);
  if (query.branchId) clauses.push(`branch_id=${bind(query.branchId)}::uuid`);
  if (query.machineId) clauses.push(`machine_id=${bind(query.machineId)}::uuid`);
  if (query.assigneeId)
    clauses.push(
      query.assigneeId === "unassigned"
        ? "assignee_id is null"
        : `assignee_id=${bind(query.assigneeId)}::uuid`,
    );
  if (query.activity) {
    const value = bind(query.activity);
    clauses.push(`(name=${value} or component_name=${value})`);
  }
  if (query.period) {
    const localDue = "(due_at at time zone timezone)";
    const localNow = "(now() at time zone timezone)";
    const range =
      query.period === "custom"
        ? `${localDue}::date between ${bind(query.from)}::date and ${bind(query.to)}::date`
        : query.period === "today"
          ? `${localDue}::date=${localNow}::date`
          : query.period === "month"
            ? `date_trunc('month',${localDue})=date_trunc('month',${localNow})`
            : `due_at>now() and ${localDue}<=${localNow}+interval '${query.period === "next7days" ? 7 : 30} days'`;
    clauses.push(
      query.period === "custom"
        ? `(${range})`
        : `((${range}) or (status='pending' and due_at<=now()))`,
    );
  }
  return { values, sql: clauses.join(" and ") };
}

@Injectable()
export class MaintenanceStore implements OnModuleDestroy {
  readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  async onModuleDestroy() {
    await this.pool.end();
  }
  private subject(request: SecurityRequest) {
    const subject = request.authorizationSubject;
    if (
      !subject ||
      !authorize(subject, {
        accountId: subject.membershipAccountId,
        permission: "maintenance.read",
        classification: "CONFIDENTIAL",
        operation: "READ",
      }).allowed
    )
      throw new ForbiddenException();
    return subject;
  }
  async list(request: SecurityRequest, input: unknown) {
    const subject = this.subject(request);
    const query = maintenanceQuerySchema.parse(input);
    const where = maintenanceWhere(subject, query);
    const scope = maintenanceWhere(subject, { limit: query.limit });
    const canReadOrders = authorize(subject, {
      accountId: subject.membershipAccountId,
      permission: "maintenance.orders-read",
      classification: "CONFIDENTIAL",
      operation: "READ",
    }).allowed;
    // activity_id is unique. The order keeps its original branch on machine transfers.
    const linkedOrders = canReadOrders
      ? `left join (
          select w.activity_id as origin_id, w.machine_id as origin_machine,
            jsonb_build_object('id',w.id,'folio',w.folio) as "workOrder"
          from maintenance.work_orders w where ${WORK_ORDER_SCOPE_SQL}
        ) linked on linked.origin_id=a.id and linked.origin_machine=a.machine_id`
      : "";
    if (query.cursor) {
      where.values.push(query.cursor);
      // The cursor stays an id: its position is read from the same account-scoped row.
      where.sql += ` and (${URGENCY})>(select ${URGENCY} from ${MAINTENANCE_READ_VIEW}
        where ${scope.sql} and id=$${where.values.length}::uuid)`;
    }
    where.values.push(query.limit + 1);
    const rows = (
      await this.pool.query(
        `select id,machine_id as "machineId",branch_id as "branchId",machine_code as "machineCode",
      machine_name as "machineName",branch_name as "branchName",activity_code as "activityCode",name,component_name as "componentName",criticality,
      (${maintenanceStateSql}) as state,timezone,assignee_id as "assigneeId",assignee_name as "assigneeName",row_version as "rowVersion",
      to_char(due_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "dueAt",
      to_char(alert_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "alertAt"
      ${canReadOrders ? ',linked."workOrder"' : ""}
      from ${MAINTENANCE_READ_VIEW} a ${linkedOrders}
      where ${where.sql} order by ${URGENCY} limit $${where.values.length}`,
        where.values,
      )
    ).rows;
    // Only people already referenced by readable activities. No user-directory permission,
    // no truncation to this page, and no filter-dependent disappearance of the selected name.
    const assignees = (
      await this.pool.query(
        `select distinct assignee_id as id,assignee_name as name from ${MAINTENANCE_READ_VIEW}
       where ${scope.sql} and assignee_id is not null order by name nulls last,id`,
        scope.values,
      )
    ).rows;
    const activities = (
      await this.pool.query<{ name: string }>(
        `select distinct v.name from (select name,component_name from ${MAINTENANCE_READ_VIEW}
          where ${scope.sql}) a cross join lateral (values (a.name),(a.component_name)) v(name)
         where v.name is not null order by v.name`,
        scope.values,
      )
    ).rows.map((row) => row.name);
    const place = maintenanceWhere(subject, {
      limit: query.limit,
      branchId: query.branchId,
      machineId: query.machineId,
    });
    const totals = (
      await this.pool.query(
        `select count(*) filter (where ${maintenanceDueSql.overdue})::int as overdue,
          count(*) filter (where ${maintenanceDueSql.upcoming})::int as upcoming,
          count(*) filter (where status='in_progress')::int as "inProgress",
          count(*) filter (where ${maintenanceDueSql.unassigned})::int as unassigned
         from ${MAINTENANCE_READ_VIEW} where ${place.sql}`,
        place.values,
      )
    ).rows[0];
    const items = rows
      .slice(0, query.limit)
      .map(({ workOrder, ...activity }) => (workOrder ? { ...activity, workOrder } : activity));
    return maintenancePageSchema.parse({
      activities,
      totals,
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)?.id : null,
      assignees,
    });
  }
  async summary(request: SecurityRequest, input: unknown) {
    const subject = this.subject(request);
    const query = maintenanceQuerySchema.parse(input);
    const where = maintenanceWhere(subject, {
      ...query,
      period: undefined,
      state: undefined,
      due: undefined,
    });
    // The KPI is a future pending count; list periods also include overdue work and in-range history.
    where.sql +=
      " and status='pending' and due_at>now() and (due_at at time zone timezone)<=(now() at time zone timezone)+interval '7 days'";
    const result = await this.pool.query<{ upcoming: string; asOf: Date }>(
      `select count(*) as upcoming,now() as "asOf" from ${MAINTENANCE_READ_VIEW} where ${where.sql}`,
      where.values,
    );
    return maintenanceSummarySchema.parse({
      upcoming: Number(result.rows[0]!.upcoming),
      asOf: result.rows[0]!.asOf.toISOString(),
    });
  }
}
