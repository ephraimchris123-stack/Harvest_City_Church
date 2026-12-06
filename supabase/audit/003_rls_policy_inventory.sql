-- READ-ONLY: complete RLS policy inventory for public schema.
select schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
from pg_policies
where schemaname='public'
order by tablename, policyname;

-- Tables with RLS enabled but no policy (potential accidental lockout / incomplete setup).
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p') and c.relrowsecurity
  and not exists (select 1 from pg_policies p where p.schemaname=n.nspname and p.tablename=c.relname)
order by c.relname;

-- Storage policies are included where storage schema is available.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname='storage'
order by tablename, policyname;
