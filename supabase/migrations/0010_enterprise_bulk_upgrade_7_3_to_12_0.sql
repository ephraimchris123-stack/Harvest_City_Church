-- HCCMS Enterprise Bulk Upgrade 7.3-12.0
-- Additive only. Finance 7.2 migration 0009 is assumed installed.
-- Apply after migrations 0001-0009. Review in staging before production.

begin;

-- ---------------------------------------------------------------------------
-- 7.3 Automated journal generation and controlled reversals
-- ---------------------------------------------------------------------------
create table if not exists public.hccms_finance_account_mappings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete cascade,
  cash_account_id uuid not null references public.hccms_finance_accounts(id),
  income_account_id uuid not null references public.hccms_finance_accounts(id),
  expense_account_id uuid not null references public.hccms_finance_accounts(id),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (org_id, branch_id)
);

alter table public.hccms_finance_account_mappings enable row level security;
drop policy if exists hccms_finance_account_mappings_select on public.hccms_finance_account_mappings;
create policy hccms_finance_account_mappings_select on public.hccms_finance_account_mappings
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.view', branch_id)
);
drop policy if exists hccms_finance_account_mappings_manage on public.hccms_finance_account_mappings;
create policy hccms_finance_account_mappings_manage on public.hccms_finance_account_mappings
for all to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
) with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
);

