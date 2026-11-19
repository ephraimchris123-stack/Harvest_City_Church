-- HCCMS Phase 1: organization, identity, branch access and operational foundations.
-- Apply once to a NEW Supabase project. Never blindly rerun on a live database.

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  currency_code char(3) not null default 'GHS' check (currency_code = 'GHS'),
  timezone text not null default 'Africa/Accra',
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 120),
  branch_code text not null check (branch_code ~ '^[A-Z0-9-]{2,20}$'),
  address text,
  phone text,
  email text,
  is_headquarters boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, branch_code),
  unique (id, organization_id)
);
create unique index if not exists one_hq_per_organization on public.branches(organization_id) where is_headquarters;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_system_role boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.roles(code,name) values
 ('super_admin','Super Administrator'),('senior_pastor','Senior Pastor'),
 ('church_admin','Church Administrator'),('branch_admin','Branch Administrator'),
 ('accountant','Accountant'),('pastor','Pastor'),('department_leader','Department Leader'),('general_staff','General Staff')
on conflict (code) do nothing;

create table if not exists public.user_role_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  branch_id uuid references public.branches(id) on delete cascade,
  assigned_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role_id, branch_id)
);

create table if not exists public.branch_user_access (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  granted_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, branch_id)
);

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  family_name text not null check (length(trim(family_name)) between 2 and 160),
  primary_contact_phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  unique (id, branch_id)
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  family_id uuid,
  member_number text not null,
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  last_name text not null check (length(trim(last_name)) between 1 and 80),
  other_names text,
  gender text check (gender in ('female','male','other','not_specified')),
  date_of_birth date,
  phone text,
  email text,
  residential_address text,
  emergency_contact_name text,
  emergency_contact_phone text,
  membership_date date not null default current_date,
  baptism_status text not null default 'unknown' check (baptism_status in ('baptized','not_baptized','unknown')),
  membership_status text not null default 'active' check (membership_status in ('active','visitor','transferred','inactive','deceased')),
  profile_photo_path text,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  foreign key (family_id, branch_id) references public.families(id, branch_id) on delete restrict,
  unique (organization_id, member_number),
  unique (id, branch_id)
);
create index if not exists members_branch_name_idx on public.members(branch_id, last_name, first_name);
create index if not exists members_phone_idx on public.members(phone);
create index if not exists members_email_idx on public.members(email);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  name text not null check (length(trim(name)) between 2 and 100),
  description text,
  leader_member_id uuid references public.members(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  unique (branch_id, name),
  unique (id, branch_id)
);

