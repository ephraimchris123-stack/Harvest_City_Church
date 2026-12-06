-- READ-ONLY: identify tenant/branch ownership columns and relationships.
select table_name,
       bool_or(column_name in ('organization_id','org_id')) as has_org_column,
       bool_or(column_name='branch_id') as has_branch_column,
       string_agg(column_name || ':' || data_type, ', ' order by ordinal_position) as ownership_columns
from information_schema.columns
where table_schema='public'
  and column_name in ('organization_id','org_id','branch_id')
group by table_name
order by table_name;

select tc.table_name, tc.constraint_name, kcu.column_name,
       ccu.table_name as referenced_table, ccu.column_name as referenced_column
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu
  on tc.constraint_schema=kcu.constraint_schema and tc.constraint_name=kcu.constraint_name
join information_schema.constraint_column_usage ccu
  on ccu.constraint_schema=tc.constraint_schema and ccu.constraint_name=tc.constraint_name
where tc.constraint_schema='public' and tc.constraint_type='FOREIGN KEY'
  and (tc.table_name in ('organizations','branches','user_profiles','user_role_assignments','branch_user_access')
       or ccu.table_name in ('organizations','branches','user_profiles'))
order by tc.table_name, tc.constraint_name, kcu.ordinal_position;

-- Identify views that may derive tenant context or expose cross-tenant aggregates.
select schemaname, viewname, definition
from pg_views where schemaname='public'
  and (definition ilike '%organization%' or definition ilike '%org_id%' or definition ilike '%branch%')
order by viewname;
