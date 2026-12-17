/** F7 read contract owned by the database package; never expose the mutable equipment tables. */
export const MAINTENANCE_READ_VIEW = "maintenance.scheduled_activity_read";
/** F7-03 equipment-owned contracts. Commands may only change assignee/status, never definitions. */
export const WORK_ORDER_ACTIVITY_COMMAND = "maintenance.work_order_activity_command";
export const WORK_ORDER_MACHINE_READ = "maintenance.work_order_machine_read";
/** Order reads use the order's own scope, even if the machine has since moved.
 * Alias w. Parameters 1–4 are account, account-wide access, branches and machines. */
export const WORK_ORDER_SCOPE_SQL =
  "w.account_id=$1 and ($2::boolean or w.branch_id=any($3::uuid[]) or w.machine_id=any($4::uuid[]))";