create table if not exists public.department_members (
  department_id uuid not null,
  member_id uuid not null references public.members(id) on delete cascade,
  branch_id uuid not null,
  joined_at date not null default current_date,
  left_at date,
  primary key (department_id, member_id),
  foreign key (department_id, branch_id) references public.departments(id, branch_id) on delete cascade,
  foreign key (member_id, branch_id) references public.members(id, branch_id) on delete cascade,
  check (left_at is null or left_at >= joined_at)
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  name text not null,
  service_type text not null check (service_type in ('sunday_service','midweek_service','prayer_meeting','conference','special_programme','other')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  check (ends_at is null or ends_at > starts_at),
  unique (id, branch_id)
);

create table if not exists public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  service_id uuid,
  title text not null,
  session_date date not null,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  foreign key (service_id, branch_id) references public.services(id, branch_id) on delete set null (service_id),
  unique (id, branch_id, organization_id)
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  session_id uuid not null,
  member_id uuid,
  visitor_name text,
  visitor_phone text,
  checked_in_at timestamptz not null default now(),
  recorded_by uuid references public.user_profiles(id) on delete set null,
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  foreign key (session_id, branch_id, organization_id) references public.attendance_sessions(id, branch_id, organization_id) on delete cascade,
  foreign key (member_id, branch_id) references public.members(id, branch_id) on delete set null (member_id),
  check ((member_id is not null and visitor_name is null) or (member_id is null and length(trim(visitor_name)) > 0))
);
create unique index if not exists one_member_checkin_per_session on public.attendance_records(session_id, member_id) where member_id is not null;
create index if not exists attendance_branch_date_idx on public.attendance_records(branch_id, checked_in_at desc);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid not null,
  title text not null,
  description text,
  location text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  registration_required boolean not null default false,
  created_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (branch_id, organization_id) references public.branches(id, organization_id) on delete restrict,
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists events_branch_start_idx on public.events(branch_id, starts_at);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid references public.branches(id) on delete set null,
  actor_user_id uuid references public.user_profiles(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  occurred_at timestamptz not null default now(),
  ip_address inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists audit_logs_org_time_idx on public.audit_logs(organization_id, occurred_at desc);

-- Authorization helpers are SECURITY DEFINER to avoid recursive RLS evaluation.
create or replace function public.hccms_is_org_admin(target_org uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.user_profiles p
    join public.user_role_assignments ura on ura.user_id = p.id
    join public.roles r on r.id = ura.role_id
    where p.id = auth.uid() and p.organization_id = target_org and p.is_active
      and r.code in ('super_admin','senior_pastor','church_admin') and ura.branch_id is null
  );
$$;

create or replace function public.hccms_has_branch_access(target_branch uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.user_profiles p
    join public.branches b on b.organization_id = p.organization_id
    where p.id = auth.uid() and p.is_active and b.id = target_branch
      and (public.hccms_is_org_admin(p.organization_id) or exists (
        select 1 from public.branch_user_access bua where bua.user_id = p.id and bua.branch_id = target_branch
      ) or exists (
        select 1 from public.user_role_assignments ura
        join public.roles r on r.id = ura.role_id
        where ura.user_id = p.id and ura.branch_id = target_branch
          and r.code in ('branch_admin','accountant','pastor','department_leader','general_staff')
      ))
  );
$$;

create or replace function public.hccms_current_org_id()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select organization_id from public.user_profiles where id = auth.uid() and is_active limit 1;
$$;

-- RLS is enabled on all organization data tables.
alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.user_profiles enable row level security;
alter table public.roles enable row level security;
alter table public.user_role_assignments enable row level security;
alter table public.branch_user_access enable row level security;
alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.departments enable row level security;
alter table public.department_members enable row level security;
alter table public.services enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.events enable row level security;
alter table public.audit_logs enable row level security;

create policy "org members read own org" on public.organizations for select to authenticated
using (id = public.hccms_current_org_id());
create policy "org admins update own org" on public.organizations for update to authenticated
using (public.hccms_is_org_admin(id)) with check (public.hccms_is_org_admin(id));

create policy "users read permitted branches" on public.branches for select to authenticated
using (organization_id = public.hccms_current_org_id() and public.hccms_has_branch_access(id));
create policy "org admins manage branches" on public.branches for all to authenticated
using (public.hccms_is_org_admin(organization_id)) with check (public.hccms_is_org_admin(organization_id));

create policy "users read own profile" on public.user_profiles for select to authenticated
using (id = auth.uid() or public.hccms_is_org_admin(organization_id));
create policy "users update own basic profile" on public.user_profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());
create policy "org admins manage profiles" on public.user_profiles for all to authenticated
using (public.hccms_is_org_admin(organization_id)) with check (public.hccms_is_org_admin(organization_id));

create policy "authenticated read role catalogue" on public.roles for select to authenticated using (true);
create policy "org admins manage role assignments" on public.user_role_assignments for all to authenticated
using (exists(select 1 from public.user_profiles p where p.id=user_id and public.hccms_is_org_admin(p.organization_id)))
with check (exists(select 1 from public.user_profiles p where p.id=user_id and public.hccms_is_org_admin(p.organization_id)));
create policy "users read own branch grants" on public.branch_user_access for select to authenticated
using (user_id=auth.uid() or exists(select 1 from public.user_profiles p where p.id=user_id and public.hccms_is_org_admin(p.organization_id)));
create policy "org admins manage branch grants" on public.branch_user_access for all to authenticated
using (exists(select 1 from public.user_profiles p where p.id=user_id and public.hccms_is_org_admin(p.organization_id)))
with check (exists(select 1 from public.user_profiles p where p.id=user_id and public.hccms_is_org_admin(p.organization_id)));

-- Branch-scoped operational policies. Every insert must be scoped to a branch the user can access.
create policy "branch access families" on public.families for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access members" on public.members for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access departments" on public.departments for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access department members" on public.department_members for all to authenticated
using (public.hccms_has_branch_access(branch_id)) with check (public.hccms_has_branch_access(branch_id));
create policy "branch access services" on public.services for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access attendance sessions" on public.attendance_sessions for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access attendance records" on public.attendance_records for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "branch access events" on public.events for all to authenticated
using (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id))
with check (organization_id=public.hccms_current_org_id() and public.hccms_has_branch_access(branch_id));
create policy "authorized users read audit logs" on public.audit_logs for select to authenticated
using (organization_id=public.hccms_current_org_id() and (public.hccms_is_org_admin(organization_id) or (branch_id is not null and public.hccms_has_branch_access(branch_id))));

-- Audit rows are append-only from the application perspective; no UPDATE/DELETE policy is granted.
grant usage on schema public to authenticated;
grant select on public.roles to authenticated;
grant select, insert, update on public.organizations, public.branches,
  public.user_role_assignments, public.branch_user_access, public.families, public.members,
  public.departments, public.department_members, public.services, public.attendance_sessions,
  public.attendance_records, public.events to authenticated;
grant select, insert on public.audit_logs to authenticated;
grant select on public.user_profiles to authenticated;
grant update (full_name, phone) on public.user_profiles to authenticated;
