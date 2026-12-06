-- HCCMS Finance 7.2: controlled period and budget workflows
-- Requires migrations 0006 (accounting/budget schema) and 0008 (posting engine/views).

create or replace function public.hccms_set_accounting_period_status(
  p_period_id uuid,
  p_new_status text
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_period public.hccms_accounting_periods%rowtype;
  v_drafts integer;
begin
  if p_new_status not in ('closed','locked') then
    raise exception 'Only close or lock actions are supported.';
  end if;
  select * into v_period
  from public.hccms_accounting_periods
  where id = p_period_id and org_id = public.hccms_current_org_id()
  for update;
  if not found then raise exception 'Accounting period not found or inaccessible.'; end if;
  if not public.hccms_has_permission('finance.manage_settings', v_period.branch_id) then
    raise exception 'You do not have permission to manage accounting periods.';
  end if;
  if p_new_status = 'closed' then
    if v_period.status <> 'open' then raise exception 'Only open periods can be closed.'; end if;
    select count(*) into v_drafts
    from public.hccms_journal_entries j
    where j.org_id = v_period.org_id
      and (v_period.branch_id is null or j.branch_id = v_period.branch_id)
      and j.journal_date between v_period.start_date and v_period.end_date
      and j.status = 'draft';
    if v_drafts > 0 then
      raise exception 'Cannot close this period while % draft journal(s) remain.', v_drafts;
    end if;
    update public.hccms_accounting_periods
      set status = 'closed', closed_at = now(), closed_by = auth.uid()
      where id = p_period_id;
  else
    if v_period.status <> 'closed' then raise exception 'Only closed periods can be locked.'; end if;
    update public.hccms_accounting_periods set status = 'locked' where id = p_period_id;
  end if;
  return p_period_id;
end;
$$;

create or replace function public.hccms_set_budget_status(
  p_budget_id uuid,
  p_new_status text
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_budget public.hccms_budgets%rowtype;
begin
  if p_new_status not in ('submitted','approved','rejected','closed') then
    raise exception 'Unsupported budget status.';
  end if;
  select * into v_budget
  from public.hccms_budgets
  where id = p_budget_id and org_id = public.hccms_current_org_id()
  for update;
  if not found then raise exception 'Budget not found or inaccessible.'; end if;
  if not public.hccms_has_permission('finance.manage_settings', v_budget.branch_id) then
    raise exception 'You do not have permission to manage budgets.';
  end if;
  if p_new_status = 'submitted' and v_budget.status not in ('draft','rejected') then
    raise exception 'Only draft or rejected budgets can be submitted.';
  elsif p_new_status in ('approved','rejected') and v_budget.status <> 'submitted' then
    raise exception 'Only submitted budgets can be approved or rejected.';
  elsif p_new_status = 'closed' and v_budget.status <> 'approved' then
    raise exception 'Only approved budgets can be closed.';
  end if;
  update public.hccms_budgets
    set status = p_new_status,
        submitted_at = case when p_new_status = 'submitted' then now() else submitted_at end,
        approved_at = case when p_new_status = 'approved' then now() else approved_at end,
        approved_by = case when p_new_status = 'approved' then auth.uid() else approved_by end
    where id = p_budget_id;
  return p_budget_id;
end;
$$;

revoke all on function public.hccms_set_accounting_period_status(uuid,text) from public;
revoke all on function public.hccms_set_budget_status(uuid,text) from public;
grant execute on function public.hccms_set_accounting_period_status(uuid,text) to authenticated;
grant execute on function public.hccms_set_budget_status(uuid,text) to authenticated;
