import { randomUUID } from "node:crypto";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthorizationSubject } from "@ice24/authorization";
import { maintenanceQuerySchema } from "@ice24/contracts";
import { maintenanceDueMatches, maintenancePeriodMatches } from "@ice24/domain";
import {
  MaintenanceStore,
  maintenanceWhere,
  maintenanceStateSql,
} from "../../apps/api/src/modules/maintenance/scheduling/scheduling.store.js";

describe("UXD-16 PostgreSQL periods and scope", () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  const account = randomUUID(),
    branch = randomUUID(),
    machine = randomUUID(),
    otherMachine = randomUUID(),
    person = randomUUID();
  const subject: AuthorizationSubject = {
    userId: person,
    membershipId: randomUUID(),
    membershipAccountId: account,
    membershipStatus: "ACTIVE",
    contextActive: true,
    accountAccessMode: "ACTIVE",
    assuranceLevel: "aal2",
    permissions: [],
    accountWide: false,
    branchIds: new Set(),
    machineIds: new Set([machine]),
  };
  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:17-alpine").start();
    pool = new Pool({ connectionString: container.getConnectionUri() });
    await pool.query(
      `create table activities(id uuid, account_id uuid, branch_id uuid, machine_id uuid, status text, criticality text, due_at timestamptz, alert_at timestamptz, timezone text, assignee_id uuid)`,
    );
    await pool.query(`create schema if not exists maintenance;
      create or replace view maintenance.scheduled_activity_read as select *,
        'ICE24-0001'::text as machine_code,'Máquina'::text as machine_name,'Centro'::text as branch_name,
        'MNT'::text as activity_code,
        case when status='completed' then 'Cambiar filtro' else 'Limpiar condensador' end as name,
        case when status='in_progress' then 'Compresor' end as component_name,
        null::text as assignee_name,1 as row_version from activities`);
    await pool.query(`create table maintenance.work_orders(
      id uuid primary key, folio text, account_id uuid, branch_id uuid, machine_id uuid, activity_id uuid unique)`);
  });
  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  it.each([
    ["2026-03-01T07:30:00.000Z", "America/New_York"],
    ["2026-03-07T17:00:00.000Z", "America/New_York"],
    ["2026-10-25T05:30:00.000Z", "America/New_York"],
    ["2026-11-01T05:30:00.000Z", "America/Mexico_City"],
  ])(
    "matches civil-date semantics at %s in %s without OR escaping authorization",
    async (instant, timezone) => {
      await pool.query("truncate activities");
      const now = new Date(instant);
      // Includes exact boundaries, historical terminal states, future terminal states, and undated work.
      const rows = [-40, -2, 0, 0.01, 1, 6.99, 7, 7.01, 29.99, 30, 30.01, 40].flatMap((days) =>
        ["pending", "completed", "cancelled", "in_progress"].map((status) => ({
          id: randomUUID(),
          status,
          dueAt: new Date(now.getTime() + days * 86400000).toISOString(),
          criticality: days === -40 ? "critical" : "normal",
        })),
      );
      for (const row of rows)
        await pool.query("insert into activities values($1,$2,$3,$4,$5,$6,$7,null,$8,$9)", [
          row.id,
          account,
          branch,
          machine,
          row.status,
          row.criticality,
          row.dueAt,
          timezone,
          person,
        ]);
      await pool.query(
        "insert into activities values($1,$2,$3,$4,'pending','critical',now()-interval '100 years',null,$5,$6),($7,$8,$3,$9,'pending','critical',now()-interval '100 years',null,$5,$6)",
        [
          randomUUID(),
          account,
          branch,
          otherMachine,
          timezone,
          person,
          randomUUID(),
          randomUUID(),
          machine,
        ],
      );
      const freeze = (sql: string) => sql.replaceAll("now()", `'${instant}'::timestamptz`);
      const projected = (
        await pool.query(
          `select id,${freeze(maintenanceStateSql)} as state from activities where machine_id=$1 and account_id=$2`,
          [machine, account],
        )
      ).rows as { id: string; state: string }[];
      for (const period of [
        undefined,
        "today",
        "next7days",
        "next30days",
        "month",
        "custom",
      ] as const) {
        for (const state of [undefined, "overdue", "critical", "completed", "cancelled"] as const) {
          const query = maintenanceQuerySchema.parse({
            period,
            state,
            ...(period === "custom"
              ? { from: instant.slice(0, 10), to: instant.slice(0, 10) }
              : {}),
          });
          const where = maintenanceWhere(subject, query);
          const actual = (
            await pool.query(
              `select id from activities where ${freeze(where.sql)} order by id`,
              where.values,
            )
          ).rows.map((row: { id: string }) => row.id);
          const expected = rows
            .filter((row) => {
              const current = projected.find((item) => item.id === row.id)!.state;
              return (
                (!state || state === current) &&
                maintenancePeriodMatches({ ...row, state: current, timezone }, query, now)
              );
            })
            .map((row) => row.id)
            .sort();
          expect(actual, `${period ?? "all"}/${state ?? "all"}`).toEqual(expected);
        }
      }
      // UXD-22: «Próxima» needs a configured notice; without one no window is invented.
      expect(projected.some((row) => row.state === "upcoming")).toBe(false);
      await pool.query(
        "update activities set alert_at=due_at-interval '3 days' where criticality='normal' and machine_id=$1",
        [machine],
      );
      const noticed = rows.map((row) => ({
        ...row,
        state: row.status === "pending" ? "scheduled" : row.status,
        alertAt:
          row.criticality === "normal"
            ? new Date(Date.parse(row.dueAt) - 3 * 86400000).toISOString()
            : null,
      }));
      for (const due of ["overdue", "upcoming", "unassigned"] as const) {
        const where = maintenanceWhere(subject, maintenanceQuerySchema.parse({ due }));
        expect(
          (
            await pool.query(
              `select id from activities where ${freeze(where.sql)} order by id`,
              where.values,
            )
          ).rows.map((row: { id: string }) => row.id),
          due,
        ).toEqual(
          noticed
            .filter((row) => maintenanceDueMatches({ ...row, assigneeId: person }, due, now))
            .map((row) => row.id)
            .sort(),
        );
      }
      for (const filter of [
        { branchId: randomUUID() },
        { machineId: otherMachine },
        { assigneeId: "unassigned" },
        { assigneeId: randomUUID() },
      ]) {
        const where = maintenanceWhere(
          subject,
          maintenanceQuerySchema.parse({ ...filter, period: "next7days" }),
        );
        expect(
          (await pool.query(`select id from activities where ${freeze(where.sql)}`, where.values))
            .rows,
        ).toEqual([]);
      }
    },
  );

  it("reveals only readable linked orders and includes critical overdue work across a single branch", async () => {
    await pool.query("truncate activities");
    const otherBranch = randomUUID();
    const linked = randomUUID(),
      unlinked = randomUUID(),
      moved = randomUUID(),
      foreign = randomUUID(),
      hidden = randomUUID();
    for (const id of [linked, unlinked, moved, foreign, hidden]) {
      await pool.query(
        `insert into activities values($1,$2,$3,$4,'pending',$5,now()-interval '1 day',null,'America/Mexico_City',null)`,
        [
          id,
          account,
          id === hidden ? otherBranch : branch,
          machine,
          id === linked ? "critical" : "normal",
        ],
      );
    }
    const orderId = randomUUID();
    for (const id of [linked, moved, foreign, hidden]) {
      await pool.query("insert into maintenance.work_orders values($1,$2,$3,$4,$5,$6)", [
        id === linked ? orderId : randomUUID(),
        id === linked ? "OT-000001" : "OT-000002",
        id === foreign ? randomUUID() : account,
        id === moved ? otherBranch : branch,
        machine,
        id,
      ]);
    }
    process.env.DATABASE_URL = container.getConnectionUri();
    const store = new MaintenanceStore();
    const request = (orders: boolean) =>
      ({
        headers: {},
        authorizationSubject: {
          ...subject,
          branchIds: new Set([branch]),
          machineIds: new Set(),
          permissions: ["maintenance.read", ...(orders ? ["maintenance.orders-read"] : [])].map(
            (code) => ({ code, effect: "ALLOW", classification: "CONFIDENTIAL" }),
          ),
        },
      }) as never;
    try {
      const result = await store.list(request(true), { due: "overdue" });
      expect(result.totals?.overdue).toBe(4);
      expect(result.items).toHaveLength(4);
      expect(result.items.find((a) => a.id === linked)).toMatchObject({
        state: "critical",
        workOrder: { id: orderId, folio: "OT-000001" },
      });
      for (const id of [unlinked, moved, foreign]) {
        const item = result.items.find((a) => a.id === id);
        expect(item).toBeDefined();
        expect(item).not.toHaveProperty("workOrder");
      }
      const denied = await store.list(request(false), {});
      expect(denied.items).toHaveLength(4);
      for (const item of denied.items) expect(item).not.toHaveProperty("workOrder");
      expect((await store.list(request(true), { cursor: hidden })).items).toEqual([]);
      const first = await store.list(request(true), { limit: 1 });
      const rest = await store.list(request(true), { cursor: first.nextCursor });
      expect([...first.items, ...rest.items]).toEqual(result.items);
    } finally {
      await store.onModuleDestroy();
    }
  });

  it("pages open work by date, then closed work, with totals that match their lists", async () => {
    await pool.query("truncate activities");

    const add = async (status: string, due: string | null, assignee: string | null = null) => {
      const id = randomUUID();
      await pool.query(
        `insert into activities values($1,$2,$3,$4,$5,'normal',now()+$6::interval,now()-interval '30 days','America/Mexico_City',$7)`,
        [id, account, branch, machine, status, due, assignee],
      );
      return id;
    };
    const closed = await add("completed", "-90 days");
    const undated = await add("pending", null);
    const soon = await add("pending", "2 days");
    const late = await add("pending", "-5 days");
    const working = await add("in_progress", "-1 day", person);
    process.env.DATABASE_URL = container.getConnectionUri();
    const store = new MaintenanceStore();
    try {
      const request = {
        headers: {},
        authorizationSubject: {
          ...subject,
          permissions: [
            { code: "maintenance.read", effect: "ALLOW", classification: "CONFIDENTIAL" },
          ],
        },
      } as never;
      const ids: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await store.list(request, { limit: 2, cursor });
        ids.push(...page.items.map((item) => item.id));
        cursor = page.nextCursor ?? undefined;
        expect(page.totals).toEqual({ overdue: 2, upcoming: 1, inProgress: 1, unassigned: 3 });
        expect(page.activities).toEqual(["Cambiar filtro", "Compresor", "Limpiar condensador"]);
      } while (cursor);
      expect(ids).toEqual([late, working, soon, undated, closed]);
      const list = async (query: object) => (await store.list(request, query)).items.length;
      expect(await list({ due: "overdue" })).toBe(2);
      expect(await list({ due: "upcoming" })).toBe(1);
      expect(await list({ state: "in_progress" })).toBe(1);
      expect(await list({ due: "unassigned" })).toBe(3);
      expect(await list({ activity: "Cambiar filtro" })).toBe(1);
      expect(await list({ activity: "Compresor" })).toBe(1);
    } finally {
      await store.onModuleDestroy();
    }
  });
});
