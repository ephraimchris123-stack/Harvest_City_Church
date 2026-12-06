import { createClient } from '@/lib/supabase/server';
import { markPortalNotificationRead } from './actions';

type PortalData = {
  member?: { first_name:string; last_name:string; member_number:string; branch_name:string; membership_status:string; baptism_status:string; phone?:string|null; email?:string|null };
  upcoming_events?: Array<{id:string;title:string;description?:string|null;location?:string|null;starts_at:string;ends_at?:string|null}>;
  notifications?: Array<{id:string;title:string;body:string;category:string;read_at:string|null;created_at:string}>;
};

export default async function MemberPortalPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase.rpc('hccms_get_member_portal_data');
  const portal = (data || {}) as PortalData;
  const member = portal.member;
  return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8">
    <header><p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">HARVEST CITY CHURCH</p><h1 className="mt-2 text-3xl font-semibold text-[#183b2c]">Member Portal</h1><p className="mt-1 text-sm text-[#718078]">Your church information, upcoming programmes and personal notices.</p></header>
    {error ? <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><h2 className="font-semibold">Portal access is not yet linked</h2><p className="mt-2">{error.message}. Ask an authorised church administrator to link your login to your member record.</p></section> :
    <><section className="mt-6 rounded-2xl border border-[#e8ede8] bg-white p-6"><p className="text-sm text-[#718078]">Welcome</p><h2 className="mt-1 text-2xl font-semibold text-[#183b2c]">{member?.first_name} {member?.last_name}</h2><div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><p><span className="text-[#718078]">Member number</span><br/><strong>{member?.member_number}</strong></p><p><span className="text-[#718078]">Branch</span><br/><strong>{member?.branch_name}</strong></p><p><span className="text-[#718078]">Membership</span><br/><strong>{member?.membership_status}</strong></p><p><span className="text-[#718078]">Baptism</span><br/><strong>{member?.baptism_status}</strong></p></div></section>
    <div className="mt-6 grid gap-6 xl:grid-cols-2"><section className="rounded-2xl border border-[#e8ede8] bg-white p-5"><h2 className="font-semibold text-[#183b2c]">Upcoming church programmes</h2><div className="mt-4 space-y-3">{(portal.upcoming_events||[]).map(e=><article key={e.id} className="rounded-xl bg-[#f7f9f7] p-4"><h3 className="font-medium">{e.title}</h3><p className="mt-1 text-xs text-[#718078]">{new Date(e.starts_at).toLocaleString()} {e.location ? '· '+e.location : ''}</p>{e.description&&<p className="mt-2 text-sm">{e.description}</p>}</article>)}{!portal.upcoming_events?.length&&<p className="text-sm text-[#718078]">No upcoming programmes are listed.</p>}</div></section>
    <section className="rounded-2xl border border-[#e8ede8] bg-white p-5"><h2 className="font-semibold text-[#183b2c]">My notifications</h2><div className="mt-4 space-y-3">{(portal.notifications||[]).map(n=><article key={n.id} className="rounded-xl border border-[#edf0ed] p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-medium">{n.title}</h3><p className="mt-1 text-sm text-[#53645a]">{n.body}</p><p className="mt-2 text-[11px] text-[#87938b]">{new Date(n.created_at).toLocaleString()} · {n.category}</p></div>{!n.read_at&&<form action={markPortalNotificationRead}><input type="hidden" name="notification_id" value={n.id}/><button className="shrink-0 rounded-lg bg-[#1d6545] px-3 py-2 text-xs font-semibold text-white">Mark read</button></form>}</div></article>)}{!portal.notifications?.length&&<p className="text-sm text-[#718078]">You have no notifications.</p>}</div></section></div></>}
  </main>;
}
