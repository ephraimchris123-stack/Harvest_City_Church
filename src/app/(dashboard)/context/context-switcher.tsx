'use client';

import { useState } from 'react';
import { ChevronDown, Church, MapPin } from 'lucide-react';
import { switchChurchContext } from './actions';

type Props = {
  organizationId: string; branchId: string | null;
  organizations: Array<{ id: string; name: string; isDefault: boolean }>;
  branches: Array<{ id: string; name: string }>;
};

export function ContextSwitcher({ organizationId, branchId, organizations, branches }: Props) {
  const [org, setOrg] = useState(organizationId);
  const [branch, setBranch] = useState(branchId ?? '');
  const [expanded, setExpanded] = useState(false);
  const changed = org !== organizationId || branch !== (branchId ?? '');
  return <div className="relative z-20">
    <button type="button" onClick={() => setExpanded(v => !v)} className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><Church size={18}/></span>
      <span className="min-w-0"><span className="block max-w-[190px] truncate text-xs font-semibold text-slate-800">{organizations.find(o=>o.id===organizationId)?.name ?? 'Current organisation'}</span><span className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500"><MapPin size={11}/>{branches.find(b=>b.id===branchId)?.name ?? 'All authorised branches'}</span></span>
      <ChevronDown size={16} className={`ml-1 shrink-0 text-slate-400 transition ${expanded?'rotate-180':''}`}/>
    </button>
    {expanded && <div className="absolute right-0 top-[calc(100%+8px)] w-[min(92vw,360px)] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
      <p className="text-xs font-semibold uppercase tracking-[.15em] text-slate-400">Workspace context</p>
      <form action={switchChurchContext} className="mt-3 space-y-3">
        <label className="block text-xs font-medium text-slate-600">Organisation<select name="organization_id" value={org} onChange={e=>{setOrg(e.target.value);setBranch('');}} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600">{organizations.map(o=><option key={o.id} value={o.id}>{o.name}{o.isDefault?' · Default':''}</option>)}</select></label>
        <label className="block text-xs font-medium text-slate-600">Branch scope<select name="branch_id" value={branch} onChange={e=>setBranch(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-600"><option value="">All authorised branches</option>{org===organizationId && branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        {org!==organizationId && <p className="rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800">Branch options refresh after the organisation is switched. You can select a branch on the next screen.</p>}
        <div className="flex items-center justify-between gap-2"><button type="button" onClick={()=>{setOrg(organizationId);setBranch(branchId??'');setExpanded(false);}} className="rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50">Cancel</button><button disabled={!changed} className="rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40">Apply context</button></div>
      </form>
    </div>}
  </div>;
}
