import Link from 'next/link';
import { Activity, Baby, Banknote, CalendarDays, ChartNoAxesCombined, Church, ClipboardCheck, HeartHandshake, LayoutDashboard, LogOut, Settings, Users, UsersRound, UserRoundCog } from 'lucide-react';
import { signOut } from '@/app/(auth)/login/actions';


const modules = [
  {label:'Branches',href:'/branches',icon:Church},
  {label:'Members',href:'/members',icon:Users},
  {label:'Attendance',href:'/attendance',icon:ClipboardCheck},
  {label:'Departments',href:'/departments',icon:UsersRound},
  {label:'Workers',href:'/workers',icon:UserRoundCog},
  {label:'User Management',href:'/users',icon:UsersRound},
  {label:'Finances',href:'/finance',icon:Banknote},
  {label:'Pastoral care',href:'/pastoral-care',icon:HeartHandshake},
  {label:'Events',href:'/events',icon:CalendarDays},
  {label:"Children's ministry",href:'/children',icon:Baby},
  {label:'Reports',href:'/reports',icon:ChartNoAxesCombined},
  {label:'Activity log',href:'/activity-log',icon:Activity},
];


export function Sidebar({email}:{email:string}) {
 return <aside className="w-full shrink-0 bg-[#123d2c] text-white lg:sticky lg:top-0 lg:h-screen lg:w-[260px] flex flex-col">
  <div className="border-b border-white/10 px-6 py-6"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#c9a449] text-lg font-black text-[#123d2c]">H</div><div><p className="text-sm font-semibold tracking-wide">HARVEST CITY</p><p className="text-[11px] text-white/55">CHURCH MANAGEMENT</p></div></div></div>
  <nav className="flex-1 overflow-y-auto p-3"><Link href="/dashboard" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/80 hover:bg-white/10"><LayoutDashboard size={17}/>Dashboard</Link><p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-[.18em] text-white/40">Church management</p><div className="grid grid-cols-2 gap-1 lg:grid-cols-1">{modules.map(({label,href,icon:Icon})=><Link key={href} href={href} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-white/80 hover:bg-white/10 hover:text-white"><Icon size={16}/><span>{label}</span></Link>)}</div></nav>
  <div className="border-t border-white/10 p-4"><div className="flex items-center gap-3 px-3 py-2 text-sm text-white/35"><Settings size={17}/>Settings · later phase</div><div className="mt-3 flex items-center justify-between gap-2"><div className="min-w-0"><p className="text-xs text-white/50">Signed in as</p><p className="truncate text-xs">{email}</p></div><form action={signOut}><button aria-label="Sign out" title="Sign out" className="rounded-lg p-2 hover:bg-white/10"><LogOut size={17}/></button></form></div></div>
 </aside>;
}
