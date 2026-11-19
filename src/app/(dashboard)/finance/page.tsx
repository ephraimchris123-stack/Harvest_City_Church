import { createClient } from '@/lib/supabase/server';
import { ServiceCollections } from './service-collections';
import { FinanceTools } from './finance-tools';
import { Banknote, Wallet, ArrowDownLeft, ArrowUpRight, Clock3, ReceiptText, AlertCircle } from 'lucide-react';

type SearchParams = Promise<{ from?: string; to?: string; branch?: string }>;
const money = (amount: number) => new Intl.NumberFormat('en-GH', {
  style: 'currency', currency: 'GHS', minimumFractionDigits: 2,
}).format(amount);

function Metric({ label, value, detail, icon: Icon }: {
  label: string; value: string; detail: string; icon: React.ElementType;
}) {
  return <div className="rounded-2xl border border-[#e8ede8] bg-white p-5">
    <div className="flex items-start justify-between"><p className="text-sm text-[#718078]">{label}</p><span className="rounded-xl bg-[#edf5ef] p-2 text-[#1d6545]"><Icon size={19} /></span></div>
    <p className="mt-4 text-2xl font-semibold tracking-tight">{value}</p><p className="mt-2 text-xs text-[#87938b]">{detail}</p>
  </div>;
}

function safeDate(value: string | undefined, fallback: string) {
  return value && /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? value : fallback;
}

export default async function FinancePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Accra' });
  const from = safeDate(params.from, `${today.slice(0, 7)}-01`);
  const to = safeDate(params.to, today);
  const branchFilter = params.branch || '';
  const supabase = await createClient();

  const [
    accountsResult, fundsResult, transactionsResult, pendingResult,
    branchesResult, servicesResult, collectionsResult, reconciliationResult,
    reportResult, auditResult,
  ] = await Promise.all([
    supabase.from('finance_accounts').select('id, account_code, account_name, account_type, normal_balance, is_active').eq('is_active', true).order('account_code'),
    supabase.from('finance_funds').select('id, fund_code, fund_name, is_restricted, is_active').eq('is_active', true).order('fund_code'),
    supabase.from('finance_transactions').select('id, reference_number, transaction_date, transaction_type, description, total_amount, status').eq('status', 'posted').order('transaction_date', { ascending: false }).limit(100),
    supabase.from('finance_transactions').select('id, reference_number, transaction_date, description, total_amount').eq('status', 'pending_approval').order('transaction_date', { ascending: false }),
    supabase.from('branches').select('id, name').order('name'),
    supabase.from('services').select('id, name, service_type, starts_at').order('starts_at', { ascending: false }),
    supabase.from('finance_transactions').select('id, reference_number, transaction_date, payment_method, total_amount, service_id, branch_id, services(name), branches(name)').eq('status', 'posted').eq('transaction_type', 'income').not('service_id', 'is', null).gte('transaction_date', from).lte('transaction_date', to).order('transaction_date', { ascending: false }).limit(500),
    supabase.from('finance_payment_reconciliations').select('id, branch_id, payment_method, period_start, period_end, book_balance, actual_balance, variance, status, notes, created_at').gte('period_start', from).lte('period_end', to).order('created_at', { ascending: false }).limit(100),
    supabase.rpc('hccms_get_finance_report', { p_start_date: from, p_end_date: to, p_branch_id: branchFilter || null }),
    supabase.from('audit_logs').select('id, branch_id, actor_user_id, action, entity_table, entity_id, occurred_at, metadata').gte('occurred_at', `${from}T00:00:00+00:00`).lte('occurred_at', `${to}T23:59:59+00:00`).order('occurred_at', { ascending: false }).limit(100),
  ]);

  const branches = branchesResult.data ?? [];
  const services = servicesResult.data ?? [];
  const accounts = accountsResult.data ?? [];
  const funds = fundsResult.data ?? [];
  const transactions = transactionsResult.data ?? [];
  const pending = pendingResult.data ?? [];
  const collections = (collectionsResult.data ?? []).filter((r: any) => !branchFilter || r.branch_id === branchFilter);
  const reconciliations = (reconciliationResult.data ?? []).filter((r: any) => !branchFilter || r.branch_id === branchFilter);
  const reportRows = reportResult.data ?? [];
  const auditRows = (auditResult.data ?? []).filter((r: any) => !branchFilter || r.branch_id === branchFilter);

