-- HCCMS 7.1: Journal posting engine and financial statement views
-- Requires Finance 7.0 migration 0006 and Finance 6.0 permission functions.

-- Prevent edits to posted journal headers.
create or replace function public.hccms_guard_posted_journal()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status in ('posted','reversed') then
    raise exception 'Posted or reversed journal entries are immutable. Create a reversal instead.';
  end if;
  return new;
end;
$$;

drop trigger if exists hccms_journal_header_immutable on public.hccms_journal_entries;
create trigger hccms_journal_header_immutable
before update or delete on public.hccms_journal_entries
for each row execute function public.hccms_guard_posted_journal();

-- Prevent editing journal lines after their parent journal is posted/reversed.
create or replace function public.hccms_guard_posted_journal_line()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_journal_id uuid;
  v_status text;
begin
  v_journal_id := case when tg_op = 'DELETE' then old.journal_entry_id else new.journal_entry_id end;

  select status into v_status
  from public.hccms_journal_entries
  where id = v_journal_id
  for update;

  if v_status is null then
    raise exception 'Journal entry does not exist.';
  end if;
  if v_status <> 'draft' then
    raise exception 'Journal lines can only be changed while the journal is a draft.';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists hccms_journal_lines_immutable on public.hccms_journal_lines;
create trigger hccms_journal_lines_immutable
before insert or update or delete on public.hccms_journal_lines
for each row execute function public.hccms_guard_posted_journal_line();

-- Validate and post a journal atomically.
create or replace function public.hccms_post_journal_entry(p_journal_entry_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_journal public.hccms_journal_entries%rowtype;
  v_line_count integer;
  v_debits numeric(14,2);
  v_credits numeric(14,2);
  v_invalid_accounts integer;
begin
  select * into v_journal
  from public.hccms_journal_entries
  where id = p_journal_entry_id
    and org_id = public.hccms_current_org_id()
  for update;

  if not found then
    raise exception 'Journal entry not found in your organization.';
  end if;

  if not public.hccms_has_permission('finance.transaction.post', v_journal.branch_id) then
    raise exception 'You do not have permission to post journal entries.';
  end if;

  if v_journal.status <> 'draft' then
    raise exception 'Only draft journal entries can be posted.';
  end if;

  if v_journal.period_id is not null and not exists (
    select 1 from public.hccms_accounting_periods p
    where p.id = v_journal.period_id
      and p.org_id = v_journal.org_id
      and p.status = 'open'
      and v_journal.journal_date between p.start_date and p.end_date
  ) then
    raise exception 'The accounting period is missing, closed, locked, or does not contain the journal date.';
  end if;

  select count(*), coalesce(sum(debit),0), coalesce(sum(credit),0)
  into v_line_count, v_debits, v_credits
  from public.hccms_journal_lines
  where journal_entry_id = p_journal_entry_id
    and org_id = v_journal.org_id;

  if v_line_count < 2 then
    raise exception 'A journal must contain at least two lines.';
  end if;

  if v_debits <= 0 or v_credits <= 0 or v_debits <> v_credits then
    raise exception 'Journal is unbalanced. Total debits must equal total credits and both must be greater than zero.';
  end if;

  select count(*) into v_invalid_accounts
  from public.hccms_journal_lines l
  left join public.hccms_finance_accounts a
    on a.id = l.account_id
   and a.org_id = l.org_id
  where l.journal_entry_id = p_journal_entry_id
    and (a.id is null or a.is_active = false);

  if v_invalid_accounts > 0 then
    raise exception 'One or more journal lines reference an inactive or foreign-organization account.';
  end if;

  if exists (
    select 1 from public.hccms_journal_lines l
    where l.journal_entry_id = p_journal_entry_id
      and l.org_id <> v_journal.org_id
  ) then
    raise exception 'Journal lines must belong to the same organization as the journal.';
  end if;

  update public.hccms_journal_entries
  set status = 'posted',
      posted_at = now(),
      posted_by = auth.uid()
  where id = p_journal_entry_id;

  insert into public.hccms_finance_audit (
    org_id, actor_id, entity_type, entity_id, action, details
  ) values (
    v_journal.org_id, auth.uid(), 'journal_entry', p_journal_entry_id, 'posted',
    jsonb_build_object('debits', v_debits, 'credits', v_credits, 'journal_number', v_journal.journal_number)
  );

  return p_journal_entry_id;
end;
$$;

revoke all on function public.hccms_post_journal_entry(uuid) from public;
grant execute on function public.hccms_post_journal_entry(uuid) to authenticated;

-- Views run with caller privileges so underlying RLS remains in force.
create or replace view public.hccms_trial_balance
with (security_invoker = true)
as
select
  j.org_id,
  j.branch_id,
  a.id as account_id,
  a.code as account_code,
  a.name as account_name,
  a.account_type,
  coalesce(sum(l.debit),0)::numeric(14,2) as total_debits,
  coalesce(sum(l.credit),0)::numeric(14,2) as total_credits,
  (coalesce(sum(l.debit),0) - coalesce(sum(l.credit),0))::numeric(14,2) as net_balance
from public.hccms_journal_entries j
join public.hccms_journal_lines l on l.journal_entry_id = j.id and l.org_id = j.org_id
join public.hccms_finance_accounts a on a.id = l.account_id and a.org_id = j.org_id
where j.status = 'posted'
group by j.org_id, j.branch_id, a.id, a.code, a.name, a.account_type;

create or replace view public.hccms_income_statement
with (security_invoker = true)
as
select
  org_id,
  branch_id,
  account_id,
  account_code,
  account_name,
  account_type,
  total_debits,
  total_credits,
  case when account_type = 'income' then total_credits - total_debits
       when account_type = 'expense' then total_debits - total_credits
       else 0 end::numeric(14,2) as statement_amount
from public.hccms_trial_balance
where account_type in ('income','expense');

create or replace view public.hccms_balance_sheet
with (security_invoker = true)
as
select
  org_id,
  branch_id,
  account_id,
  account_code,
  account_name,
  account_type,
  total_debits,
  total_credits,
  case when account_type = 'asset' then total_debits - total_credits
       when account_type in ('liability','equity') then total_credits - total_debits
       else 0 end::numeric(14,2) as statement_amount
from public.hccms_trial_balance
where account_type in ('asset','liability','equity');

grant select on public.hccms_trial_balance to authenticated;
grant select on public.hccms_income_statement to authenticated;
grant select on public.hccms_balance_sheet to authenticated;

-- Journal entries and lines are intentionally not directly deletable by clients.
-- Draft journal deletion/reversal should be implemented through controlled RPCs.
