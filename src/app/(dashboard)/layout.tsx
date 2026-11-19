import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Sidebar } from '@/components/sidebar';
export default async function DashboardLayout({children}:{children:React.ReactNode}) {
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect('/login');
 return <div className="min-h-screen lg:flex"><Sidebar email={user.email ?? 'Authorized user'}/><div className="min-w-0 flex-1">{children}</div></div>;
}
