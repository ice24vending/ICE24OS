import { authorize, type AuthorizationSubject } from "@ice24/authorization";
import {
  accountDetailsSchema,
  assignableRoleCodeSchema,
  BRANCH_OVERVIEW_PAGE_SIZE,
  branchInputSchema,
  branchUpdateSchema,
  type BranchOverview,
  type BranchMachine,
  transitionInputSchema,
  type EquipmentConfigurationAccess,
} from "@ice24/contracts";
import { ConflictException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type { SecurityRequest } from "../../common/security/security-request.js";
import {
  ACCOUNT_FREQUENCIES_PERMISSION,
  MACHINE_COMPONENTS_PERMISSION,
  MACHINE_FREQUENCIES_PERMISSION,
  EquipmentDatabase,
  audit,
  expected,
  one,
  scope,
  versionHeader,
  type RecordRow,
} from "./equipment.database.js";
import { mapModuleConfiguration, type ModuleConfigurationRow } from "../identity/identity.store.js";
import { delegableRoles } from "./members.store.js";

/**
 * RA-01-D2 for the UI (TASK-F4-22): which component and frequency controls the viewer sees.
 * Evaluated with the same `authorize()` and permissions the writes use, as READ so the account
 * access mode does not hide them (the read-only banner explains that case). The API re-checks
 * every write; this only avoids showing controls that would always be rejected.
 */
export function configurationAccess(subject: AuthorizationSubject): EquipmentConfigurationAccess {
  const can = (permission: string, branchId?: string) =>
    authorize(subject, {
      accountId: subject.membershipAccountId,
      permission,
      classification: "CONFIDENTIAL",
      operation: "READ",
      ...(branchId ? { branchId } : {}),
    }).allowed;
  const machine = (branchId?: string) =>
    can(MACHINE_COMPONENTS_PERMISSION, branchId) && can(MACHINE_FREQUENCIES_PERMISSION, branchId);
  const accountFrequencies = subject.accountWide && can(ACCOUNT_FREQUENCIES_PERMISSION);
  return {
    accountCatalog: subject.accountWide && can("equipment.catalog-manage"),
    // The Operator (branch administrator) never sees the account configuration; other
    // account-wide roles consult it.
    accountFrequencies: accountFrequencies
      ? "edit"
      : subject.accountWide && !can(MACHINE_FREQUENCIES_PERMISSION)
        ? "read"
        : "hidden",
    machineBranches:
      subject.accountWide && machine()
        ? "ALL"
        : [...subject.branchIds].filter((branchId) => machine(branchId)).sort(),
  };
}

@Injectable()
export class AccountsStore {
  constructor(@Inject(EquipmentDatabase) private readonly db: EquipmentDatabase) {}
  workspace(request: SecurityRequest) {
    return this.db.run(request, "workspace", null, false, async (client, op) => ({
      demo: (
        await client.query<{ demo: { isDemo: boolean; demoExpiresAt: string | null } }>(
          "select subscriptions.demo_context($1) as demo",
          [op.accountId],
        )
      ).rows[0]!.demo,
      accountId: op.accountId,
      contextId: op.contextId,
      canAdmin: op.admin,
      canManage:
        op.subject.accountAccessMode === "ACTIVE" &&
        op.subject.permissions.some((p) => p.code === "equipment.manage" && p.effect === "ALLOW") &&
        !op.subject.permissions.some((p) => p.code === "equipment.manage" && p.effect === "DENY"),
      hasMfa: op.subject.assuranceLevel === "aal2",
      accessMode: op.subject.accountAccessMode,
      accountWide: op.subject.accountWide,
      configuration: configurationAccess(op.subject),
      // UXD-09: roles this context may invite or assign, by the rule the writes apply.
      assignableRoles:
        op.subject.accountWide &&
        authorize(op.subject, {
          accountId: op.accountId,
          permission: "identity.membership-manage",
          classification: "RESTRICTED",
          operation: "READ",
        }).allowed
          ? await delegableRoles(client, op, assignableRoleCodeSchema.options)
          : [],
    }));
  }
  /**
   * UXD-08: functional modules of the active context's account, read-only. The context decides
   * the account (no id is accepted), with the read gate and account-wide reach of «Mi cuenta».
   */
  modules(request: SecurityRequest) {
    return this.db.run(request, "account-modules", null, false, async (client, op) => {
      if (!op.subject.accountWide) throw new ForbiddenException("Account-wide access required");
      const row = await one(
        client,
        "select id, disabled_modules, row_version from identity.accounts where id=$1",
        [op.accountId],
      );
      return mapModuleConfiguration(row as unknown as ModuleConfigurationRow);
    });
  }
  account(request: SecurityRequest, id: string, body?: unknown, admin = false) {
    const input = body === undefined ? undefined : accountDetailsSchema.parse(body);
    return this.db.run(
      request,
      `account:${id}`,
      input,
      input !== undefined,
      async (client, op) => {
        const before = await one(
          client,
          "select *,id as account_id from identity.accounts where id=$1 for update",
          [id],
        );
        scope(op, before, "account", admin);
        if (!input) return before;
        expected(before, versionHeader(request));
        const row = await one(
          client,
          "update identity.accounts set name=$2,details=$3,row_version=row_version+1,updated_at=now() where id=$1 returning *,id as account_id",
          [id, input.displayName, JSON.stringify(input)],
        );
        await audit(client, op, row, "ACCOUNT_UPDATED", "Account details updated", before);
        return row;
      },
      admin,
    );
  }
  access(request: SecurityRequest, id: string, body: unknown, mode: "ACTIVE" | "READ_ONLY") {
    const input = transitionInputSchema.parse(body);
    return this.db.run(
      request,
      `access:${id}:${mode}`,
      input,
      true,
      async (client, op) => {
        const before = await one(
          client,
          "select *,id as account_id from identity.accounts where id=$1 for update",
          [id],
        );
        expected(before, versionHeader(request));
        const row = await one(
          client,
          "update identity.accounts set access_mode=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *,id as account_id",
          [id, mode],
        );
        await audit(client, op, row, "ACCOUNT_ACCESS_CHANGED", input.reason, before);
        return row;
      },
      true,
    );
  }
  branches(request: SecurityRequest, body?: unknown) {
    const input = body === undefined ? undefined : branchInputSchema.parse(body);
    return this.db.run(request, "branches", input, !!input, async (client, op) => {
      if (!input)
        return (
          await client.query<RecordRow>(
            "select * from equipment.branches where account_id=$1 and ($2 or id=any($3::uuid[])) order by created_at,id limit 200",
            [op.accountId, op.subject.accountWide, [...op.subject.branchIds]],
          )
        ).rows;
      scope(op, { account_id: op.accountId } as RecordRow, "account");
      const row = await one(
        client,
        "insert into equipment.branches(account_id,data) values($1,$2) returning *",
        [op.accountId, JSON.stringify(input)],
      );
      await audit(client, op, row, "BRANCH_CREATED", "Branch created");
      return row;
    });
  }
  /** Same equipment.read gate and branch scope as branches(); no membership data escapes. */
  branchOverview(request: SecurityRequest, id?: string, cursor?: string) {
    return this.db.run(request, "branch-overview", null, false, async (client, op) => {
      if (id || cursor)
        scope(
          op,
          await one(client, "select id,account_id from equipment.branches where id=$1", [
            id ?? cursor,
          ]),
          "branch",
        );
      // GET account-users uses equipment.read plus account-wide scope (see members below).
      const names = op.subject.accountWide;
      const rows = (
        await client.query<BranchOverview>(
          `
        select b.id,b.account_id,b.row_version,b.status,b.data,
          coalesce((select jsonb_object_agg(c.operational_status,c.total) from
            (select m.operational_status,count(*)::int as total from equipment.machines m
             where m.account_id=b.account_id and m.branch_id=b.id and m.operational_status<>'retired'
             group by m.operational_status) c),'{}'::jsonb) as "machineCounts",
          coalesce((select case when $4 then string_agg(distinct u.display_name, ', ' order by u.display_name)
            else 'Asignado' end from identity.account_memberships am
            join identity.users u on u.id=am.user_id and u.status='ACTIVE'
            join authz.membership_roles mr on mr.membership_id=am.id
            join authz.roles r on r.id=mr.role_id and r.code='OP'
            join authz.user_scopes s on s.membership_id=am.id and s.scope_type='BRANCH' and s.branch_id=b.id
            where am.account_id=b.account_id and am.status='ACTIVE'
              and am.valid_from<=now() and (am.valid_to is null or am.valid_to>now())
              and mr.valid_from<=now() and (mr.valid_to is null or mr.valid_to>now())
              and s.valid_from<=now() and (s.valid_to is null or s.valid_to>now())
            having count(*)>0),'Sin responsable asignado') as responsible
        from equipment.branches b where b.account_id=$1 and ($2 or b.id=any($3::uuid[]))
          and ($5::uuid is null or b.id=$5)
          and ($6::uuid is null or (b.created_at,b.id) >
            (select created_at,id from equipment.branches where account_id=$1 and id=$6))
          order by b.created_at,b.id limit $7`,
          [
            op.accountId,
            op.subject.accountWide,
            [...op.subject.branchIds],
            names,
            id ?? null,
            cursor ?? null,
            BRANCH_OVERVIEW_PAGE_SIZE,
          ],
        )
      ).rows;
      if (!id) return rows;
      const machines = (
        await client.query<BranchMachine>(
          "select id,machine_code,coalesce(data->>'internalName',machine_code) as internal_name,operational_status from equipment.machines where account_id=$1 and branch_id=$2 and operational_status<>'retired' order by machine_code,id",
          [op.accountId, id],
        )
      ).rows;
      return { branch: rows[0]!, machines };
    });
  }
  branch(request: SecurityRequest, id: string, body?: unknown, action?: "archive" | "restore") {
    const input =
      body === undefined
        ? undefined
        : action
          ? transitionInputSchema.parse(body)
          : branchUpdateSchema.parse(body);
    return this.db.run(
      request,
      `branch:${id}:${action ?? "update"}`,
      input,
      !!input,
      async (client, op) => {
        const before = await one(
          client,
          "select * from equipment.branches where id=$1 for update",
          [id],
        );
        scope(op, before, "branch");
        if (!input) return before;
        expected(before, versionHeader(request));
        if (action === "archive") {
          const active = await client.query(
            "select 1 from equipment.machines where branch_id=$1 and operational_status<>'retired' union all select 1 from equipment.requests where branch_id=$1 and status not in ('active','rejected')",
            [id],
          );
          if (active.rowCount)
            throw new ConflictException(
              "Move or retire machines and finish requests before archiving",
            );
        }
        const row = action
          ? await one(
              client,
              "update equipment.branches set status=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [id, action === "archive" ? "archived" : "active"],
            )
          : await one(
              client,
              "update equipment.branches set data=$2,row_version=row_version+1,updated_at=now() where id=$1 returning *",
              [id, JSON.stringify(branchInputSchema.parse({ ...before.data, ...input }))],
            );
        await audit(
          client,
          op,
          row,
          "BRANCH_UPDATED",
          "reason" in input ? input.reason : "Branch details updated",
          before,
        );
        return row;
      },
    );
  }
  dashboard(request: SecurityRequest, accounts = false) {
    return this.db.run(
      request,
      "admin-dashboard",
      null,
      false,
      async (client) => {
        if (accounts)
          return (
            await client.query(
              "select id,name,account_type,access_mode,row_version from identity.accounts order by created_at desc limit 200",
            )
          ).rows;
        return (
          await client.query(`select (select count(*) from identity.accounts) as accounts,
        (select count(*) from equipment.requests where status in ('submitted','in_review','information_required')) as pending_requests,
        (select count(*) from equipment.machines) as machines,
        (select count(*) from equipment.template_versions where status='draft') as draft_templates,
        (select count(*) from equipment.schedule_jobs where status='failed') as failed_jobs`)
        ).rows[0];
      },
      true,
    );
  }
}
