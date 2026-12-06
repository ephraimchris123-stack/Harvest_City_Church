import { createClient } from '@/lib/supabase/server';
import FinanceWorkspace from './workspace';

export default async function FinancePage() {
  const supabase = await createClient();
  const [{ data: auth }, { data: orgId }] = await Promise.all([
    supabase.auth.getUser(), supabase.rpc('hccms_current_org_id'),
  ]);
  if (!auth.user || !orgId) return <main className="p-8"><h1 className="text-2xl font-semibold">Finance & Accounting</h1><p className="mt-2 text-sm text-red-600">Sign in and select an organization to continue.</p></main>;

  const [tx, giving, funds, accounts, branches, approvals, recs, periods, journals, journalLines, budgets, budgetLines, trial, income, balance, cashFlow, fundActivity, budgetActual] = await Promise.all([
    supabase.from('hccms_finance_transactions').select('*').order('transaction_date', { ascending: false }).limit(1500),
    supabase.from('hccms_finance_giving').select('*').order('giving_date', { ascending: false }).limit(1000),
    supabase.from('hccms_finance_funds').select('*').eq('is_active', true).order('name'),
    supabase.from('hccms_finance_accounts').select('*').eq('is_active', true).order('code'),
    supabase.from('branches').select('id,name').order('name'),
    supabase.from('hccms_finance_approvals').select('*').eq('decision', 'pending').order('created_at', { ascending: false }),
    supabase.from('hccms_finance_reconciliations').select('*').order('statement_date', { ascending: false }).limit(100),
    supabase.from('hccms_accounting_periods').select('*').order('start_date', { ascending: false }).limit(100),
    supabase.from('hccms_journal_entries').select('*').order('journal_date', { ascending: false }).limit(500),
    supabase.from('hccms_journal_lines').select('*').limit(3000),
    supabase.from('hccms_budgets').select('*').order('fiscal_year', { ascending: false }).limit(200),
    supabase.from('hccms_budget_lines').select('*').limit(3000),
    supabase.from('hccms_trial_balance').select('*'),
    supabase.from('hccms_income_statement').select('*'),
    supabase.from('hccms_balance_sheet').select('*'),
    supabase.from('hccms_cash_flow_statement').select('*').order('month',{ascending:false}).limit(240),
    supabase.from('hccms_fund_activity').select('*').limit(500),
    supabase.from('hccms_budget_vs_actual').select('*').order('fiscal_year',{ascending:false}).limit(2000),
  ]);

  return <FinanceWorkspace
    transactions={tx.data ?? []} giving={giving.data ?? []} funds={funds.data ?? []}
    accounts={accounts.data ?? []} branches={branches.data ?? []} approvals={approvals.data ?? []}
    reconciliations={recs.data ?? []} periods={periods.data ?? []} journals={journals.data ?? []}
    journalLines={journalLines.data ?? []} budgets={budgets.data ?? []} budgetLines={budgetLines.data ?? []}
    trialBalance={trial.data ?? []} incomeStatement={income.data ?? []} balanceSheet={balance.data ?? []}
    cashFlow={cashFlow.data ?? []} fundActivity={fundActivity.data ?? []} budgetActual={budgetActual.data ?? []}
    accountingErrors={[periods.error?.message, journals.error?.message, journalLines.error?.message, budgets.error?.message, budgetLines.error?.message, trial.error?.message, income.error?.message, balance.error?.message, cashFlow.error?.message, fundActivity.error?.message, budgetActual.error?.message].filter(Boolean) as string[]}
  />;
}
