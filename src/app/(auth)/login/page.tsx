import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { signIn } from './actions';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect('/dashboard');
  const params = await searchParams;
  return <main className="min-h-screen grid lg:grid-cols-2 bg-white">
    <section className="hidden lg:flex flex-col justify-between p-14 text-white" style={{background:'linear-gradient(145deg,#103b2a,#1e6545)'}}>
      <div className="flex items-center gap-3"><div className="h-12 w-12 rounded-2xl bg-[#c9a449] grid place-items-center text-[#123d2c] font-black text-xl">H</div><div><p className="font-semibold tracking-wide">HARVEST CITY CHURCH</p><p className="text-xs text-white/65">Management System</p></div></div>
      <div className="max-w-lg"><p className="text-sm uppercase tracking-[.24em] text-[#e0c477]">One church. Connected.</p><h1 className="mt-5 text-5xl font-semibold leading-tight">Faithful stewardship, made simpler.</h1><p className="mt-6 text-white/70 leading-7">A central workspace for people, ministry, operations and responsible stewardship.</p></div>
      <p className="text-xs text-white/45">HCCMS · Secure church administration</p>
    </section>
    <section className="flex items-center justify-center px-6 py-12"><div className="w-full max-w-md">
      <div className="lg:hidden flex items-center gap-3 mb-12"><div className="h-11 w-11 rounded-xl bg-[#c9a449] grid place-items-center text-[#123d2c] font-black">H</div><div><p className="font-semibold">HARVEST CITY CHURCH</p><p className="text-xs text-gray-500">Management System</p></div></div>
      <p className="text-sm font-semibold text-[#1d6545]">WELCOME BACK</p><h2 className="mt-2 text-3xl font-semibold">Sign in to HCCMS</h2><p className="mt-2 text-sm text-gray-500">Use your authorized church account to continue.</p>
      {params.error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{params.error}</p>}
      <form action={signIn} className="mt-8 space-y-5"><div><label htmlFor="email" className="block text-sm font-medium mb-2">Email address</label><input id="email" name="email" type="email" autoComplete="username" required className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#1d6545] focus:ring-2 focus:ring-green-100" placeholder="name@harvestcity.org" /></div><div><label htmlFor="password" className="block text-sm font-medium mb-2">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-[#1d6545] focus:ring-2 focus:ring-green-100" placeholder="Enter your password" /></div><button className="w-full rounded-xl bg-[#174b35] px-4 py-3.5 font-semibold text-white hover:bg-[#103b2a]">Sign in securely</button></form>
      <p className="mt-8 text-xs leading-5 text-gray-400">Access is monitored. Only use an account assigned to you by an HCCMS administrator.</p>
    </div></section>
  </main>;
}
