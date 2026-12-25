-- UXD-36B. Expected duration: seconds for the empty ledger and nullable column (no backfill).
-- The partial execution index scans existing closures/corrections. Schedule for low write traffic.
-- Roll back web and API first. Before first use the table, index and column can be dropped.
-- Once used retain all movements and timestamps as technical history and fix forward.
alter table maintenance.work_order_executions add column executed_at timestamptz;
create index executions_latest_closed on maintenance.work_order_executions(account_id, order_id, version desc)
  where kind in ('closure','correction');

create table maintenance.component_installation_movements (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  branch_id uuid not null,
  machine_id uuid not null references equipment.machines(id),
  order_id uuid not null,
  revision_id uuid not null,
  line_number smallint not null check (line_number between 1 and 100),
  component_catalog_id uuid not null references equipment.catalog_entries(id),
  lot text not null check (length(lot) <= 160),
  installed_on date not null,
  kind text not null check (kind in ('install','reverse')),
  action text not null,
  actor_id uuid not null references identity.users(id),
  created_at timestamptz not null default clock_timestamp(),
  previous_config_id uuid references equipment.machine_component_configs(id),
  result_config_id uuid not null references equipment.machine_component_configs(id),
  -- The active installation represented by this configuration after a reversal.
  -- Null for manual configurations and the baseline before the first installation.
  restored_from_id uuid references equipment.machine_component_configs(id),
  check ((kind='install' and action='review' and restored_from_id is null)
    or (kind='reverse' and action in ('correct','cancel','reopen'))),
  foreign key (order_id,account_id) references maintenance.work_orders(id,account_id),
  foreign key (revision_id,account_id) references maintenance.work_order_executions(id,account_id),
  foreign key (branch_id,account_id) references equipment.branches(id,account_id),
  unique (order_id,revision_id,line_number,kind)
);
create index installation_history on maintenance.component_installation_movements
  (account_id,machine_id,component_catalog_id,created_at desc);
create index installation_branch on maintenance.component_installation_movements
  (account_id,branch_id,installed_on desc);
create index installation_config on maintenance.component_installation_movements
  (account_id,result_config_id) where previous_config_id is distinct from result_config_id;

alter table maintenance.component_installation_movements enable row level security;
revoke all on maintenance.component_installation_movements from public,anon,authenticated;
grant select,insert on maintenance.component_installation_movements to service_role;
create trigger installation_append_only before update or delete on maintenance.component_installation_movements
  for each row execute function audit.reject_event_mutation();
create trigger installation_no_truncate before truncate on maintenance.component_installation_movements
  for each statement execute function audit.reject_event_mutation();