const errors = [
  ['Accounts', accountsResult.error],
  ['Funds', fundsResult.error],
  ['Transactions', transactionsResult.error],
  ['Pending approvals', pendingResult.error],
  ['Branches', branchesResult.error],
  ['Services', servicesResult.error],
  ['Collection history', collectionsResult.error],
  ['Reconciliation', reconciliationResult.error],
  ['Financial reports', reportResult.error],
].filter(([, error]) => error);

  // This small dashboard snapshot is deliberately not presented as a full-period report.
  const income = transactions.filter((t: any) => t.transaction_type === 'income').reduce((s: number, t: any) => s + Number(t.total_amount), 0);
  const expenses = transactions.filter((t: any) => t.transaction_type === 'expense').reduce((s: number, t: any) => s + Number(t.total_amount), 0);

  return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8">
    <header className="flex flex-wrap items-center justify-between gap-4"><div>
      <p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">FINANCIAL MANAGEMENT</p>
      <h1 className="mt-2 text-3xl font-semibold text-[#183b2c]">Finance</h1>
      <p className="mt-1 text-sm text-[#718078]">Church income, expenditure, collections and financial controls.</p>
    </div><div className="rounded-full border border-[#e3e9e3] bg-white px-4 py-2 text-xs text-[#607067]">Ghana cedi · GHS</div></header>

    {errors.length > 0 && (
  <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
    <h3 className="font-semibold text-amber-900">
      Finance database diagnostics
    </h3>

    <p className="mt-1 text-sm text-amber-800">
      The following queries failed:
    </p>

    <div className="mt-4 space-y-3">
      {errors.map(([name, error]: any) => (
        <div key={name} className="rounded-lg bg-white p-3">
          <p className="text-sm font-semibold text-red-700">
            {name}
          </p>
          <p className="mt-1 break-words text-xs text-gray-700">
            {error.message}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Code: {error.code || 'Not provided'}
          </p>
        </div>
      ))}
    </div>
  </div>
)}

    <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Recent posted income" value={money(income)} detail="Latest 100 posted transactions only" icon={ArrowDownLeft} />
      <Metric label="Recent posted expenses" value={money(expenses)} detail="Latest 100 posted transactions only" icon={ArrowUpRight} />
      <Metric label="Recent net movement" value={money(income - expenses)} detail="Latest 100 posted transactions only" icon={Wallet} />
      <Metric label="Pending approvals" value={String(pending.length)} detail="Expenses awaiting a decision" icon={Clock3} />
    </section>

    <section className="mt-6"><ServiceCollections branches={branches} services={services} /></section>

    <section className="mt-6 grid gap-5 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#e8ede8] bg-white p-6"><div className="flex items-center gap-3"><Banknote className="text-[#1d6545]" size={21} /><div><h2 className="font-semibold">Chart of accounts</h2><p className="text-xs text-[#87938b]">Active financial accounts</p></div></div><p className="mt-5 text-3xl font-semibold">{accounts.length}</p><div className="mt-4 divide-y divide-[#eef1ee]">{accounts.length === 0 ? <p className="py-5 text-sm text-[#87938b]">No accounts are available to this user.</p> : accounts.map((a: any) => <div key={a.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{a.account_name}</p><p className="mt-1 text-xs text-[#87938b]">{a.account_code} · {a.account_type}</p></div><span className="rounded-full bg-[#edf5ef] px-3 py-1 text-xs text-[#1d6545]">{a.normal_balance}</span></div>)}</div></div>
      <div className="rounded-2xl border border-[#e8ede8] bg-white p-6"><div className="flex items-center gap-3"><ReceiptText className="text-[#1d6545]" size={21} /><div><h2 className="font-semibold">Church funds</h2><p className="text-xs text-[#87938b]">Active operating and restricted funds</p></div></div><p className="mt-5 text-3xl font-semibold">{funds.length}</p><div className="mt-4 divide-y divide-[#eef1ee]">{funds.length === 0 ? <p className="py-5 text-sm text-[#87938b]">No funds are available to this user.</p> : funds.map((f: any) => <div key={f.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium">{f.fund_name}</p><p className="mt-1 text-xs text-[#87938b]">{f.fund_code}</p></div><span className="rounded-full bg-[#f5f6f4] px-3 py-1 text-xs text-[#607067]">{f.is_restricted ? 'Restricted' : 'General'}</span></div>)}</div></div>
    </section>

    <section className="mt-6 rounded-2xl border border-[#e8ede8] bg-white p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Pending expense approvals</h2><p className="mt-1 text-xs text-[#87938b]">Transactions awaiting authorised approval</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">{pending.length} pending</span></div>{pending.length === 0 ? <p className="py-10 text-center text-sm text-[#87938b]">No expenses are currently awaiting approval.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-[#87938b]"><th className="py-3 pr-4">Reference</th><th className="py-3 pr-4">Description</th><th className="py-3 pr-4">Date</th><th className="py-3 text-right">Amount</th></tr></thead><tbody>{pending.map((p: any) => <tr key={p.id} className="border-b last:border-0"><td className="py-3 pr-4 font-medium">{p.reference_number}</td><td className="py-3 pr-4">{p.description}</td><td className="py-3 pr-4">{new Date(p.transaction_date).toLocaleDateString('en-GH')}</td><td className="py-3 text-right font-medium">{money(Number(p.total_amount))}</td></tr>)}</tbody></table></div>}</section>

    <section className="mt-6 rounded-2xl border border-[#e8ede8] bg-white p-6"><h2 className="font-semibold">Recent posted transactions</h2><p className="mt-1 text-xs text-[#87938b]">Latest 100 posted financial records</p>{transactions.length === 0 ? <p className="py-10 text-center text-sm text-[#87938b]">No posted transactions are currently available.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-[#87938b]"><th className="py-3 pr-4">Reference</th><th className="py-3 pr-4">Description</th><th className="py-3 pr-4">Type</th><th className="py-3 pr-4">Date</th><th className="py-3 text-right">Amount</th></tr></thead><tbody>{transactions.map((t: any) => <tr key={t.id} className="border-b last:border-0"><td className="py-3 pr-4 font-medium">{t.reference_number}</td><td className="py-3 pr-4">{t.description}</td><td className="py-3 pr-4 capitalize">{t.transaction_type}</td><td className="py-3 pr-4">{new Date(t.transaction_date).toLocaleDateString('en-GH')}</td><td className="py-3 text-right font-medium">{money(Number(t.total_amount))}</td></tr>)}</tbody></table></div>}</section>

    <FinanceTools branches={branches} collections={collections} reconciliations={reconciliations} reportRows={reportRows} auditRows={auditRows} from={from} to={to} branchFilter={branchFilter} />
  </main>;
}
