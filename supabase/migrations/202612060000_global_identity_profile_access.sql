-- user_profiles represents one global Auth identity, not one tenant membership.
-- The earlier generic tenant boundary on this table incorrectly tied profile visibility
-- to the legacy user_profiles.organization_id column. Memberships are authoritative.

alter table public.user_profiles enable row level security;

drop policy if exists hccms_tenant_boundary on public.user_profiles;
drop policy if exists user_profiles_select_self_or_org_admin on public.user_profiles;

create policy user_profiles_select_self_or_org_admin
on public.user_profiles
for select
to authenticated
using (
  id = auth.uid()
  or (
    public.hccms_is_org_admin(public.hccms_current_org_id())
    and exists (
      select 1
      from public.organization_memberships om
      where om.user_id = user_profiles.id
        and om.organization_id = public.hccms_current_org_id()
        and om.is_active = true
    )
  )
);

comment on policy user_profiles_select_self_or_org_admin on public.user_profiles is
'Global identity profile: users can read themselves; organisation administrators can read profiles of active members in the selected organisation. Tenant membership is determined by organization_memberships, not the legacy profile organization_id.';
