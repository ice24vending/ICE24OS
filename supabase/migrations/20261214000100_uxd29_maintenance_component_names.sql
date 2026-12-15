-- UXD-29: additive read projection; no activity or component is rewritten.
-- Deploy before the API. Rollback API first; leaving this nullable column is safe.
create or replace view maintenance.scheduled_activity_read as
select a.id,m.account_id,m.branch_id,m.id as machine_id,m.machine_code,
  coalesce(m.data->>'internalName',m.data->>'name',m.machine_code) as machine_name,
  coalesce(b.data->>'name','Sucursal') as branch_name,
  coalesce(nullif(b.data->>'timezone',''),'America/Mexico_City') as timezone,
  a.activity_code,coalesce(a.definition->>'name',a.activity_code) as name,
  a.status,a.due_at,a.alert_at,a.assignee_id,a.row_version,
  coalesce(a.definition->>'criticality','normal') as criticality,
  nullif(u.display_name,'') as assignee_name,
  -- Only activities born from a component keep it; a previous owner's component stays private.
  nullif(c.data->>'name','') as component_name
from equipment.scheduled_activities a
join equipment.machines m on m.id=a.machine_id
join equipment.branches b on b.id=m.branch_id and b.account_id=m.account_id
left join equipment.catalog_entries c on c.id=a.component_catalog_id
  and (c.scope='OFFICIAL' or c.account_id=m.account_id)
left join identity.users u on u.id=a.assignee_id and u.status='ACTIVE'
  and exists(select 1 from identity.account_memberships membership
    where membership.user_id=u.id and membership.account_id=m.account_id
      and membership.status='ACTIVE' and membership.valid_from<=now()
      and (membership.valid_to is null or membership.valid_to>now()))
where coalesce(a.definition->>'category','maintenance')='maintenance';
revoke all on maintenance.scheduled_activity_read from public,anon,authenticated;
grant select on maintenance.scheduled_activity_read to service_role;
