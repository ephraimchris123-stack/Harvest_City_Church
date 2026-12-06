-- HCCMS Members Management 5.0: Automated Communication & Follow-up
create table if not exists public.hccms_communication_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete set null,
  name text not null,
  channel text not null check (channel in ('sms','whatsapp','email')),
  category text not null default 'general' check (category in ('birthday','anniversary','followup','welcome','visitor','general')),
  subject text,
  body text not null,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hccms_communication_queue (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete set null,
  member_id uuid references public.members(id) on delete set null,
  recipient_name text,
  recipient_phone text,
  recipient_email text,
  channel text not null check (channel in ('sms','whatsapp','email')),
  category text not null default 'general',
  subject text,
  message text not null,
  scheduled_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','processing','sent','delivered','failed','cancelled')),
  provider text,
  provider_message_id text,
  error_message text,
  attempts integer not null default 0,
  sent_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hccms_communication_automation_settings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete cascade,
  automation_key text not null check (automation_key in ('birthday','anniversary','overdue_followup','new_member_onboarding','visitor_followup')),
  enabled boolean not null default false,
  days_before integer not null default 0,
  channel text not null default 'sms' check (channel in ('sms','whatsapp','email')),
  template_id uuid references public.hccms_communication_templates(id) on delete set null,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique(org_id, branch_id, automation_key)
);

create index if not exists hccms_comm_queue_due_idx on public.hccms_communication_queue(status, scheduled_at);
create index if not exists hccms_comm_queue_org_idx on public.hccms_communication_queue(org_id, created_at desc);
create index if not exists hccms_comm_templates_org_idx on public.hccms_communication_templates(org_id, category, is_active);

alter table public.hccms_communication_templates enable row level security;
alter table public.hccms_communication_queue enable row level security;
alter table public.hccms_communication_automation_settings enable row level security;

-- Organization isolation. Existing permission checks should be layered onto these policies in deployment.
create policy "hccms communication templates org access" on public.hccms_communication_templates
  for all to authenticated using (org_id = public.hccms_current_org_id()) with check (org_id = public.hccms_current_org_id());
create policy "hccms communication queue org access" on public.hccms_communication_queue
  for all to authenticated using (org_id = public.hccms_current_org_id()) with check (org_id = public.hccms_current_org_id());
create policy "hccms communication automation org access" on public.hccms_communication_automation_settings
  for all to authenticated using (org_id = public.hccms_current_org_id()) with check (org_id = public.hccms_current_org_id());
