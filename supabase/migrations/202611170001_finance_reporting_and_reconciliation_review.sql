-- HCCMS finance reporting and reconciliation review upgrade.
-- Requires the earlier finance_payment_reconciliations migration.

create index if not exists finance_transactions_org_branch_date_status_idx
on public.finance_transactions (organization_id, branch_id, transaction_date, status);

create index if not exists audit_logs_org_branch_occurred_idx
on public.audit_logs (organization_id, branch_id, occurred_at desc);

create or replace function public.hccms_get_finance_report(
  p_start_date date, p_end_date date, p_branch_id uuid default null
)
returns table (
  transaction_type text, payment_method text, transaction_count bigint, total_amount numeric
)
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_org_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'Invalid reporting period';
  end if;
  v_org_id := public.hccms_current_org_id();
  if v_org_id is null then raise exception 'Organization context not found'; end if;
  if not public.hccms_has_permission('finance.reports', p_branch_id) then
    raise exception 'You do not have permission to view financial reports';
  end if;

  return query
  select t.transaction_type::text, t.payment_method::text,
         count(*)::bigint, coalesce(sum(t.total_amount), 0)::numeric
  from public.finance_transactions t
  where t.organization_id = v_org_id
    and t.status = 'posted'
    and t.transaction_date between p_start_date and p_end_date
    and (p_branch_id is null or t.branch_id = p_branch_id)
    and t.transaction_type in ('income', 'expense')
  group by t.transaction_type, t.payment_method
  order by t.transaction_type, t.payment_method;
end;
$$;

revoke all on function public.hccms_get_finance_report(date,date,uuid) from public, anon;
grant execute on function public.hccms_get_finance_report(date,date,uuid) to authenticated;

create or replace function public.hccms_review_payment_reconciliation(
  p_reconciliation_id uuid, p_notes text default null
)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_org_id uuid;
  v_branch_id uuid;
  v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_org_id := public.hccms_current_org_id();

  select r.branch_id, r.status into v_branch_id, v_status
  from public.finance_payment_reconciliations r
  where r.id = p_reconciliation_id and r.organization_id = v_org_id
  for update;

  if not found then raise exception 'Reconciliation record not found'; end if;
  if not (
    public.hccms_has_permission('finance.approve_expense', v_branch_id)
    or public.hccms_is_org_admin(v_org_id)
  ) then raise exception 'You are not authorised to review reconciliations'; end if;
  if v_status <> 'submitted' then raise exception 'Only submitted reconciliations can be reviewed'; end if;

  update public.finance_payment_reconciliations
  set status = 'reviewed', reviewed_by = auth.uid(), reviewed_at = now(),
      notes = case
        when nullif(trim(coalesce(p_notes, '')), '') is null then notes
        when nullif(trim(coalesce(notes, '')), '') is null then trim(p_notes)
        else notes || E'\\n' || trim(p_notes)
      end
  where id = p_reconciliation_id and organization_id = v_org_id;

  insert into public.audit_logs (
    organization_id, branch_id, actor_user_id, action, entity_table,
    entity_id, occurred_at, metadata
  ) values (
    v_org_id, v_branch_id, auth.uid(), 'finance_reconciliation_reviewed',
    'finance_payment_reconciliations', p_reconciliation_id, now(),
    jsonb_build_object('status_before', 'submitted', 'status_after', 'reviewed')
  );
  return p_reconciliation_id;
end;
$$;

revoke all on function public.hccms_review_payment_reconciliation(uuid,text) from public, anon;
grant execute on function public.hccms_review_payment_reconciliation(uuid,text) to authenticated;
