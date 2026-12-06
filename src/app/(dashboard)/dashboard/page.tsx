import { createClient } from '@/lib/supabase/server';
import { getChurchContext } from '@/lib/hccms/context';
import { Users, Church, CalendarCheck, Wallet, ArrowUpRight, Clock3, Sparkles, ShieldCheck } from 'lucide-react';
import type { ElementType } from 'react';
import Link from 'next/link';

function Metric({label,value,detail,icon:Icon,accent}:{label:string;value:string;detail:string;icon:ElementType;accent:string}) {
  return <article className="hccms-metric group"><div className="flex items-start justify-between"><p className="text-xs font-medium text-slate-500">{label}</p><span className={`rounded-xl p-2.5 ${accent}`}><Icon size={18}/></span></div><p className="mt-5 text-3xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-2 text-[11px] text-slate-400">{detail}</p></article>;
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const context = await getChurchContext();
  const { data: activeBranchId } = await supabase.rpc('hccms_current_branch_id');
  let membersQuery = supabase.from('members').select('id',{count:'exact',head:true}).eq('membership_status','active');
  let eventsQuery = supabase.from('events').select('id,title,starts_at,branch_id,location').gte('starts_at',new Date().toISOString()).order('starts_at').limit(6);
  let attendanceQuery = supabase.from('attendance_records').select('id',{count:'exact',head:true}).gte('checked_in_at',new Date(Date.now()-7*86400000).toISOString());
  if (activeBranchId) { membersQuery=membersQuery.eq('branch_id',activeBranchId); eventsQuery=eventsQuery.eq('branch_id',activeBranchId); attendanceQuery=attendanceQuery.eq('branch_id',activeBranchId); }
  const [members,branches,events,attendance] = await Promise.all([
    membersQuery,
    supabase.from('branches').select('id',{count:'exact',head:true}).eq('is_active',true),
    eventsQuery,
    attendanceQuery,
  ]);
  const errors = [members.error,branches.error,events.error,attendance.error].filter(Boolean);
  const cards = [
    {label:'Active members',value:members.count?.toLocaleString()??'—',detail:'Current membership records',icon:Users,accent:'bg-emerald-50 text-emerald-800'},
    {label:'Active branches',value:branches.count?.toLocaleString()??'—',detail:'Across this organisation',icon:Church,accent:'bg-amber-50 text-amber-800'},
    {label:'Attendance check-ins',value:attendance.count?.toLocaleString()??'—',detail:'Last 7 days · selected scope',icon:CalendarCheck,accent:'bg-sky-50 text-sky-800'},
    {label:'Upcoming events',value:events.data?.length.toLocaleString()??'—',detail:'Next scheduled programmes',icon:CalendarCheck,accent:'bg-violet-50 text-violet-800'},
  ];
  return <main className="mx-auto max-w-[1680px] p-4 md:p-7 lg:p-9">
    <header className="hccms-hero relative mb-7 flex flex-wrap items-end justify-between gap-6 px-6 py-8 text-white md:px-9 md:py-10"><div className="relative z-10 max-w-2xl"><p className="text-[10px] font-extrabold uppercase tracking-[.24em] text-[#e7ce8b]">Church overview · leadership workspace</p><h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-[42px]">Welcome back.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-white/70">A thoughtful view of your church, people and ministry operations — all in one place.</p><p className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.08] px-3.5 py-2 text-[11px] font-semibold text-white/90">{context?.organizationName ?? 'Current organisation'}{context?.branchName ? ` · ${context.branchName}` : ' · All authorised branches'}</p></div><div className="relative z-10 flex flex-wrap gap-2"><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/20 bg-white/10 px-3 py-2 text-[10px] font-bold text-white"><ShieldCheck size={13} className="text-[#e7ce8b]"/> Live database</span><span className="rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[10px] font-bold text-white/80">GHS · Africa/Accra</span></div><div className="pointer-events-none absolute bottom-0 right-12 hidden h-32 w-32 rounded-full border border-[#e7ce8b]/20 lg:block"/></header>
    {errors.length>0&&<div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Some dashboard information could not be loaded. Confirm your database permissions and migration status.</div>}
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(card=><Metric key={card.label} {...card}/>)}</section>
    <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,.85fr)]"><div className="hccms-surface p-5 md:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Upcoming events</h2><p className="mt-1 text-xs text-slate-400">The next scheduled church programmes</p></div><Link href="/events" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950">View events <ArrowUpRight size={14}/></Link></div>{events.data?.length ? <div className="mt-5 divide-y divide-slate-100">{events.data.map((event:any)=><div key={event.id} className="flex items-center gap-4 py-4"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800"><CalendarCheck size={19}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{event.title}</p><p className="mt-1 text-[11px] text-slate-400">{new Date(event.starts_at).toLocaleString('en-GH',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Accra'})}{event.location?` · ${event.location}`:''}</p></div><span className="hidden rounded-full bg-slate-50 px-2.5 py-1 text-[10px] text-slate-500 sm:inline">Scheduled</span></div>)}</div>:<div className="py-14 text-center"><CalendarCheck className="mx-auto text-slate-300" size={28}/><p className="mt-3 text-sm font-medium text-slate-700">No upcoming events recorded</p><p className="mt-1 text-xs text-slate-400">Scheduled programmes will appear here.</p></div>}</div>
      <div className="space-y-5"><div className="hccms-surface p-5"><div className="flex items-center gap-2"><Clock3 size={17} className="text-emerald-800"/><h2 className="text-sm font-semibold text-slate-900">System status</h2></div><div className="mt-5 space-y-4 text-xs"><div className="flex justify-between"><span className="text-slate-500">Database connection</span><span className={`font-semibold ${errors.length===0?'text-emerald-700':'text-amber-700'}`}>{errors.length===0?'Connected':'Needs attention'}</span></div><div className="flex justify-between"><span className="text-slate-500">Data source</span><span className="font-medium text-slate-700">Supabase PostgreSQL</span></div><div className="flex justify-between"><span className="text-slate-500">Currency</span><span className="font-medium text-slate-700">Ghana cedi (GHS)</span></div><div className="flex justify-between"><span className="text-slate-500">Tenant boundary</span><span className="font-medium text-slate-700">Database enforced</span></div></div><p className="mt-5 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">Figures are queried from records visible to your account. No sample membership or financial totals are inserted.</p></div>
        <Link href="/ai" className="group block overflow-hidden rounded-[22px] border border-[#d8e4d9] bg-gradient-to-br from-[#153f30] to-[#1d6044] p-6 text-white shadow-sm transition hover:shadow-lg"><div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10"><Sparkles size={18}/></span><ArrowUpRight size={17} className="text-white/60 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"/></div><h2 className="mt-4 text-sm font-semibold">Explore church intelligence</h2><p className="mt-1 text-xs leading-5 text-white/65">Ask questions about authorised operational summaries with the read-only assistant.</p><span className="mt-4 inline-block text-[10px] font-semibold text-[#e5cb79]">Open AI assistant →</span></Link>
      </div></section>
  </main>;
}
