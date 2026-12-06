-- HCCMS 7.0: Advanced accounting, budgeting and period controls
-- Additive migration. Does not drop or rewrite existing Finance 6.0 records.

create table if not exists public.hccms_accounting_periods (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete set null,
  period_name text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'open' check (status in ('open','closed','locked')),
  closed_at timestamptz,
  closed_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid,
  constraint hccms_accounting_period_dates_chk check (end_date >= start_date),
  unique (org_id, branch_id, start_date, end_date)
);

create table if not exists public.hccms_journal_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete set null,
  period_id uuid references public.hccms_accounting_periods(id),
  journal_number text not null,
  journal_date date not null default current_date,
  description text not null,
  source_type text not null default 'manual'
    check (source_type in ('manual','giving','expense','transfer','adjustment','opening_balance')),
  source_id uuid,
  status text not null default 'draft'
    check (status in ('draft','posted','reversed')),
  posted_at timestamptz,
  posted_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid,
  unique (org_id, journal_number)
);

create table if not exists public.hccms_journal_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  journal_entry_id uuid not null references public.hccms_journal_entries(id) on delete cascade,
  account_id uuid not null references public.hccms_finance_accounts(id),
  fund_id uuid references public.hccms_finance_funds(id),
  description text,
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  created_at timestamptz not null default now(),
  constraint hccms_journal_line_one_side_chk
    check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);

create table if not exists public.hccms_budgets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  branch_id uuid references public.branches(id) on delete set null,
  budget_name text not null,
  fiscal_year integer not null,
  status text not null default 'draft'
    check (status in ('draft','submitted','approved','rejected','closed')),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  notes text,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid,
  created_at timestamptz not null default now(),
  created_by uuid,
  unique (org_id, branch_id, budget_name, fiscal_year)
);

create table if not exists public.hccms_budget_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  budget_id uuid not null references public.hccms_budgets(id) on delete cascade,
  account_id uuid not null references public.hccms_finance_accounts(id),
  fund_id uuid references public.hccms_finance_funds(id),
  period_month integer not null check (period_month between 1 and 12),
  amount numeric(14,2) not null check (amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  unique (budget_id, account_id, fund_id, period_month)
);

create index if not exists hccms_journal_org_date_idx
  on public.hccms_journal_entries(org_id, journal_date desc);
create index if not exists hccms_journal_lines_entry_idx
  on public.hccms_journal_lines(journal_entry_id);
create index if not exists hccms_budgets_org_year_idx
  on public.hccms_budgets(org_id, fiscal_year desc);
create index if not exists hccms_periods_org_dates_idx
  on public.hccms_accounting_periods(org_id, start_date, end_date);

-- RLS: permission checks are applied at the database boundary.
alter table public.hccms_accounting_periods enable row level security;
alter table public.hccms_journal_entries enable row level security;
alter table public.hccms_journal_lines enable row level security;
alter table public.hccms_budgets enable row level security;
alter table public.hccms_budget_lines enable row level security;

-- Accounting periods
drop policy if exists hccms_periods_select on public.hccms_accounting_periods;
create policy hccms_periods_select on public.hccms_accounting_periods
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.reports', branch_id)
);
drop policy if exists hccms_periods_manage on public.hccms_accounting_periods;
create policy hccms_periods_manage on public.hccms_accounting_periods
for all to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
) with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
);

-- Journal entries
drop policy if exists hccms_journal_select on public.hccms_journal_entries;
create policy hccms_journal_select on public.hccms_journal_entries
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.view', branch_id)
);
drop policy if exists hccms_journal_insert on public.hccms_journal_entries;
create policy hccms_journal_insert on public.hccms_journal_entries
for insert to authenticated with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.transaction.create', branch_id)
);
drop policy if exists hccms_journal_update on public.hccms_journal_entries;
create policy hccms_journal_update on public.hccms_journal_entries
for update to authenticated using (
  org_id = public.hccms_current_org_id()
  and status = 'draft'
  and public.hccms_has_permission('finance.transaction.post', branch_id)
) with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.transaction.post', branch_id)
);

-- Journal lines: access follows the parent journal entry's organization and branch.
drop policy if exists hccms_journal_lines_select on public.hccms_journal_lines;
create policy hccms_journal_lines_select on public.hccms_journal_lines
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_journal_entries j
    where j.id = journal_entry_id
      and j.org_id = org_id
      and public.hccms_has_permission('finance.view', j.branch_id)
  )
);
drop policy if exists hccms_journal_lines_insert on public.hccms_journal_lines;
create policy hccms_journal_lines_insert on public.hccms_journal_lines
for insert to authenticated with check (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_journal_entries j
    where j.id = journal_entry_id
      and j.org_id = org_id
      and j.status = 'draft'
      and public.hccms_has_permission('finance.transaction.create', j.branch_id)
  )
);
drop policy if exists hccms_journal_lines_update on public.hccms_journal_lines;
create policy hccms_journal_lines_update on public.hccms_journal_lines
for update to authenticated using (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_journal_entries j
    where j.id = journal_entry_id
      and j.org_id = org_id
      and j.status = 'draft'
      and public.hccms_has_permission('finance.transaction.create', j.branch_id)
  )
) with check (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_journal_entries j
    where j.id = journal_entry_id
      and j.org_id = org_id
      and j.status = 'draft'
      and public.hccms_has_permission('finance.transaction.create', j.branch_id)
  )
);

-- Budgets
drop policy if exists hccms_budgets_select on public.hccms_budgets;
create policy hccms_budgets_select on public.hccms_budgets
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.view', branch_id)
);
drop policy if exists hccms_budgets_insert on public.hccms_budgets;
create policy hccms_budgets_insert on public.hccms_budgets
for insert to authenticated with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
);
drop policy if exists hccms_budgets_update on public.hccms_budgets;
create policy hccms_budgets_update on public.hccms_budgets
for update to authenticated using (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
) with check (
  org_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.manage_settings', branch_id)
);

-- Budget lines follow parent budget access.
drop policy if exists hccms_budget_lines_select on public.hccms_budget_lines;
create policy hccms_budget_lines_select on public.hccms_budget_lines
for select to authenticated using (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_budgets b
    where b.id = budget_id and b.org_id = org_id
      and public.hccms_has_permission('finance.view', b.branch_id)
  )
);
drop policy if exists hccms_budget_lines_write on public.hccms_budget_lines;
create policy hccms_budget_lines_write on public.hccms_budget_lines
for all to authenticated using (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_budgets b
    where b.id = budget_id and b.org_id = org_id
      and b.status in ('draft','rejected')
      and public.hccms_has_permission('finance.manage_settings', b.branch_id)
  )
) with check (
  org_id = public.hccms_current_org_id()
  and exists (
    select 1 from public.hccms_budgets b
    where b.id = budget_id and b.org_id = org_id
      and b.status in ('draft','rejected')
      and public.hccms_has_permission('finance.manage_settings', b.branch_id)
  )
);

-- This migration creates the accounting data model and RLS foundation.
-- Posting validation (debits = credits), period locking enforcement,
-- and statement/report aggregation must be implemented in trusted RPCs
-- before using the ledger for live statutory or audited accounts.
