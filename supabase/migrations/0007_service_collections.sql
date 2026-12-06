-- HCCMS Finance 6.0 integration: service collections
-- Additive migration. Uses existing public.services and Finance 6.0 ledger tables.

create table if not exists public.service_collections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null references public.branches(id),
  service_id uuid not null references public.services(id),
  transaction_id uuid not null unique references public.hccms_finance_transactions(id),
  transaction_date date not null default current_date,
  tithes numeric(14,2) not null default 0 check (tithes >= 0),
  offerings numeric(14,2) not null default 0 check (offerings >= 0),
  total_amount numeric(14,2) generated always as (tithes + offerings) stored,
  payment_method text not null default 'cash'
    check (payment_method in ('cash','mobile_money','bank_transfer','cheque','card','other')),
  reference_number text not null unique,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint service_collections_positive_total check (tithes + offerings > 0)
);

create index if not exists service_collections_org_date_idx
  on public.service_collections(organization_id, transaction_date desc);
create index if not exists service_collections_service_idx
  on public.service_collections(service_id);

alter table public.service_collections enable row level security;

drop policy if exists service_collections_select on public.service_collections;
create policy service_collections_select on public.service_collections
for select to authenticated using (
  organization_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.view', branch_id)
);

drop policy if exists service_collections_insert on public.service_collections;
create policy service_collections_insert on public.service_collections
for insert to authenticated with check (
  organization_id = public.hccms_current_org_id()
  and public.hccms_has_permission('finance.record_income', branch_id)
);

-- Atomic transaction + collection + audit write. Called only by authenticated users
-- and rechecks organization and branch permission inside the database.
create or replace function public.hccms_record_service_collection(
  p_org_id uuid,
  p_branch_id uuid,
  p_service_id uuid,
  p_transaction_date date,
  p_tithes numeric,
  p_offerings numeric,
  p_payment_method text,
  p_notes text,
  p_user_id uuid,
  p_transaction_number text,
  p_receipt_number text
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transaction_id uuid;
  v_collection_id uuid;
  v_total numeric(14,2);
begin
  if p_org_id <> public.hccms_current_org_id() then
    raise exception 'Organization mismatch.';
  end if;
  if not public.hccms_has_permission('finance.record_income', p_branch_id) then
    raise exception 'You do not have permission to record service collections.';
  end if;
  if p_tithes < 0 or p_offerings < 0 then
    raise exception 'Collection amounts cannot be negative.';
  end if;
  v_total := p_tithes + p_offerings;
  if v_total <= 0 then
    raise exception 'Collection total must be greater than zero.';
  end if;
  if not exists (
    select 1 from public.services s
    where s.id = p_service_id
      and s.organization_id = p_org_id
      and s.branch_id = p_branch_id
  ) then
    raise exception 'Service does not belong to the selected organization and branch.';
  end if;

  insert into public.hccms_finance_transactions (
    org_id, branch_id, transaction_number, transaction_type, transaction_date,
    amount, currency, payment_method, payer_payee, description, status, recorded_by
  ) values (
    p_org_id, p_branch_id, p_transaction_number, 'income', p_transaction_date,
    v_total, 'GHS', p_payment_method, 'Church service collection',
    'Service collection: tithes and offerings', 'posted', p_user_id
  ) returning id into v_transaction_id;

  insert into public.service_collections (
    organization_id, branch_id, service_id, transaction_id, transaction_date,
    tithes, offerings, payment_method, reference_number, notes, created_by
  ) values (
    p_org_id, p_branch_id, p_service_id, v_transaction_id, p_transaction_date,
    p_tithes, p_offerings, p_payment_method, p_receipt_number, p_notes, p_user_id
  ) returning id into v_collection_id;

  insert into public.hccms_finance_audit (
    org_id, actor_id, entity_type, entity_id, action, details
  ) values (
    p_org_id, p_user_id, 'service_collection', v_collection_id, 'recorded',
    jsonb_build_object('transaction_id', v_transaction_id, 'total_amount', v_total,
      'tithes', p_tithes, 'offerings', p_offerings)
  );

  return v_collection_id;
end;
$$;

revoke all on function public.hccms_record_service_collection(
  uuid,uuid,uuid,date,numeric,numeric,text,text,uuid,text,text
) from public;
grant execute on function public.hccms_record_service_collection(
  uuid,uuid,uuid,date,numeric,numeric,text,text,uuid,text,text
) to authenticated;
