import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MemberPhotoUpload from '../../modules/member-photo-upload';

const card = 'rounded-2xl border border-[#e8ede8] bg-white p-5 shadow-sm';
const label = 'text-xs font-medium uppercase tracking-wide text-[#87938b]';
const value = 'mt-1 text-sm font-medium text-[#183b2c]';

export default async function MemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: member, error } = await supabase.from('members').select('id,member_number,first_name,last_name,other_names,gender,date_of_birth,phone,email,residential_address,emergency_contact_name,emergency_contact_phone,membership_date,baptism_status,membership_status,branch_id,family_id,profile_photo_path,created_at').eq('id', id).single();
  if (error || !member) notFound();
  const [{ data: branch }, { data: family }, { data: deptLinks }, { data: attendance }] = await Promise.all([
    supabase.from('branches').select('id,name,branch_code').eq('id', member.branch_id).maybeSingle(),
    member.family_id ? supabase.from('families').select('id,family_name,primary_contact_phone,address').eq('id', member.family_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('department_members').select('department_id,joined_at,left_at').eq('member_id', id).order('joined_at', { ascending: false }),
    supabase.from('attendance_records').select('id,session_id,checked_in_at').eq('member_id', id).order('checked_in_at', { ascending: false }).limit(100),
  ]);
  const departmentIds = (deptLinks ?? []).map((d: any) => d.department_id);
  const { data: departments } = departmentIds.length ? await supabase.from('departments').select('id,name,branch_id').in('id', departmentIds) : { data: [] };
  const sessionIds = [...new Set((attendance ?? []).map((a: any) => a.session_id))];
  const { data: sessions } = sessionIds.length ? await supabase.from('attendance_sessions').select('id,title,session_date').in('id', sessionIds) : { data: [] };
  const sessionMap = new Map((sessions ?? []).map((s: any) => [s.id, s]));
  const photoUrl = member.profile_photo_path ? (await supabase.storage.from('hccms-member-photos').createSignedUrl(member.profile_photo_path, 3600)).data?.signedUrl : null;
  const fullName = [member.first_name, member.other_names, member.last_name].filter(Boolean).join(' ');
  return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8"><div className="mx-auto max-w-6xl">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/members" className="text-sm font-semibold text-[#1d6545]">← Back to Members</Link><div className="flex flex-wrap gap-2"><Link href="/members/engagement" className="rounded-xl border border-[#dfe7df] bg-white px-4 py-2 text-sm font-semibold text-[#1d6545]">Ministry & Engagement</Link><Link href="/members" className="rounded-xl border border-[#dfe7df] bg-white px-4 py-2 text-sm font-semibold text-[#1d6545]">Edit Member in Directory</Link></div></div>
    <header className="mt-5 rounded-3xl bg-[#173f2d] p-6 text-white md:p-8"><div className="flex flex-col gap-5 sm:flex-row sm:items-center"><div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl bg-white/10 text-3xl font-semibold">{photoUrl ? <img src={photoUrl} alt={fullName} className="h-full w-full object-cover"/> : <span>{member.first_name?.[0]}{member.last_name?.[0]}</span>}</div><div className="min-w-0"><p className="text-xs font-semibold tracking-[.18em] text-[#d9c17c]">MEMBER PROFILE</p><h1 className="mt-2 text-2xl font-semibold md:text-3xl">{fullName}</h1><p className="mt-1 text-sm text-white/70">{member.member_number} · {branch?.name ?? 'Branch'}</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-white/15 px-3 py-1 text-xs">{member.membership_status}</span><span className="rounded-full bg-white/15 px-3 py-1 text-xs">{member.baptism_status?.replace('_',' ')}</span></div></div></div><MemberPhotoUpload memberId={member.id}/></header>
    <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3"><div className={card}><h2 className="font-semibold text-[#183b2c]">Personal Information</h2><div className="mt-4 grid gap-3"><Info label="Gender" value={member.gender}/><Info label="Date of Birth" value={member.date_of_birth}/><Info label="Membership Date" value={member.membership_date}/><Info label="Email" value={member.email}/><Info label="Phone" value={member.phone}/><Info label="Address" value={member.residential_address}/></div></div>
    <div className={card}><h2 className="font-semibold text-[#183b2c]">Emergency Contact</h2><div className="mt-4 grid gap-3"><Info label="Contact Name" value={member.emergency_contact_name}/><Info label="Contact Phone" value={member.emergency_contact_phone}/></div><h2 className="mt-6 font-semibold text-[#183b2c]">Branch</h2><div className="mt-3"><Info label="Branch Name" value={branch?.name}/><Info label="Branch Code" value={branch?.branch_code}/></div></div>
    <div className={card}><h2 className="font-semibold text-[#183b2c]">Family / Household</h2>{family ? <div className="mt-4 grid gap-3"><Info label="Family Name" value={family.family_name}/><Info label="Contact Phone" value={family.primary_contact_phone}/><Info label="Address" value={family.address}/></div> : <p className="mt-4 text-sm text-[#718078]">No family assigned.</p>}</div></section>
    <section className="mt-6 grid gap-4 lg:grid-cols-2"><div className={card}><h2 className="font-semibold text-[#183b2c]">Department Memberships</h2>{(departments ?? []).length ? <div className="mt-4 space-y-3">{(departments ?? []).map((d: any) => { const link = (deptLinks ?? []).find((x: any) => x.department_id === d.id); return <div key={d.id} className="flex items-center justify-between rounded-xl bg-[#f7faf7] p-3"><div><p className="font-medium text-[#183b2c]">{d.name}</p><p className="text-xs text-[#718078]">Joined {link?.joined_at ?? '—'}</p></div><span className="text-xs text-[#718078]">{link?.left_at ? 'Former' : 'Active'}</span></div>;})}</div> : <p className="mt-4 text-sm text-[#718078]">No department memberships recorded.</p>}</div>
    <div className={card}><div className="flex items-center justify-between"><h2 className="font-semibold text-[#183b2c]">Attendance History</h2><span className="rounded-full bg-[#eaf3ed] px-3 py-1 text-xs font-semibold text-[#1d6545]">{attendance?.length ?? 0} records</span></div>{(attendance ?? []).length ? <div className="mt-4 max-h-80 space-y-2 overflow-auto">{(attendance ?? []).map((a: any) => { const session: any = sessionMap.get(a.session_id); return <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f7faf7] p-3"><div><p className="text-sm font-medium text-[#183b2c]">{session?.title ?? 'Service / Session'}</p><p className="text-xs text-[#718078]">{session?.session_date ?? new Date(a.checked_in_at).toLocaleDateString()}</p></div><span className="text-xs text-[#718078]">Checked in</span></div>;})}</div> : <p className="mt-4 text-sm text-[#718078]">No attendance records found.</p>}</div></section>
    <p className="mt-5 text-xs text-[#87938b]">Profile data is protected by Supabase row-level security. Photo links expire after one hour.</p></div></main>;
}

function Info({label,value}:{label:string;value:any}) { return <div><p className={labelClass}>{label}</p><p className={valueClass}>{value || '—'}</p></div>; }
const labelClass = 'text-xs text-[#87938b]';
const valueClass = 'mt-1 break-words text-sm text-[#183b2c]';
