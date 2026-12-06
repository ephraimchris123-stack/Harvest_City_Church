-- HCCMS 6.0: Finance and Giving foundation
create table if not exists public.hccms_finance_accounts (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, branch_id uuid references public.branches(id) on delete set null,
  code text not null, name text not null, account_type text not null check (account_type in ('asset','liability','equity','income','expense')),
  description text, is_active boolean not null default true, created_at timestamptz not null default now(), created_by uuid,
  unique(org_id, code)
);
create table if not exists public.hccms_finance_funds (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, branch_id uuid references public.branches(id) on delete set null,
  name text not null, fund_type text not null default 'general' check (fund_type in ('general','missions','building','welfare','youth','other')),
  restricted boolean not null default false, is_active boolean not null default true, created_at timestamptz not null default now(), created_by uuid
);
create table if not exists public.hccms_finance_transactions (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, branch_id uuid references public.branches(id) on delete set null,
  transaction_number text not null, transaction_type text not null check (transaction_type in ('income','expense','transfer','adjustment')),
  transaction_date date not null default current_date, amount numeric(14,2) not null check (amount > 0), currency text not null default 'GHS',
  account_id uuid references public.hccms_finance_accounts(id), fund_id uuid references public.hccms_finance_funds(id),
  payment_method text check (payment_method in ('cash','mobile_money','bank_transfer','cheque','card','other')),
  reference text, payer_payee text, description text not null, status text not null default 'posted' check (status in ('draft','pending_approval','approved','posted','rejected','reversed')),
  recorded_by uuid, approved_by uuid, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(org_id, transaction_number)
);
create table if not exists public.hccms_finance_giving (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, branch_id uuid references public.branches(id) on delete set null,
  transaction_id uuid references public.hccms_finance_transactions(id) on delete set null,
  member_id uuid references public.members(id) on delete set null, donor_name text, donor_phone text, giving_type text not null default 'offering',
  amount numeric(14,2) not null check (amount > 0), giving_date date not null default current_date, fund_id uuid references public.hccms_finance_funds(id),
  payment_method text, anonymous boolean not null default false, receipt_number text, notes text, created_at timestamptz not null default now(), created_by uuid
);
create table if not exists public.hccms_finance_approvals (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, transaction_id uuid not null references public.hccms_finance_transactions(id) on delete cascade,
  requested_by uuid, approver_id uuid, decision text not null default 'pending' check (decision in ('pending','approved','rejected')),
  comments text, decided_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.hccms_finance_reconciliations (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, branch_id uuid references public.branches(id) on delete set null,
  account_id uuid references public.hccms_finance_accounts(id), statement_date date not null, statement_balance numeric(14,2) not null,
  book_balance numeric(14,2) not null, difference numeric(14,2) generated always as (statement_balance-book_balance) stored,
  status text not null default 'open' check (status in ('open','reconciled','reviewed')), notes text, created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.hccms_finance_audit (
  id uuid primary key default gen_random_uuid(), org_id uuid not null, actor_id uuid, entity_type text not null, entity_id uuid,
  action text not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index if not exists hccms_fin_tx_org_date_idx on public.hccms_finance_transactions(org_id, transaction_date desc);
create index if not exists hccms_fin_giving_org_date_idx on public.hccms_finance_giving(org_id, giving_date desc);
create index if not exists hccms_fin_approvals_org_decision_idx on public.hccms_finance_approvals(org_id, decision);

-- All finance records are organization-scoped. Permission checks are additionally enforced in server actions.
do $$ declare t text; begin
 foreach t in array array['hccms_finance_accounts','hccms_finance_funds','hccms_finance_transactions','hccms_finance_giving','hccms_finance_approvals','hccms_finance_reconciliations','hccms_finance_audit'] loop
  execute format('alter table public.%I enable row level security', t);
  execute format('drop policy if exists %I on public.%I', t||'_org_select', t);
  execute format('create policy %I on public.%I for select to authenticated using (org_id = public.hccms_current_org_id())', t||'_org_select', t);
  execute format('drop policy if exists %I on public.%I', t||'_org_insert', t);
  execute format('create policy %I on public.%I for insert to authenticated with check (org_id = public.hccms_current_org_id())', t||'_org_insert', t);
  execute format('drop policy if exists %I on public.%I', t||'_org_update', t);
  execute format('create policy %I on public.%I for update to authenticated using (org_id = public.hccms_current_org_id()) with check (org_id = public.hccms_current_org_id())', t||'_org_update', t);
 end loop;
end $$;
