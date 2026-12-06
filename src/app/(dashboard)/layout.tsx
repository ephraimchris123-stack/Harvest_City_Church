import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getChurchContext } from '@/lib/hccms/context';
import { Sidebar } from '@/components/sidebar';
import { ContextSwitcher } from './context/context-switcher';
import { Bell, ShieldCheck, Search, Command } from 'lucide-react';

export default async function DashboardLayout({children}:{children:React.ReactNode}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const context = await getChurchContext();
  if (!context) redirect('/access-denied');
  return <div className="min-h-screen lg:flex">
    <Sidebar email={user.email ?? 'Authorized user'} />
    <div className="min-w-0 flex-1">
      <header className="hccms-topbar sticky top-0 z-30 flex min-h-[78px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-9">
        <div className="min-w-0"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#98772f]">Harvest City Church</p><p className="mt-1 truncate text-[13px] font-medium text-slate-500">Church operations & leadership</p></div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3"><div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-[#fafbf8] px-3 py-2.5 text-[11px] text-slate-400 xl:flex"><Search size={14}/> Search workspace <span className="ml-5 flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[9px]"><Command size={10}/> K</span></div><span className="hidden items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-2 text-[10px] font-bold text-emerald-800 md:flex"><ShieldCheck size={13}/> Secure session</span><span aria-label="Notifications" title="Notifications are not enabled yet" className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500"><Bell size={17}/></span><ContextSwitcher organizationId={context.organizationId} branchId={context.branchId} organizations={context.organizations} branches={context.branches}/></div>
      </header>
      <div className="min-h-[calc(100vh-78px)]">{children}</div>
      <footer className="flex flex-wrap justify-between gap-2 border-t border-[#e8ebe5] bg-white px-5 py-4 text-[10px] tracking-wide text-slate-400 sm:px-9"><span>HARVEST CITY CHURCH MANAGEMENT SYSTEM</span><span>GHANA · GHS · AFRICA/ACCRA</span></footer>
    </div>
  </div>;
}