create or replace function public.hccms_generate_journal_for_transaction(
  p_transaction_id uuid,
  p_cash_account_id uuid,
  p_income_account_id uuid default null,
  p_expense_account_id uuid default null
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_tx public.hccms_finance_transactions%rowtype;
  v_journal_id uuid;
  v_cash_type text;
  v_offset_type text;
  v_offset_id uuid;
  v_number text;
begin
  perform pg_advisory_xact_lock(hashtext(p_transaction_id::text));
  select * into v_tx
  from public.hccms_finance_transactions
  where id = p_transaction_id and org_id = public.hccms_current_org_id()
  for update;
  if not found then raise exception 'Transaction not found in your organization.'; end if;
  if not public.hccms_has_permission('finance.transaction.create', v_tx.branch_id)
     or not public.hccms_has_permission('finance.transaction.post', v_tx.branch_id) then
    raise exception 'You need journal creation and posting permissions.';
  end if;
  if v_tx.status <> 'posted' then raise exception 'Only posted finance transactions can be journalised.'; end if;
  select id into v_journal_id from public.hccms_journal_entries
   where org_id = v_tx.org_id and source_type in ('giving','expense','adjustment')
     and source_id = v_tx.id limit 1;
  if v_journal_id is not null then return v_journal_id; end if;

  if v_tx.transaction_type = 'income' then
    v_offset_id := p_income_account_id;
    v_offset_type := 'income';
  elsif v_tx.transaction_type = 'expense' then
    v_offset_id := p_expense_account_id;
    v_offset_type := 'expense';
  else
    raise exception 'Automatic journal generation currently supports income and expense transactions only.';
  end if;
  if p_cash_account_id is null or v_offset_id is null then
    raise exception 'Select both the cash/bank account and the matching income/expense account.';
  end if;
  if not exists(select 1 from public.hccms_finance_accounts a
      where a.id=p_cash_account_id and a.org_id=v_tx.org_id and a.is_active and a.account_type='asset')
     or not exists(select 1 from public.hccms_finance_accounts a
      where a.id=v_offset_id and a.org_id=v_tx.org_id and a.is_active and a.account_type=v_offset_type) then
    raise exception 'Selected accounts must be active, belong to this organization, and have the correct account types.';
  end if;

  v_number := 'AUTO-' || left(replace(v_tx.id::text,'-',''),18);
  insert into public.hccms_journal_entries(
    org_id, branch_id, journal_number, journal_date, description,
    source_type, source_id, status, created_by
  ) values (
    v_tx.org_id, v_tx.branch_id, v_number, v_tx.transaction_date,
    'Auto journal: ' || v_tx.description,
    case when v_tx.transaction_type='income' then 'giving' else 'expense' end,
    v_tx.id, 'draft', auth.uid()
  ) returning id into v_journal_id;

  if v_tx.transaction_type='income' then
    insert into public.hccms_journal_lines(org_id,journal_entry_id,account_id,fund_id,description,debit,credit)
    values (v_tx.org_id,v_journal_id,p_cash_account_id,v_tx.fund_id,'Cash/bank received',v_tx.amount,0),
           (v_tx.org_id,v_journal_id,v_offset_id,v_tx.fund_id,'Income recognised',0,v_tx.amount);
  else
    insert into public.hccms_journal_lines(org_id,journal_entry_id,account_id,fund_id,description,debit,credit)
    values (v_tx.org_id,v_journal_id,v_offset_id,v_tx.fund_id,'Expense recognised',v_tx.amount,0),
           (v_tx.org_id,v_journal_id,p_cash_account_id,v_tx.fund_id,'Cash/bank paid',0,v_tx.amount);
  end if;

  perform public.hccms_post_journal_entry(v_journal_id);
  return v_journal_id;
end;
$$;

revoke all on function public.hccms_generate_journal_for_transaction(uuid,uuid,uuid,uuid) from public;
grant execute on function public.hccms_generate_journal_for_transaction(uuid,uuid,uuid,uuid) to authenticated;

create or replace function public.hccms_reverse_journal_entry(p_journal_entry_id uuid, p_reason text)
returns uuid language plpgsql security invoker set search_path = public
as $$
declare
  v_j public.hccms_journal_entries%rowtype;
  v_new uuid;
  v_period_id uuid;
begin
  if nullif(trim(p_reason),'') is null then raise exception 'A reversal reason is required.'; end if;
  select * into v_j from public.hccms_journal_entries
  where id=p_journal_entry_id and org_id=public.hccms_current_org_id() for update;
  if not found then raise exception 'Journal not found.'; end if;
  if v_j.status <> 'posted' then raise exception 'Only posted journals can be reversed.'; end if;
  if not public.hccms_has_permission('finance.transaction.post',v_j.branch_id) then
    raise exception 'You do not have permission to reverse journals.';
  end if;
  if exists(select 1 from public.hccms_journal_entries x where x.org_id=v_j.org_id and x.source_id=v_j.id and x.description like 'REVERSAL:%') then
    raise exception 'This journal has already been reversed.';
  end if;
  select p.id into v_period_id from public.hccms_accounting_periods p
   where p.org_id=v_j.org_id and p.status='open'
     and (p.branch_id is not distinct from v_j.branch_id)
     and current_date between p.start_date and p.end_date limit 1;
  if v_period_id is null then raise exception 'Create or open an accounting period covering today before posting a reversal.'; end if;
  insert into public.hccms_journal_entries(org_id,branch_id,period_id,journal_number,journal_date,description,source_type,source_id,status,created_by)
  values(v_j.org_id,v_j.branch_id,v_period_id,'REV-'||left(replace(gen_random_uuid()::text,'-',''),18),current_date,
    'REVERSAL: '||trim(p_reason),'adjustment',v_j.id,'draft',auth.uid()) returning id into v_new;
  insert into public.hccms_journal_lines(org_id,journal_entry_id,account_id,fund_id,description,debit,credit)
  select org_id,v_new,account_id,fund_id,'Reversal: '||coalesce(description,''),credit,debit
  from public.hccms_journal_lines where journal_entry_id=v_j.id and org_id=v_j.org_id;
  perform public.hccms_post_journal_entry(v_new);
  insert into public.hccms_finance_audit(org_id,actor_id,entity_type,entity_id,action,details)
  values(v_j.org_id,auth.uid(),'journal_entry',v_j.id,'reversed',
    jsonb_build_object('reversal_journal_id',v_new,'reason',trim(p_reason)));
  return v_new;
end;
$$;
revoke all on function public.hccms_reverse_journal_entry(uuid,text) from public;
grant execute on function public.hccms_reverse_journal_entry(uuid,text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8.0 Administration, facilities, assets, maintenance and event registration
-- ---------------------------------------------------------------------------
create table if not exists public.church_facilities (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, name text not null,
 facility_type text not null default 'room', location text, capacity integer check(capacity is null or capacity>=0),
 status text not null default 'available' check(status in ('available','booked','maintenance','inactive')),
 notes text, created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.church_assets (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, asset_code text not null,
 asset_name text not null, category text, purchase_date date, purchase_cost numeric(14,2) check(purchase_cost is null or purchase_cost>=0),
 condition text not null default 'good' check(condition in ('new','good','fair','poor','retired')),
 assigned_to uuid references public.members(id) on delete set null, notes text, created_by uuid,
 created_at timestamptz not null default now(), unique(organization_id,asset_code)
);
create table if not exists public.facility_bookings (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, facility_id uuid not null references public.church_facilities(id) on delete restrict,
 event_id uuid references public.events(id) on delete set null, title text not null, starts_at timestamptz not null,
 ends_at timestamptz not null, status text not null default 'requested' check(status in ('requested','approved','rejected','cancelled')),
 requested_by uuid, approved_by uuid, created_at timestamptz not null default now(), check(ends_at>starts_at)
);
create table if not exists public.maintenance_requests (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, facility_id uuid references public.church_facilities(id) on delete set null,
 asset_id uuid references public.church_assets(id) on delete set null, title text not null, description text,
 priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
 status text not null default 'open' check(status in ('open','assigned','in_progress','completed','cancelled')),
 assigned_to uuid references public.user_profiles(id) on delete set null, reported_by uuid, due_date date,
 completed_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.event_registrations (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, event_id uuid not null references public.events(id) on delete cascade,
 member_id uuid references public.members(id) on delete set null, attendee_name text not null, phone text, email text,
 registration_status text not null default 'registered' check(registration_status in ('registered','attended','cancelled')),
 registered_by uuid, created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 9.0 Pastoral care, visitation, prayer, discipleship (restricted records)
-- ---------------------------------------------------------------------------
create table if not exists public.pastoral_care_records (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid references public.members(id) on delete set null,
 care_type text not null check(care_type in ('counselling','visitation','prayer_request','follow_up','welfare','other')),
 subject text not null, details text not null, follow_up_date date, status text not null default 'open' check(status in ('open','in_progress','completed','referred','closed')),
 assigned_to uuid references public.user_profiles(id) on delete set null, confidentiality text not null default 'restricted' check(confidentiality in ('restricted','highly_restricted')),
 created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.pastoral_visits (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid references public.members(id) on delete set null,
 visit_date timestamptz not null, visit_type text not null default 'pastoral', outcome text, next_action text,
 assigned_to uuid references public.user_profiles(id) on delete set null, created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.prayer_requests (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid references public.members(id) on delete set null,
 requester_name text, request_text text not null, visibility text not null default 'pastoral_only' check(visibility in ('pastoral_only','prayer_team','public_congregation')),
 status text not null default 'active' check(status in ('active','praying','answered','archived')),
 assigned_to uuid references public.user_profiles(id) on delete set null, created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.discipleship_enrolments (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid not null references public.members(id) on delete cascade,
 programme_name text not null, cohort text, start_date date not null default current_date, completion_date date,
 progress_status text not null default 'enrolled' check(progress_status in ('enrolled','in_progress','completed','withdrawn')),
 mentor_member_id uuid references public.members(id) on delete set null, notes text, created_by uuid, created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 10.0 Ministries, volunteer coordination and programme management
-- ---------------------------------------------------------------------------
create table if not exists public.ministry_workers (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid not null references public.members(id) on delete cascade,
 ministry_role text not null, assigned_department_id uuid,
 start_date date default current_date, status text not null default 'active' check(status in ('active','on_leave','inactive')),
 notes text, created_by uuid, created_at timestamptz not null default now(),
 foreign key (assigned_department_id,branch_id) references public.departments(id,branch_id) on delete set null (assigned_department_id)
);
create table if not exists public.volunteer_assignments (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, member_id uuid not null references public.members(id) on delete cascade,
 event_id uuid references public.events(id) on delete set null, department_id uuid references public.departments(id) on delete set null,
 role_name text not null, starts_at timestamptz, ends_at timestamptz, status text not null default 'assigned' check(status in ('assigned','confirmed','completed','cancelled')),
 created_by uuid, created_at timestamptz not null default now(), check(ends_at is null or starts_at is null or ends_at>starts_at)
);
create table if not exists public.ministry_programmes (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, department_id uuid references public.departments(id) on delete set null,
 title text not null, description text, starts_at timestamptz, ends_at timestamptz,
 budget_amount numeric(14,2) not null default 0 check(budget_amount>=0),
 status text not null default 'planned' check(status in ('planned','active','completed','cancelled')),
 created_by uuid, created_at timestamptz not null default now(), check(ends_at is null or starts_at is null or ends_at>starts_at)
);

-- ---------------------------------------------------------------------------
-- 11.0 Church intelligence snapshots (non-predictive, source-backed metrics)
-- ---------------------------------------------------------------------------
create or replace view public.hccms_church_intelligence
with (security_invoker=true) as
select
 b.organization_id, b.id as branch_id, b.name as branch_name,
 (select count(*) from public.members m where m.organization_id=b.organization_id and m.branch_id=b.id and m.membership_status='active') as active_members,
 (select count(*) from public.members m where m.organization_id=b.organization_id and m.branch_id=b.id and m.membership_status='visitor') as recorded_visitors,
 (select count(*) from public.attendance_records ar where ar.organization_id=b.organization_id and ar.branch_id=b.id and ar.checked_in_at >= now()-interval '30 days') as attendance_checkins_30d,
 (select count(*) from public.events e where e.organization_id=b.organization_id and e.branch_id=b.id and e.starts_at>=now()) as upcoming_events,
 (select count(*) from public.ministry_workers mw where mw.organization_id=b.organization_id and mw.branch_id=b.id and mw.status='active') as active_workers
from public.branches b;
grant select on public.hccms_church_intelligence to authenticated;

-- ---------------------------------------------------------------------------
-- 12.0 Member portal identity linking and notifications
-- ---------------------------------------------------------------------------
create table if not exists public.member_portal_links (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 member_id uuid not null references public.members(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
 linked_by uuid, linked_at timestamptz not null default now(), is_active boolean not null default true,
 unique(member_id), unique(user_id)
);
create table if not exists public.member_portal_notifications (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 member_id uuid not null references public.members(id) on delete cascade, title text not null, body text not null,
 category text not null default 'general', read_at timestamptz, created_at timestamptz not null default now()
);

-- Missing child profile table used by the existing UI.
create table if not exists public.children_ministry_profiles (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete restrict,
 branch_id uuid not null references public.branches(id) on delete restrict, first_name text not null, last_name text not null,
 date_of_birth date, guardian_name text not null, guardian_phone text not null,
 emergency_contact_name text, emergency_contact_phone text, group_name text,
 status text not null default 'active' check(status in ('active','inactive','transferred')),
 created_by uuid, created_at timestamptz not null default now()
);

-- Branch-scoped RLS policies. Reads/writes require an explicit branch grant.
do $$
declare t text;
begin
 foreach t in array array[
  'church_facilities','church_assets','facility_bookings','maintenance_requests','event_registrations',
  'discipleship_enrolments','ministry_workers','volunteer_assignments',
  'ministry_programmes','children_ministry_profiles'
 ] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists %I on public.%I',t||'_branch_access',t);
  execute format(
   'create policy %I on public.%I for all to authenticated using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id)) with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))',
   t||'_branch_access',t
  );
 end loop;
end $$;

-- Confidential care data is restricted to pastoral roles and organization administrators.
alter table public.pastoral_care_records enable row level security;
drop policy if exists pastoral_care_restricted_access on public.pastoral_care_records;
create policy pastoral_care_restricted_access on public.pastoral_care_records
for all to authenticated
using (
 organization_id=public.hccms_current_org_id()
 and public.hccms_has_branch_access(branch_id)
 and (
  public.hccms_is_org_admin(organization_id)
  or exists(select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
    where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
      and r.code in ('senior_pastor','pastor'))
 )
)
with check (
 organization_id=public.hccms_current_org_id()
 and public.hccms_has_branch_access(branch_id)
 and (
  public.hccms_is_org_admin(organization_id)
  or exists(select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
    where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
      and r.code in ('senior_pastor','pastor'))
 )
);


alter table public.pastoral_visits enable row level security;
drop policy if exists pastoral_visits_restricted_access on public.pastoral_visits;
create policy pastoral_visits_restricted_access on public.pastoral_visits
for all to authenticated using (
 organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id)
 and (public.hccms_is_org_admin(organization_id) or exists(
  select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
  where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
  and r.code in ('senior_pastor','pastor')))
) with check (
 organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id)
 and (public.hccms_is_org_admin(organization_id) or exists(
  select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
  where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
  and r.code in ('senior_pastor','pastor')))
);

alter table public.prayer_requests enable row level security;
drop policy if exists prayer_requests_pastoral_access on public.prayer_requests;
create policy prayer_requests_pastoral_access on public.prayer_requests
for all to authenticated using (
 organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id)
 and (public.hccms_is_org_admin(organization_id) or exists(
  select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
  where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
  and r.code in ('senior_pastor','pastor','prayer_team')))
) with check (
 organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id)
 and (public.hccms_is_org_admin(organization_id) or exists(
  select 1 from public.user_role_assignments ura join public.roles r on r.id=ura.role_id
  where ura.user_id=auth.uid() and (ura.branch_id=branch_id or ura.branch_id is null)
  and r.code in ('senior_pastor','pastor','prayer_team')))
);

alter table public.member_portal_links enable row level security;
drop policy if exists member_portal_links_self_or_admin on public.member_portal_links;
create policy member_portal_links_self_or_admin on public.member_portal_links
for select to authenticated using (user_id=auth.uid() or public.hccms_is_org_admin(organization_id));
drop policy if exists member_portal_links_admin_manage on public.member_portal_links;
create policy member_portal_links_admin_manage on public.member_portal_links
for all to authenticated using (public.hccms_is_org_admin(organization_id))
with check (public.hccms_is_org_admin(organization_id));

alter table public.member_portal_notifications enable row level security;
drop policy if exists member_portal_notifications_self on public.member_portal_notifications;
create policy member_portal_notifications_self on public.member_portal_notifications
for select to authenticated using (
 organization_id=public.hccms_current_org_id()
 and exists(select 1 from public.member_portal_links l where l.member_id=member_portal_notifications.member_id and l.user_id=auth.uid() and l.is_active)
);
drop policy if exists member_portal_notifications_update_self on public.member_portal_notifications;
create policy member_portal_notifications_update_self on public.member_portal_notifications
for update to authenticated using (
 organization_id=public.hccms_current_org_id()
 and exists(select 1 from public.member_portal_links l where l.member_id=member_portal_notifications.member_id and l.user_id=auth.uid() and l.is_active)
) with check (
 organization_id=public.hccms_current_org_id()
 and exists(select 1 from public.member_portal_links l where l.member_id=member_portal_notifications.member_id and l.user_id=auth.uid() and l.is_active)
);

create index if not exists hccms_pastoral_followup_idx on public.pastoral_care_records(organization_id,branch_id,follow_up_date) where status in ('open','in_progress');
create index if not exists hccms_assets_branch_idx on public.church_assets(organization_id,branch_id,asset_code);
create index if not exists hccms_maintenance_queue_idx on public.maintenance_requests(organization_id,branch_id,status,priority);
create index if not exists hccms_workers_branch_idx on public.ministry_workers(organization_id,branch_id,status);
create index if not exists hccms_portal_notifications_idx on public.member_portal_notifications(member_id,created_at desc);


-- Member portal reads are exposed through a narrowly scoped SECURITY DEFINER RPC.
-- It returns only the authenticated user's linked member profile, branch events and notifications.
create or replace function public.hccms_get_member_portal_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
 v_link public.member_portal_links%rowtype;
 v_member jsonb;
 v_events jsonb;
 v_notifications jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into v_link from public.member_portal_links
 where user_id=auth.uid() and is_active limit 1;
 if not found then raise exception 'No active member portal link is assigned to this account.'; end if;

 select jsonb_build_object(
  'id',m.id,'member_number',m.member_number,'first_name',m.first_name,'last_name',m.last_name,
  'other_names',m.other_names,'phone',m.phone,'email',m.email,'membership_status',m.membership_status,
  'membership_date',m.membership_date,'baptism_status',m.baptism_status,'branch_name',b.name
 ) into v_member
 from public.members m join public.branches b on b.id=m.branch_id
 where m.id=v_link.member_id and m.organization_id=v_link.organization_id;

 select coalesce(jsonb_agg(jsonb_build_object(
  'id',e.id,'title',e.title,'description',e.description,'location',e.location,
  'starts_at',e.starts_at,'ends_at',e.ends_at
 ) order by e.starts_at),'[]'::jsonb) into v_events
 from public.events e join public.members m on m.branch_id=e.branch_id
 where m.id=v_link.member_id and e.organization_id=v_link.organization_id
 and e.starts_at>=now() and e.starts_at<now()+interval '90 days';

 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'title',n.title,'body',n.body,'category',n.category,'read_at',n.read_at,'created_at',n.created_at
 ) order by n.created_at desc),'[]'::jsonb) into v_notifications
 from (
  select * from public.member_portal_notifications
  where member_id=v_link.member_id and organization_id=v_link.organization_id
  order by created_at desc limit 30
 ) n;

 return jsonb_build_object('member',v_member,'upcoming_events',v_events,'notifications',v_notifications);
end;
$$;
revoke all on function public.hccms_get_member_portal_data() from public, anon;
grant execute on function public.hccms_get_member_portal_data() to authenticated;

create or replace function public.hccms_mark_portal_notification_read(p_notification_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 update public.member_portal_notifications n set read_at=coalesce(read_at,now())
 where n.id=p_notification_id and exists(
  select 1 from public.member_portal_links l
  where l.member_id=n.member_id and l.user_id=auth.uid() and l.is_active
 );
 if not found then raise exception 'Notification not found or not authorised.'; end if;
 return p_notification_id;
end;
$$;
revoke all on function public.hccms_mark_portal_notification_read(uuid) from public, anon;
grant execute on function public.hccms_mark_portal_notification_read(uuid) to authenticated;


create or replace function public.hccms_link_member_portal_user(p_member_id uuid,p_user_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_org uuid; v_branch uuid; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select organization_id,branch_id into v_org,v_branch from public.members where id=p_member_id;
 if not found then raise exception 'Member not found'; end if;
 if not public.hccms_is_org_admin(v_org) then raise exception 'Only an organization administrator can link a member portal account.'; end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Auth user not found'; end if;
 insert into public.member_portal_links(organization_id,member_id,user_id,linked_by,is_active)
 values(v_org,p_member_id,p_user_id,auth.uid(),true)
 on conflict(member_id) do update set user_id=excluded.user_id,linked_by=excluded.linked_by,linked_at=now(),is_active=true
 returning id into v_id;
 return v_id;
end;
$$;
revoke all on function public.hccms_link_member_portal_user(uuid,uuid) from public,anon;
grant execute on function public.hccms_link_member_portal_user(uuid,uuid) to authenticated;


-- Additional reporting views: cash movement, fund activity and budget actuals.
create or replace view public.hccms_cash_flow_statement
with (security_invoker=true) as
select j.org_id,j.branch_id,date_trunc('month',j.journal_date)::date as month,
 a.id as cash_account_id,a.code as account_code,a.name as account_name,
 (sum(l.debit)-sum(l.credit))::numeric(14,2) as net_cash_movement
from public.hccms_journal_entries j
join public.hccms_journal_lines l on l.journal_entry_id=j.id and l.org_id=j.org_id
join public.hccms_finance_accounts a on a.id=l.account_id and a.org_id=j.org_id
join public.hccms_finance_account_mappings m on m.org_id=j.org_id
 and m.branch_id is not distinct from j.branch_id and m.cash_account_id=a.id
where j.status='posted'
group by j.org_id,j.branch_id,date_trunc('month',j.journal_date),a.id,a.code,a.name;
grant select on public.hccms_cash_flow_statement to authenticated;

create or replace view public.hccms_fund_activity
with (security_invoker=true) as
select j.org_id,j.branch_id,l.fund_id,f.name as fund_name,
 sum(l.debit)::numeric(14,2) as total_debits,sum(l.credit)::numeric(14,2) as total_credits,
 (sum(l.credit)-sum(l.debit))::numeric(14,2) as net_credit_balance
from public.hccms_journal_entries j
join public.hccms_journal_lines l on l.journal_entry_id=j.id and l.org_id=j.org_id
left join public.hccms_finance_funds f on f.id=l.fund_id and f.org_id=j.org_id
where j.status='posted'
group by j.org_id,j.branch_id,l.fund_id,f.name;
grant select on public.hccms_fund_activity to authenticated;

create or replace view public.hccms_budget_vs_actual
with (security_invoker=true) as
select b.id as budget_id,b.org_id,b.branch_id,b.budget_name,b.fiscal_year,
 bl.account_id,a.code as account_code,a.name as account_name,a.account_type,
 bl.period_month,bl.amount as budget_amount,
 coalesce(sum(case
   when a.account_type='expense' then jl.debit-jl.credit
   when a.account_type='income' then jl.credit-jl.debit
   else jl.debit-jl.credit end),0)::numeric(14,2) as actual_amount,
 (bl.amount-coalesce(sum(case
   when a.account_type='expense' then jl.debit-jl.credit
   when a.account_type='income' then jl.credit-jl.debit
   else jl.debit-jl.credit end),0))::numeric(14,2) as variance
from public.hccms_budgets b
join public.hccms_budget_lines bl on bl.budget_id=b.id and bl.org_id=b.org_id
join public.hccms_finance_accounts a on a.id=bl.account_id and a.org_id=b.org_id
left join public.hccms_journal_entries j on j.org_id=b.org_id and j.status='posted'
 and j.branch_id is not distinct from b.branch_id
 and extract(year from j.journal_date)::integer=b.fiscal_year
 and extract(month from j.journal_date)::integer=bl.period_month
left join public.hccms_journal_lines jl on jl.journal_entry_id=j.id and jl.account_id=bl.account_id
 and jl.org_id=b.org_id
group by b.id,b.org_id,b.branch_id,b.budget_name,b.fiscal_year,bl.account_id,a.code,a.name,a.account_type,bl.period_month,bl.amount;
grant select on public.hccms_budget_vs_actual to authenticated;


create or replace function public.hccms_link_member_portal_user(p_member_id uuid,p_user_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_org uuid; v_branch uuid; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select organization_id,branch_id into v_org,v_branch from public.members where id=p_member_id;
 if not found then raise exception 'Member not found'; end if;
 if not public.hccms_is_org_admin(v_org) then raise exception 'Only an organization administrator can link a member portal account.'; end if;
 if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Auth user not found'; end if;
 insert into public.member_portal_links(organization_id,member_id,user_id,linked_by,is_active)
 values(v_org,p_member_id,p_user_id,auth.uid(),true)
 on conflict(member_id) do update set user_id=excluded.user_id,linked_by=excluded.linked_by,linked_at=now(),is_active=true
 returning id into v_id;
 return v_id;
end;
$$;
revoke all on function public.hccms_link_member_portal_user(uuid,uuid) from public,anon;
grant execute on function public.hccms_link_member_portal_user(uuid,uuid) to authenticated;

commit;
