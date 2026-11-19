-- HCCMS Members Management 2.0 foundation
-- Apply AFTER 0001_core_foundation.sql. Review and test on a non-production database first.

create index if not exists members_org_status_idx
  on public.members (organization_id, membership_status);
create index if not exists members_branch_status_idx
  on public.members (branch_id, membership_status);
create index if not exists members_family_idx
  on public.members (family_id) where family_id is not null;
create index if not exists members_org_created_idx
  on public.members (organization_id, created_at desc);

-- Concurrency-safe member number generation. The organization lock serializes
-- generation for one church, while different organizations remain independent.
create or replace function public.hccms_next_member_number(target_org uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  next_value bigint;
begin
  if target_org is null or target_org <> public.hccms_current_org_id() then
    raise exception 'Unauthorized organization';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(target_org::text, 0));

  select coalesce(max(substring(member_number from '^HCC-([0-9]+)$')::bigint), 0) + 1
    into next_value
  from public.members
  where organization_id = target_org
    and member_number ~ '^HCC-[0-9]+$';

  return 'HCC-' || lpad(next_value::text, 5, '0');
end;
$$;

revoke all on function public.hccms_next_member_number(uuid) from public;
grant execute on function public.hccms_next_member_number(uuid) to authenticated;

-- Private member photo storage. Expected path: organization/branch/member/filename.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hccms-member-photos', 'hccms-member-photos', false, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

 drop policy if exists "HCCMS member photo branch read" on storage.objects;
 drop policy if exists "HCCMS member photo branch insert" on storage.objects;
 drop policy if exists "HCCMS member photo branch update" on storage.objects;
 drop policy if exists "HCCMS member photo branch delete" on storage.objects;

create policy "HCCMS member photo branch read" on storage.objects
for select to authenticated
using (bucket_id = 'hccms-member-photos'
  and (storage.foldername(name))[1] = public.hccms_current_org_id()::text
  and public.hccms_has_branch_access(((storage.foldername(name))[2])::uuid));

create policy "HCCMS member photo branch insert" on storage.objects
for insert to authenticated
with check (bucket_id = 'hccms-member-photos'
  and (storage.foldername(name))[1] = public.hccms_current_org_id()::text
  and public.hccms_has_branch_access(((storage.foldername(name))[2])::uuid));

create policy "HCCMS member photo branch update" on storage.objects
for update to authenticated
using (bucket_id = 'hccms-member-photos'
  and (storage.foldername(name))[1] = public.hccms_current_org_id()::text
  and public.hccms_has_branch_access(((storage.foldername(name))[2])::uuid))
with check (bucket_id = 'hccms-member-photos'
  and (storage.foldername(name))[1] = public.hccms_current_org_id()::text
  and public.hccms_has_branch_access(((storage.foldername(name))[2])::uuid));

create policy "HCCMS member photo branch delete" on storage.objects
for delete to authenticated
using (bucket_id = 'hccms-member-photos'
  and (storage.foldername(name))[1] = public.hccms_current_org_id()::text
  and public.hccms_has_branch_access(((storage.foldername(name))[2])::uuid));
