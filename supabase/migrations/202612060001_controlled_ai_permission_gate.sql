-- Controlled AI permission gate. This grants no AI capability to any role by default.
-- Assign these permissions deliberately through the existing role_permissions workflow.

insert into public.permission_catalogue (permission_code, category, description)
values
  ('ai.assistant.use', 'ai', 'Use the read-only HCCMS AI assistant'),
  ('ai.reports.summarize', 'ai', 'Summarise approved operational reports with AI'),
  ('ai.drafts.create', 'ai', 'Draft administrative text without saving or sending it')
on conflict (permission_code) do update
set category = excluded.category, description = excluded.description;

create or replace function public.hccms_can_use_ai(
  p_organization_id uuid,
  p_branch_id uuid default null,
  p_permission_code text default 'ai.assistant.use'
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or p_organization_id is null then return false; end if;
  if p_permission_code not in ('ai.assistant.use','ai.reports.summarize','ai.drafts.create') then return false; end if;
  if public.hccms_current_org_id() is distinct from p_organization_id then return false; end if;
  if p_branch_id is not null and not public.hccms_has_branch_access(p_branch_id) then return false; end if;
  return public.hccms_has_permission(p_permission_code, p_branch_id);
end;
$$;

revoke all on function public.hccms_can_use_ai(uuid,uuid,text) from public, anon;
grant execute on function public.hccms_can_use_ai(uuid,uuid,text) to authenticated;
