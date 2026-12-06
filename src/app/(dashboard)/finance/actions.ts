'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

async function context() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: orgId } = await supabase.rpc('hccms_current_org_id');
  if (!auth.user || !orgId) throw new Error('Sign in and select an organization first.');
  return { supabase, user: auth.user, orgId };
}

const val = (fd: FormData, key: string) => String(fd.get(key) || '').trim();
const today = () => new Date().toISOString().slice(0, 10);

async function requireFinancePermission(supabase: any, permission: string, branchId: string | null) {
  const { data, error } = await supabase.rpc('hccms_has_permission', {
    required_permission: permission,
    target_branch: branchId,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('You do not have permission to perform this finance operation.');
}

export async function recordGiving(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const amount = Number(val(fd, 'amount'));
    const branch = val(fd, 'branch_id') || null;
    if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter a valid amount greater than zero.' };
    await requireFinancePermission(supabase, 'finance.record_income', branch);
    const date = val(fd, 'giving_date') || today();
    const { data: tx, error: txErr } = await supabase.from('hccms_finance_transactions').insert({
      org_id: orgId, branch_id: branch, transaction_number: `GIV-${Date.now()}`,
      transaction_type: 'income', transaction_date: date, amount, currency: 'GHS',
      fund_id: val(fd, 'fund_id') || null, payment_method: val(fd, 'payment_method') || 'cash',
      payer_payee: val(fd, 'donor_name') || 'Anonymous donor',
      description: `Giving: ${val(fd, 'giving_type') || 'Offering'}`,
      status: 'posted', recorded_by: user.id,
    }).select('id').single();
    if (txErr) return { error: txErr.message };
    const { error } = await supabase.from('hccms_finance_giving').insert({
      org_id: orgId, branch_id: branch, transaction_id: tx.id,
      member_id: val(fd, 'member_id') || null, donor_name: val(fd, 'donor_name') || null,
      donor_phone: val(fd, 'donor_phone') || null, giving_type: val(fd, 'giving_type') || 'offering',
      amount, giving_date: date, fund_id: val(fd, 'fund_id') || null,
      payment_method: val(fd, 'payment_method') || 'cash', anonymous: fd.get('anonymous') === 'on',
      receipt_number: `RCT-${Date.now()}`, notes: val(fd, 'notes') || null, created_by: user.id,
    });
    if (error) return { error: `Transaction ${tx.id} was created, but the giving record failed: ${error.message}` };
    await supabase.from('hccms_finance_audit').insert({
      org_id: orgId, actor_id: user.id, entity_type: 'giving', entity_id: tx.id,
      action: 'recorded', details: { amount, giving_type: val(fd, 'giving_type') },
    });
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to record giving.' }; }
}

export async function recordExpense(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const amount = Number(val(fd, 'amount'));
    const branch = val(fd, 'branch_id') || null;
    if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter a valid amount greater than zero.' };
    await requireFinancePermission(supabase, 'finance.record_expense', branch);
    const { data: tx, error } = await supabase.from('hccms_finance_transactions').insert({
      org_id: orgId, branch_id: branch, transaction_number: `EXP-${Date.now()}`,
      transaction_type: 'expense', transaction_date: val(fd, 'transaction_date') || today(),
      amount, currency: 'GHS', account_id: val(fd, 'account_id') || null,
      fund_id: val(fd, 'fund_id') || null, payment_method: val(fd, 'payment_method') || 'cash',
      reference: val(fd, 'reference') || null, payer_payee: val(fd, 'payee'),
      description: val(fd, 'description'), status: 'pending_approval', recorded_by: user.id,
    }).select('id').single();
    if (error) return { error: error.message };
    const approval = await supabase.from('hccms_finance_approvals').insert({
      org_id: orgId, transaction_id: tx.id, requested_by: user.id,
    });
    if (approval.error) return { error: `Expense ${tx.id} was created, but its approval request failed: ${approval.error.message}` };
    await supabase.from('hccms_finance_audit').insert({
      org_id: orgId, actor_id: user.id, entity_type: 'expense', entity_id: tx.id,
      action: 'submitted_for_approval', details: { amount, payee: val(fd, 'payee') },
    });
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to submit expense.' }; }
}

export async function saveFund(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const name = val(fd, 'name');
    const branch = val(fd, 'branch_id') || null;
    if (!name) return { error: 'Fund name is required.' };
    await requireFinancePermission(supabase, 'finance.funds.manage', branch);
    const { error } = await supabase.from('hccms_finance_funds').insert({
      org_id: orgId, branch_id: branch, name, fund_type: val(fd, 'fund_type') || 'general',
      restricted: fd.get('restricted') === 'on', created_by: user.id,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to save fund.' }; }
}

export async function createPaymentReconciliation(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const statementDate = val(fd, 'statement_date');
    const statementBalance = Number(val(fd, 'statement_balance'));
    const bookBalance = Number(val(fd, 'book_balance'));
    if (!statementDate) return { error: 'Statement date is required.' };
    if (!Number.isFinite(statementBalance) || !Number.isFinite(bookBalance)) return { error: 'Enter valid statement and book balances.' };
    await requireFinancePermission(supabase, 'finance.reconciliation.manage', branchId);
    const { data, error } = await supabase.from('hccms_finance_reconciliations').insert({
      org_id: orgId, branch_id: branchId, account_id: val(fd, 'account_id') || null,
      statement_date: statementDate, statement_balance: statementBalance,
      book_balance: bookBalance, notes: val(fd, 'notes') || null,
      status: 'open', created_by: user.id,
    }).select('id').single();
    if (error) return { error: error.message };
    await supabase.from('hccms_finance_audit').insert({
      org_id: orgId, actor_id: user.id, entity_type: 'reconciliation',
      entity_id: data.id, action: 'created',
      details: { statement_balance: statementBalance, book_balance: bookBalance, statement_date: statementDate },
    });
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to create reconciliation.' }; }
}

export async function createChurchService(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const name = val(fd, 'name');
    const serviceType = val(fd, 'service_type');
    const startsAt = val(fd, 'starts_at');
    const branchId = val(fd, 'branch_id');
    if (!name || !serviceType || !startsAt || !branchId) return { error: 'Complete all required service details.' };
    await requireFinancePermission(supabase, 'finance.record_income', branchId);
    const { error } = await supabase.from('services').insert({
      organization_id: orgId, branch_id: branchId, name,
      service_type: serviceType, starts_at: new Date(startsAt).toISOString(),
      created_by: user.id,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to create church service.' }; }
}

export async function recordServiceCollection(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const serviceId = val(fd, 'service_id');
    const date = val(fd, 'transaction_date') || today();
    const tithes = Number(val(fd, 'tithes') || 0);
    const offerings = Number(val(fd, 'offerings') || 0);
    const total = tithes + offerings;
    if (!serviceId || !branchId) return { error: 'Select a church service and branch.' };
    if (!Number.isFinite(total) || total <= 0 || tithes < 0 || offerings < 0) return { error: 'Enter a valid collection amount.' };
    await requireFinancePermission(supabase, 'finance.record_income', branchId);
    const { data: service, error: serviceError } = await supabase.from('services')
      .select('id,branch_id,organization_id').eq('id', serviceId).eq('organization_id', orgId).single();
    if (serviceError || !service || service.branch_id !== branchId) return { error: 'The selected service does not belong to this organization and branch.' };
    const { data, error } = await supabase.rpc('hccms_record_service_collection', {
      p_org_id: orgId, p_branch_id: branchId, p_service_id: serviceId,
      p_transaction_date: date, p_tithes: tithes, p_offerings: offerings,
      p_payment_method: val(fd, 'payment_method') || 'cash',
      p_notes: val(fd, 'notes') || null, p_user_id: user.id,
      p_transaction_number: `SVC-${Date.now()}`, p_receipt_number: `SR-${Date.now()}`,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true, collectionId: data };
  } catch (e: any) { return { error: e.message || 'Unable to record service collection.' }; }
}

export async function createJournalEntry(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const date = val(fd, 'journal_date') || today();
    const description = val(fd, 'description');
    const raw = val(fd, 'lines_json');
    if (!description || !raw) return { error: 'Enter a description and at least two journal lines.' };
    await requireFinancePermission(supabase, 'finance.transaction.create', branchId);
    let lines: Array<{account_id:string; description?:string; debit:number; credit:number; fund_id?:string|null}>;
    try { lines = JSON.parse(raw); } catch { return { error: 'Journal lines could not be read.' }; }
    if (!Array.isArray(lines) || lines.length < 2) return { error: 'A journal requires at least two lines.' };
    for (const line of lines) {
      if (!line.account_id || !Number.isFinite(Number(line.debit)) || !Number.isFinite(Number(line.credit)) || Number(line.debit) < 0 || Number(line.credit) < 0 || !((Number(line.debit) > 0 && Number(line.credit) === 0) || (Number(line.credit) > 0 && Number(line.debit) === 0))) {
        return { error: 'Each journal line must select an account and contain either a positive debit or a positive credit, not both.' };
      }
    }
    const accountIds = [...new Set(lines.map(x => x.account_id))];
    const { data: validAccounts, error: accountError } = await supabase.from('hccms_finance_accounts')
      .select('id').eq('org_id', orgId).eq('is_active', true).in('id', accountIds);
    if (accountError) return { error: accountError.message };
    if ((validAccounts || []).length !== accountIds.length) return { error: 'One or more accounts are inactive or do not belong to this organization.' };
    const journalNumber = `JRN-${Date.now()}`;
    const { data: journal, error: journalError } = await supabase.from('hccms_journal_entries').insert({
      org_id: orgId, branch_id: branchId, period_id: val(fd, 'period_id') || null,
      journal_number: journalNumber, journal_date: date, description,
      source_type: 'manual', status: 'draft', created_by: user.id,
    }).select('id').single();
    if (journalError) return { error: journalError.message };
    const payload = lines.map(line => ({
      org_id: orgId, journal_entry_id: journal.id, account_id: line.account_id,
      fund_id: line.fund_id || null, description: line.description || description,
      debit: Number(line.debit), credit: Number(line.credit),
    }));
    const { error: lineError } = await supabase.from('hccms_journal_lines').insert(payload);
    if (lineError) return { error: `Draft ${journalNumber} was created but its lines failed: ${lineError.message}` };
    await supabase.from('hccms_finance_audit').insert({
      org_id: orgId, actor_id: user.id, entity_type: 'journal_entry', entity_id: journal.id,
      action: 'draft_created', details: { journal_number: journalNumber, line_count: lines.length },
    });
    revalidatePath('/finance');
    return { success: true, journalNumber };
  } catch (e: any) { return { error: e.message || 'Unable to create journal entry.' }; }
}

export async function postJournalEntry(journalId: string) {
  try {
    if (!journalId) return { error: 'Journal entry is required.' };
    const { supabase } = await context();
    const { error } = await supabase.rpc('hccms_post_journal_entry', { p_journal_entry_id: journalId });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to post journal entry.' }; }
}

export async function createAccountingPeriod(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const name = val(fd, 'period_name');
    const startDate = val(fd, 'start_date');
    const endDate = val(fd, 'end_date');
    if (!name || !startDate || !endDate || endDate < startDate) return { error: 'Enter a period name and valid date range.' };
    await requireFinancePermission(supabase, 'finance.manage_settings', branchId);
    const { error } = await supabase.from('hccms_accounting_periods').insert({
      org_id: orgId, branch_id: branchId, period_name: name,
      start_date: startDate, end_date: endDate, status: 'open', created_by: user.id,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to create accounting period.' }; }
}

export async function changeAccountingPeriodStatus(periodId: string, status: 'closed'|'locked') {
  try {
    const { supabase } = await context();
    const { error } = await supabase.rpc('hccms_set_accounting_period_status', { p_period_id: periodId, p_new_status: status });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to update accounting period.' }; }
}

export async function createBudget(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const name = val(fd, 'budget_name');
    const fiscalYear = Number(val(fd, 'fiscal_year'));
    const raw = val(fd, 'lines_json');
    if (!name || !Number.isInteger(fiscalYear) || fiscalYear < 2000 || fiscalYear > 2200 || !raw) return { error: 'Enter a budget name, valid fiscal year and at least one budget line.' };
    await requireFinancePermission(supabase, 'finance.manage_settings', branchId);
    let lines: Array<{account_id:string; fund_id?:string|null; period_month:number; amount:number; notes?:string}>;
    try { lines = JSON.parse(raw); } catch { return { error: 'Budget lines could not be read.' }; }
    if (!Array.isArray(lines) || lines.length === 0 || lines.some(x => !x.account_id || !Number.isInteger(Number(x.period_month)) || Number(x.period_month) < 1 || Number(x.period_month) > 12 || !Number.isFinite(Number(x.amount)) || Number(x.amount) < 0)) return { error: 'Each budget line needs an account, month 1–12 and a non-negative amount.' };
    const accountIds = [...new Set(lines.map(x => x.account_id))];
    const { data: validAccounts, error: accountError } = await supabase.from('hccms_finance_accounts').select('id').eq('org_id', orgId).in('id', accountIds);
    if (accountError) return { error: accountError.message };
    if ((validAccounts || []).length !== accountIds.length) return { error: 'One or more accounts do not belong to this organization.' };
    const total = lines.reduce((sum, line) => sum + Number(line.amount), 0);
    const { data: budget, error } = await supabase.from('hccms_budgets').insert({
      org_id: orgId, branch_id: branchId, budget_name: name, fiscal_year: fiscalYear,
      total_amount: total, notes: val(fd, 'notes') || null, status: 'draft', created_by: user.id,
    }).select('id').single();
    if (error) return { error: error.message };
    const { error: lineError } = await supabase.from('hccms_budget_lines').insert(lines.map(line => ({
      org_id: orgId, budget_id: budget.id, account_id: line.account_id,
      fund_id: line.fund_id || null, period_month: Number(line.period_month), amount: Number(line.amount), notes: line.notes || null,
    })));
    if (lineError) return { error: `Budget was created but its lines failed: ${lineError.message}` };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to create budget.' }; }
}

export async function changeBudgetStatus(budgetId: string, status: 'submitted'|'approved'|'rejected'|'closed') {
  try {
    const { supabase } = await context();
    const { error } = await supabase.rpc('hccms_set_budget_status', { p_budget_id: budgetId, p_new_status: status });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to update budget.' }; }
}


export async function generateJournalForTransaction(fd: FormData) {
  try {
    const { supabase } = await context();
    const transactionId = val(fd, 'transaction_id');
    const cashAccountId = val(fd, 'cash_account_id');
    const incomeAccountId = val(fd, 'income_account_id') || null;
    const expenseAccountId = val(fd, 'expense_account_id') || null;
    if (!transactionId || !cashAccountId) return { error: 'Select the transaction and cash/bank account.' };
    const { data, error } = await supabase.rpc('hccms_generate_journal_for_transaction', {
      p_transaction_id: transactionId,
      p_cash_account_id: cashAccountId,
      p_income_account_id: incomeAccountId,
      p_expense_account_id: expenseAccountId,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true, journalId: data };
  } catch (e: any) { return { error: e.message || 'Unable to generate the journal.' }; }
}

export async function reverseJournalEntry(fd: FormData) {
  try {
    const { supabase } = await context();
    const journalId = val(fd, 'journal_entry_id');
    const reason = val(fd, 'reason');
    if (!journalId || !reason) return { error: 'Select a journal and provide a reversal reason.' };
    const { data, error } = await supabase.rpc('hccms_reverse_journal_entry', {
      p_journal_entry_id: journalId, p_reason: reason,
    });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true, reversalJournalId: data };
  } catch (e: any) { return { error: e.message || 'Unable to reverse the journal.' }; }
}

export async function saveFinanceAccountMapping(fd: FormData) {
  try {
    const { supabase, user, orgId } = await context();
    const branchId = val(fd, 'branch_id') || null;
    const cash = val(fd, 'cash_account_id');
    const income = val(fd, 'income_account_id');
    const expense = val(fd, 'expense_account_id');
    if (!branchId || !cash || !income || !expense) return { error: 'Select a branch and the cash/bank, income and expense accounts.' };
    await requireFinancePermission(supabase, 'finance.manage_settings', branchId);
    const { error } = await supabase.from('hccms_finance_account_mappings').upsert({
      org_id: orgId, branch_id: branchId, cash_account_id: cash,
      income_account_id: income, expense_account_id: expense, created_by: user.id,
    }, { onConflict: 'org_id,branch_id' });
    if (error) return { error: error.message };
    revalidatePath('/finance');
    return { success: true };
  } catch (e: any) { return { error: e.message || 'Unable to save account mappings.' }; }
}
