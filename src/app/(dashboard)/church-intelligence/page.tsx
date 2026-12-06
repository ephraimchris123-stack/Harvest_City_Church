import { createClient } from '@/lib/supabase/server';

type Row = { branch_id:string; branch_name:string; active_members:number; recorded_visitors:number; attendance_checkins_30d:number; upcoming_events:number; active_workers:number };

export default async function ChurchIntelligencePage() {
 const supabase=await createClient();
 const {data:auth}=await supabase.auth.getUser();
 if(!auth.user) return null;
 const {data,error}=await supabase.from('hccms_church_intelligence').select('*').order('branch_name');
 const rows=(data||[]) as Row[];
 const totals=rows.reduce((a,r)=>({members:a.members+Number(r.active_members||0),visitors:a.visitors+Number(r.recorded_visitors||0),attendance:a.attendance+Number(r.attendance_checkins_30d||0),events:a.events+Number(r.upcoming_events||0),workers:a.workers+Number(r.active_workers||0)}),{members:0,visitors:0,attendance:0,events:0,workers:0});
 const cards=[['Active members',totals.members],['Recorded visitors',totals.visitors],['Attendance check-ins · 30 days',totals.attendance],['Upcoming events',totals.events],['Active ministry workers',totals.workers]];
 return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8"><header><p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">LEADERSHIP OVERVIEW</p><h1 className="mt-2 text-3xl font-semibold text-[#183b2c]">Church Intelligence</h1><p className="mt-1 text-sm text-[#718078]">Operational indicators calculated from records visible to your account.</p></header>
 {error&&<p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error.message}</p>}
 <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{cards.map(([label,value])=><article key={String(label)} className="rounded-2xl border border-[#e8ede8] bg-white p-5"><p className="text-xs text-[#718078]">{label}</p><p className="mt-3 text-3xl font-semibold text-[#183b2c]">{value}</p></article>)}</section>
 <section className="mt-6 rounded-2xl border border-[#e8ede8] bg-white p-5"><h2 className="font-semibold text-[#183b2c]">Branch comparison</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b text-xs text-[#718078]"><th className="py-3">Branch</th><th>Active members</th><th>Visitors</th><th>Attendance · 30d</th><th>Upcoming events</th><th>Workers</th></tr></thead><tbody>{rows.map(r=><tr key={r.branch_id} className="border-b last:border-0"><td className="py-3 font-medium">{r.branch_name}</td><td>{r.active_members}</td><td>{r.recorded_visitors}</td><td>{r.attendance_checkins_30d}</td><td>{r.upcoming_events}</td><td>{r.active_workers}</td></tr>)}</tbody></table></div>{!rows.length&&<p className="py-8 text-center text-sm text-[#718078]">No branch metrics are available yet.</p>}</section>
 <p className="mt-4 text-xs text-[#87938b]">These are descriptive operational metrics, not predictions or audited financial statements. Counts follow the database access rules.</p></main>;
}
