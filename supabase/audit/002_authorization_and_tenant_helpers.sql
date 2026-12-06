-- READ-ONLY: inspect security helper definitions and relevant schema objects.
select p.oid::regprocedure as function_signature,
       pg_get_functiondef(p.oid) as function_definition,
       p.prosecdef as security_definer,
       p.provolatile as volatility,
       p.proconfig as function_settings
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and (p.proname ilike '%hccms%'
       or p.proname ilike '%permission%'
       or p.proname ilike '%organization%'
       or p.proname ilike '%branch%')
order by p.proname, p.oid::regprocedure::text;

select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema='public'
  and table_name in ('organizations','branches','user_profiles','roles',
                     'user_role_assignments','branch_user_access',
                     'permissions','role_permissions','organization_memberships')
order by table_name, ordinal_position;

select grantee, routine_schema, routine_name, privilege_type
from information_schema.routine_privileges
where routine_schema='public'
  and routine_name in ('hccms_current_org_id','hccms_has_permission','hccms_has_branch_access','hccms_is_org_admin')
order by routine_name, grantee, privilege_type;
