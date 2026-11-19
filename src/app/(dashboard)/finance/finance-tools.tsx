'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createPaymentReconciliation } from './actions';

type Branch = { id: string; name: string };
type Row = Record<string, any>;
const money = (v: number) => new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(v);
const field = 'mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1d6545]';

export function FinanceTools({ branches, collections, reconciliations, reportRows, auditRows, from, to, branchFilter }: {
  branches: Branch[]; collections: Row[]; reconciliations: Row[]; reportRows: Row[]; auditRows: Row[];
  from: string; to: string; branchFilter: string;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printId, setPrintId] = useState('');
  const income = reportRows.filter(r => r.transaction_type === 'income').reduce((s, r) => s + Number(r.total_amount), 0);
  const expenses = reportRows.filter(r => r.transaction_type === 'expense').reduce((s, r) => s + Number(r.total_amount), 0);

  function reconcile(formData: FormData) {
    setError(''); setNotice('');
    startTransition(async () => {
      const result = await createPaymentReconciliation(formData);
      if (result.error) setError(result.error);
      else { setNotice('Reconciliation submitted successfully. It is awaiting review.'); router.refresh(); }
    });
  }

  const selectedReceipt = collections.find(r => r.id === printId);
  return <div className="mt-7 space-y-6">
    <style jsx global>{`
      @media print {
        body * { visibility: hidden !important; }
        #hccms-print-receipt, #hccms-print-receipt * { visibility: visible !important; }
        #hccms-print-receipt { position: fixed; inset: 0; padding: 48px; background: white; }
      }
    `}</style>
    {(error || notice) && <div role={error ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-800'}`}>{error || notice}</div>}

    <section className="rounded-2xl border border-[#e8ede8] bg-white p-5 md:p-6">
      <h2 className="font-semibold text-[#183b2c]">Collection history and receipts</h2>
      <p className="mt-1 text-xs text-[#87938b]">Posted service collections for the selected reporting period.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
        <thead><tr className="border-b text-xs text-[#87938b]"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Service</th><th className="py-3 pr-3">Branch</th><th className="py-3 pr-3">Reference</th><th className="py-3 pr-3">Method</th><th className="py-3 text-right">Amount</th><th className="py-3 text-right">Receipt</th></tr></thead>
        <tbody>{collections.map(r => <tr key={r.id} className="border-b last:border-0"><td className="py-3 pr-3">{r.transaction_date}</td><td className="py-3 pr-3">{r.services?.name || 'Church service'}</td><td className="py-3 pr-3">{r.branches?.name || '—'}</td><td className="py-3 pr-3 font-medium">{r.reference_number}</td><td className="py-3 pr-3 capitalize">{String(r.payment_method).replace('_', ' ')}</td><td className="py-3 text-right font-semibold">{money(Number(r.total_amount))}</td><td className="py-3 text-right"><button type="button" onClick={() => setPrintId(r.id)} className="rounded-lg border px-3 py-1.5 text-xs">Print</button></td></tr>)}</tbody>
      </table>{collections.length === 0 && <p className="py-6 text-center text-sm text-[#87938b]">No service collections in this period.</p>}</div>
      {selectedReceipt && <div className="mt-4 flex justify-end gap-2"><button onClick={() => window.print()} className="rounded-xl bg-[#1d6545] px-4 py-2 text-sm font-semibold text-white">Print selected receipt</button><button onClick={() => setPrintId('')} className="rounded-xl border px-4 py-2 text-sm">Close</button></div>}
      {selectedReceipt && <div id="hccms-print-receipt" className="hidden print:block"><h1 className="text-2xl font-bold">Harvest City Church</h1><h2 className="mt-5 text-xl font-semibold">Collection Receipt</h2><p className="mt-6">Receipt reference: {selectedReceipt.reference_number}</p><p>Service: {selectedReceipt.services?.name || 'Church service'}</p><p>Branch: {selectedReceipt.branches?.name || '—'}</p><p>Date: {selectedReceipt.transaction_date}</p><p>Payment method: {selectedReceipt.payment_method}</p><p className="mt-5 text-xl font-bold">Amount received: {money(Number(selectedReceipt.total_amount))}</p><p className="mt-8 text-sm">Thank you for giving to Harvest City Church.</p></div>}
    </section>

    <div className="grid gap-6 xl:grid-cols-2">
      <section className="rounded-2xl border border-[#e8ede8] bg-white p-5 md:p-6">
        <h2 className="font-semibold text-[#183b2c]">Cash and Mobile Money reconciliation</h2>
        <p className="mt-1 text-xs text-[#87938b]">Compare actual period receipts with posted ledger movement for the same period. This is not an account closing balance.</p>
        <form action={reconcile} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs">Branch<select name="branch_id" className={field} required>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label className="text-xs">Payment method<select name="payment_method" className={field}><option value="cash">Cash</option><option value="mobile_money">Mobile Money</option></select></label>
          <label className="text-xs">Period start<input name="period_start" type="date" defaultValue={from} className={field} required /></label>
          <label className="text-xs">Period end<input name="period_end" type="date" defaultValue={to} className={field} required /></label>
          <label className="text-xs sm:col-span-2">Actual amount received (GHS)<input name="actual_balance" type="number" min="0" step="0.01" className={field} required /></label>
          <label className="text-xs sm:col-span-2">Notes<textarea name="notes" rows={2} className={field} /></label>
          <button disabled={busy || !branches.length} className="rounded-xl bg-[#1d6545] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">{busy ? 'Submitting…' : 'Submit reconciliation'}</button>
        </form>
      </section>
      <section className="rounded-2xl border border-[#e8ede8] bg-white p-5 md:p-6">
        <h2 className="font-semibold text-[#183b2c]">Reconciliation register</h2>
        <p className="mt-1 text-xs text-[#87938b]">Submitted and reviewed reconciliation records.</p>
        <div className="mt-4 space-y-3">{reconciliations.map(r => <div key={r.id} className="rounded-xl border p-3"><div className="flex justify-between gap-2 text-sm font-semibold"><span className="capitalize">{r.payment_method.replace('_', ' ')} · {r.status}</span><span className={Number(r.variance) === 0 ? 'text-[#1d6545]' : 'text-amber-700'}>{money(Number(r.variance))}</span></div><p className="mt-1 text-xs text-[#718078]">{r.period_start} – {r.period_end}</p><p className="mt-1 text-xs text-[#718078]">Book movement {money(Number(r.book_balance))} · Actual {money(Number(r.actual_balance))}</p></div>)}
        {reconciliations.length === 0 && <p className="py-6 text-sm text-[#87938b]">No reconciliation records found.</p>}</div>
      </section>
    </div>

    <section className="rounded-2xl border border-[#e8ede8] bg-white p-5 md:p-6">
      <h2 className="font-semibold text-[#183b2c]">Financial reports</h2><p className="mt-1 text-xs text-[#87938b]">Posted income and expenses for the selected period.</p>
      <form method="get" className="mt-4 grid gap-3 sm:grid-cols-4"><label className="text-xs">From<input type="date" name="from" defaultValue={from} className={field} /></label><label className="text-xs">To<input type="date" name="to" defaultValue={to} className={field} /></label><label className="text-xs">Branch<select name="branch" defaultValue={branchFilter} className={field}><option value="">All accessible branches</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label><div className="flex items-end"><button className="w-full rounded-xl bg-[#1d6545] px-4 py-3 text-sm font-semibold text-white">Generate report</button></div></form>
      <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#f5f7f5] p-4"><p className="text-xs text-[#718078]">Income</p><p className="mt-1 text-xl font-semibold">{money(income)}</p></div><div className="rounded-xl bg-[#f5f7f5] p-4"><p className="text-xs text-[#718078]">Expenses</p><p className="mt-1 text-xl font-semibold">{money(expenses)}</p></div><div className="rounded-xl bg-[#edf5ef] p-4"><p className="text-xs text-[#1d6545]">Net movement</p><p className="mt-1 text-xl font-semibold text-[#1d6545]">{money(income - expenses)}</p></div></div>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-[#87938b]"><th className="py-3">Type</th><th className="py-3">Payment method</th><th className="py-3 text-right">Count</th><th className="py-3 text-right">Total</th></tr></thead><tbody>{reportRows.map((r, i) => <tr key={i} className="border-b last:border-0"><td className="py-3 capitalize">{r.transaction_type}</td><td className="py-3 capitalize">{String(r.payment_method).replace('_', ' ')}</td><td className="py-3 text-right">{r.transaction_count}</td><td className="py-3 text-right font-medium">{money(Number(r.total_amount))}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-[#87938b]">Period: {from} to {to}. Drafts, pending approvals, rejected and reversed entries are excluded.</p>
    </section>

    <section className="rounded-2xl border border-[#e8ede8] bg-white p-5 md:p-6">
      <h2 className="font-semibold text-[#183b2c]">Financial audit trail</h2><p className="mt-1 text-xs text-[#87938b]">Only events exposed by the current audit-log access policy are displayed.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs text-[#87938b]"><th className="py-3 pr-3">Time</th><th className="py-3 pr-3">Action</th><th className="py-3 pr-3">Record</th><th className="py-3 pr-3">Actor ID</th><th className="py-3">Metadata</th></tr></thead><tbody>{auditRows.map(a => <tr key={a.id} className="border-b last:border-0"><td className="py-3 pr-3 whitespace-nowrap">{new Date(a.occurred_at).toLocaleString('en-GH')}</td><td className="py-3 pr-3">{a.action}</td><td className="py-3 pr-3">{a.entity_table}</td><td className="py-3 pr-3">{a.actor_user_id || 'System'}</td><td className="py-3 text-xs">{JSON.stringify(a.metadata || {})}</td></tr>)}</tbody></table></div>
      {auditRows.length === 0 && <p className="py-6 text-sm text-[#87938b]">No audit events are visible for this period. This may reflect RLS permissions or an empty audit log.</p>}
    </section>
  </div>;
}
