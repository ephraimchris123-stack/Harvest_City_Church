import { createClient } from '@/lib/supabase/server';
import { Users, Church, CalendarCheck, Wallet, ArrowUpRight, Clock3 } from 'lucide-react';
import type { ElementType } from 'react';

function Metric({label,value,detail,icon:Icon}:{label:string;value:string;detail:string;icon:ElementType}) { return <div className="rounded-2xl border border-[#e8ede8] bg-white p-5"><div className="flex items-start justify-between"><p className="text-sm text-[#718078]">{label}</p><span className="rounded-xl bg-[#edf5ef] p-2 text-[#1d6545]"><Icon size={18}/></span></div><p className="mt-4 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-2 text-xs text-[#87938b]">{detail}</p></div> }
export default async function DashboardPage() {
 const supabase=await createClient();
 const [members,branches,events,attendance]=await Promise.all([
  supabase.from('members').select('id',{count:'exact',head:true}).eq('membership_status','active'),
  supabase.from('branches').select('id',{count:'exact',head:true}).eq('is_active',true),
  supabase.from('events').select('id,title,starts_at,branch_id').gte('starts_at',new Date().toISOString()).order('starts_at').limit(5),
  supabase.from('attendance_records').select('id',{count:'exact',head:true}).gte('checked_in_at',new Date(Date.now()-7*86400000).toISOString())
 ]);
 const errors=[members.error,branches.error,events.error,attendance.error].filter(Boolean);
 const cards=[
  {label:'Active members',value:members.count?.toLocaleString()??'—',detail:'Live membership records',icon:Users},
  {label:'Active branches',value:branches.count?.toLocaleString()??'—',detail:'Registered church branches',icon:Church},
  {label:'Attendance check-ins',value:attendance.count?.toLocaleString()??'—',detail:'Last 7 days · all authorized branches',icon:CalendarCheck},
  {label:'Upcoming events',value:events.data?.length.toLocaleString()??'—',detail:'Next scheduled events',icon:Wallet}
 ];
 return <main className="p-5 md:p-8 lg:p-9"><header className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">CHURCH OVERVIEW</p><h1 className="mt-2 text-3xl font-semibold">Dashboard</h1><p className="mt-1 text-sm text-[#718078]">A live view of church operations.</p></div><div className="rounded-full border border-[#e3e9e3] bg-white px-4 py-2 text-xs text-[#607067]">Live database · GHS</div></header>
 {errors.length>0&&<div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Some dashboard information could not be loaded. Confirm that the database migrations have been applied and that your account has the required permissions.</div>}
 <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(c=><Metric key={c.label} {...c}/>)}</section>
 <section className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]"><div className="rounded-2xl border border-[#e8ede8] bg-white p-6"><div className="flex items-center justify-between"><div><h2 className="font-semibold">Upcoming events</h2><p className="mt-1 text-xs text-[#87938b]">Scheduled church programmes</p></div><ArrowUpRight size={18} className="text-[#87938b]"/></div>{events.data?.length? <div className="mt-5 divide-y divide-[#eef1ee]">{events.data.map(e=><div key={e.id} className="flex items-center gap-4 py-4"><div className="rounded-xl bg-[#edf5ef] p-3 text-[#1d6545]"><CalendarCheck size={18}/></div><div className="min-w-0"><p className="font-medium">{e.title}</p><p className="mt-1 text-xs text-[#87938b]">{new Date(e.starts_at).toLocaleString('en-GH',{dateStyle:'medium',timeStyle:'short'})}</p></div></div>)}</div>:<div className="py-12 text-center"><CalendarCheck className="mx-auto text-[#b4c0b7]" size={28}/><p className="mt-3 text-sm font-medium">No upcoming events recorded</p><p className="mt-1 text-xs text-[#87938b]">Events will appear here when they are added.</p></div>}</div>
 <div className="rounded-2xl border border-[#e8ede8] bg-white p-6"><div className="flex items-center gap-2"><Clock3 size={18} className="text-[#1d6545]"/><h2 className="font-semibold">System status</h2></div><div className="mt-5 space-y-4 text-sm"><div className="flex justify-between"><span className="text-[#718078]">Database connection</span><span className="font-medium text-[#1d6545]">{errors.length===0?'Connected':'Needs attention'}</span></div><div className="flex justify-between"><span className="text-[#718078]">Data source</span><span className="font-medium">PostgreSQL</span></div><div className="flex justify-between"><span className="text-[#718078]">Currency</span><span className="font-medium">Ghana cedi (GHS)</span></div><div className="flex justify-between"><span className="text-[#718078]">Environment</span><span className="font-medium">Configured deployment</span></div></div><p className="mt-6 rounded-xl bg-[#f5f8f5] p-4 text-xs leading-5 text-[#718078]">Dashboard totals are queried from database tables. No sample financial figures or fabricated membership totals are displayed.</p></div></section>
 </main>;
}
