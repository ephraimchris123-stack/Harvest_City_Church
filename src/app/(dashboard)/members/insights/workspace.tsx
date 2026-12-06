'use client';

import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';

type Branch={id:string;name:string;branch_code:string};
type Member={id:string;member_number:string;first_name:string;last_name:string;other_names:string|null;phone:string|null;date_of_birth:string|null;membership_date:string|null;membership_status:string;branch_id:string};
type Attendance={member_id:string|null;branch_id:string;checked_in_at:string};
type Department={id:string;name:string;branch_id:string;is_active:boolean};
type DepartmentLink={department_id:string;member_id:string;branch_id:string;joined_at:string;left_at:string|null};
type Followup={id:string;branch_id:string;member_id:string|null;followup_type:string;subject:string;visitor_name:string|null;visitor_phone:string|null;assigned_to:string|null;due_date:string|null;status:string;created_at:string};
type Transfer={id:string;member_id:string;from_branch_id:string;to_branch_id:string;transfer_date:string;reason:string|null};
const today=new Date();
const daysAgo=(n:number)=>new Date(today.getTime()-n*86400000);
const dateKey=(d:Date)=>d.toISOString().slice(0,10);
function nextDate(date:string){const [,m,d]=date.split('-').map(Number);let y=today.getFullYear();let next=new Date(y,m-1,d);if(next<new Date(dateKey(today)))next=new Date(y+1,m-1,d);return Math.round((next.getTime()-new Date(dateKey(today)).getTime())/86400000);}
function scoreMember(m:Member, attendance:Attendance[], links:DepartmentLink[], followups:Followup[]){
 const recent=attendance.filter(a=>a.member_id===m.id&&a.checked_in_at>=dateKey(daysAgo(90))).length;
 const attendanceScore=recent>=6?50:recent>=3?35:recent>=1?15:0;
 const ministry=links.some(l=>l.member_id===m.id&&!l.left_at)?25:0;
 const completed=followups.filter(f=>f.member_id===m.id&&f.status==='completed'&&f.created_at>=daysAgo(180).toISOString()).length;
 const followupScore=completed>0?25:0;
 const total=attendanceScore+ministry+followupScore;
 const tier=total>=75?'Highly engaged':total>=45?'Engaged':total>=15?'Low engagement':'Needs attention';
 return {recent,attendanceScore,ministry,followupScore,total,tier};
}
export default function MemberGrowthWorkspace({branches,members,attendance,departments,departmentLinks,followups,transfers}:{branches:Branch[];members:Member[];attendance:Attendance[];departments:Department[];departmentLinks:DepartmentLink[];followups:Followup[];transfers:Transfer[]}){
 const [branch,setBranch]=useState('');
 const [tab,setTab]=useState<'overview'|'retention'|'visitors'|'growth'|'celebrations'|'ministries'>('overview');
 const branchMembers=members.filter(m=>!branch||m.branch_id===branch);
 const branchAttendance=attendance.filter(a=>!branch||a.branch_id===branch);
 const branchFollowups=followups.filter(f=>!branch||f.branch_id===branch);
 const branchLinks=departmentLinks.filter(l=>!branch||l.branch_id===branch);
 const branchTransfers=transfers.filter(t=>!branch||t.from_branch_id===branch||t.to_branch_id===branch);
 const scores=useMemo(()=>branchMembers.map(m=>({member:m,...scoreMember(m,branchAttendance,branchLinks,branchFollowups)})),[branchMembers,branchAttendance,branchLinks,branchFollowups]);
 const inactive=scores.filter(s=>s.member.membership_status==='active'&&s.recent===0);
 const low=scores.filter(s=>s.member.membership_status==='active'&&s.recent>0&&s.recent<3);
 const engaged=scores.filter(s=>s.member.membership_status==='active'&&s.total>=75);
 const activeFollowups=branchFollowups.filter(f=>!['completed','cancelled'].includes(f.status));
 const overdue=activeFollowups.filter(f=>f.due_date&&f.due_date<dateKey(today));
 const visitors=branchMembers.filter(m=>m.membership_status==='visitor');
 const visitorTasks=branchFollowups.filter(f=>f.followup_type==='visitor');
 const visitorFollowed=visitorTasks.filter(f=>f.status==='completed').length;
 const visitorPending=visitorTasks.filter(f=>!['completed','cancelled'].includes(f.status)).length;
 const monthStart=dateKey(new Date(today.getFullYear(),today.getMonth(),1));
 const joinedThisMonth=branchMembers.filter(m=>m.membership_date&&m.membership_date>=monthStart).length;
 const joinedThisYear=branchMembers.filter(m=>m.membership_date&&m.membership_date.startsWith(String(today.getFullYear()))).length;
 const celebrations=branchMembers.flatMap(m=>{const list=[];if(m.date_of_birth)list.push({member:m,type:'Birthday',date:m.date_of_birth,days:nextDate(m.date_of_birth)});if(m.membership_date)list.push({member:m,type:'Membership anniversary',date:m.membership_date,days:nextDate(m.membership_date)});return list.filter(x=>x.days<=30).sort((a,b)=>a.days-b.days)});
 const departmentStats=departments.filter(d=>d.is_active&&(!branch||d.branch_id===branch)).map(d=>({department:d,count:branchLinks.filter(l=>l.department_id===d.id&&!l.left_at).length})).sort((a,b)=>b.count-a.count);
 const inactiveFiltered=inactive.sort((a,b)=>a.member.last_name.localeCompare(b.member.last_name));
 const tabs=[['overview','Overview'],['retention','Retention'],['visitors','Visitor pipeline'],['growth','Growth'],['celebrations','Birthdays & anniversaries'],['ministries','Ministry analytics']] as const;
 const branchName=branches.find(b=>b.id===branch)?.name||'All branches';
 const exportCsv=()=>{const rows=[['member_number','name','phone','branch','membership_status','attendance_90_days','ministry_active','engagement_score','engagement_tier'],...scores.map(s=>[s.member.member_number,[s.member.first_name,s.member.other_names,s.member.last_name].filter(Boolean).join(' '),s.member.phone,branches.find(b=>b.id===s.member.branch_id)?.name,s.member.membership_status,s.recent,s.ministry? 'yes':'no',s.total,s.tier])];const csv=rows.map(r=>r.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='hccms-member-engagement-intelligence.csv';a.click();URL.revokeObjectURL(url);};
 return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8"><div className="mx-auto max-w-7xl">
  <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/members" className="text-sm font-semibold text-[#176b45]">← Members</Link><div className="flex gap-2"><Link href="/members/engagement" className="rounded-xl border bg-white px-4 py-2 text-sm">Ministry & Engagement</Link><button onClick={exportCsv} className="rounded-xl bg-[#176b45] px-4 py-2 text-sm font-semibold text-white">Export Intelligence CSV</button></div></div>
  <header className="mt-5 rounded-3xl bg-[#173f2d] p-6 text-white md:p-8"><p className="text-xs font-semibold tracking-[.2em] text-[#d9c17c]">MEMBERS MANAGEMENT 4.0</p><h1 className="mt-2 text-3xl font-semibold">Church Growth & Engagement Intelligence</h1><p className="mt-2 max-w-3xl text-sm text-white/75">Operational insights into membership, attendance, ministry participation, visitor follow-up and retention. Scores are transparent indicators—not judgments about a member's faith or personal circumstances.</p><div className="mt-5 max-w-xs"><label className="text-xs text-white/75">Scope</label><select value={branch} onChange={e=>setBranch(e.target.value)} className="mt-1 w-full rounded-xl border border-white/20 bg-white px-3 py-2 text-sm text-[#183b2c]"><option value="">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div></header>
  <nav className="mt-5 flex flex-wrap gap-2">{tabs.map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={`rounded-xl px-4 py-2 text-sm font-medium ${tab===id?'bg-[#176b45] text-white':'border bg-white text-[#486052]'}`}>{label}</button>)}</nav>
  {tab==='overview'&&<><section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Active Members" value={branchMembers.filter(m=>m.membership_status==='active').length}/><Stat label="Needs Retention Follow-up" value={inactive.length}/><Stat label="Open Follow-ups" value={activeFollowups.length}/><Stat label="Overdue Follow-ups" value={overdue.length}/></section><section className="mt-5 grid gap-4 lg:grid-cols-2"><Card title="Engagement distribution"><Bar label="Highly engaged" value={engaged.length} max={branchMembers.length}/><Bar label="Engaged" value={scores.filter(s=>s.total>=45&&s.total<75).length} max={branchMembers.length}/><Bar label="Low engagement" value={low.length} max={branchMembers.length}/><Bar label="No attendance in 90 days" value={inactive.length} max={branchMembers.length}/></Card><Card title="Action queue"><p className="text-sm text-[#607067]">{inactive.length} active members have no recorded attendance in the last 90 days.</p><p className="text-sm text-[#607067]">{overdue.length} follow-ups are overdue.</p><p className="text-sm text-[#607067]">{visitors.length} members are currently marked as visitors.</p><p className="text-sm text-[#607067]">{celebrations.length} birthdays or anniversaries are coming up within 30 days.</p><Link href="/members/engagement" className="mt-3 inline-block text-sm font-semibold text-[#176b45]">Open follow-up workspace →</Link></Card></section></>}
  {tab==='retention'&&<section className="mt-5 grid gap-4 lg:grid-cols-2"><Card title={`No recorded attendance — last 90 days (${inactiveFiltered.length})`}><MemberList rows={inactiveFiltered.slice(0,150)} branches={branches}/></Card><Card title={`Low recent attendance (${low.length})`}><MemberList rows={low.slice(0,150)} branches={branches}/></Card></section>}
  {tab==='visitors'&&<section className="mt-5 grid gap-4 lg:grid-cols-3"><Card title="Visitor pipeline"><Stat label="Visitor-status members" value={visitors.length}/><Stat label="Visitor follow-ups completed" value={visitorFollowed}/><Stat label="Visitor follow-ups pending" value={visitorPending}/></Card><Card title="Visitor records"><MemberList rows={visitors.map(m=>({member:m,...scoreMember(m,branchAttendance,branchLinks,branchFollowups)}))} branches={branches}/></Card><Card title="Visitor follow-up tasks"><FollowupList rows={visitorTasks} members={branchMembers}/><Link href="/members/engagement" className="mt-3 inline-block text-sm font-semibold text-[#176b45]">Manage visitor follow-ups →</Link></Card></section>}
  {tab==='growth'&&<section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Card title="Growth summary"><Stat label="Joined this month" value={joinedThisMonth}/><Stat label={`Joined ${today.getFullYear()}`} value={joinedThisYear}/><Stat label="Total members" value={branchMembers.length}/><Stat label="Transfers in/out recorded" value={branchTransfers.length}/></Card><Card title="Membership status"><Bar label="Active" value={branchMembers.filter(m=>m.membership_status==='active').length} max={branchMembers.length}/><Bar label="Visitors" value={visitors.length} max={branchMembers.length}/><Bar label="Inactive" value={branchMembers.filter(m=>m.membership_status==='inactive').length} max={branchMembers.length}/><Bar label="Transferred" value={branchMembers.filter(m=>m.membership_status==='transferred').length} max={branchMembers.length}/></Card></section>}
  {tab==='celebrations'&&<section className="mt-5"><Card title={`Upcoming within 30 days (${celebrations.length})`}><div className="grid gap-2 md:grid-cols-2">{celebrations.map((c,i)=><div key={`${c.member.id}-${c.type}-${i}`} className="rounded-xl border p-3"><div className="flex justify-between gap-2"><strong className="text-sm">{c.member.first_name} {c.member.last_name}</strong><span className="text-xs text-[#176b45]">{c.days===0?'Today':`${c.days} days`}</span></div><p className="text-xs text-[#607067]">{c.type} · {c.date}</p><Link href={`/members/${c.member.id}`} className="mt-1 inline-block text-xs font-semibold text-[#176b45]">Open profile</Link></div>)}</div></Card></section>}
{tab === 'ministries' && (
  <section className="mt-5 grid gap-4 lg:grid-cols-2">
    <Card title="Ministry participation">
      <div className="space-y-3">
        {departmentStats.map((x) => (
          <Bar
            key={x.department.id}
            label={x.department.name}
            value={x.count}
            max={Math.max(1, ...departmentStats.map((d) => d.count))}
          />
        ))}
      </div>
    </Card>

    <Card title="Ministry summary">
      <Stat
        label="Active departments"
        value={departmentStats.length}
      />
      <Stat
        label="Active assignments"
        value={branchLinks.filter((l) => !l.left_at).length}
      />
      <Stat
        label="Members with active ministry"
        value={
          new Set(
            branchLinks
              .filter((l) => !l.left_at)
              .map((l) => l.member_id)
          ).size
        }
      />
    </Card>
  </section>
)}
  <p className="mt-6 text-xs text-[#7a877f]">Engagement score: attendance in the last 90 days (0–50), active ministry assignment (0–25), completed follow-up in the last 180 days (0–25). Missing records are not proof of disengagement. Branch filtering is applied to the records supplied by the server.</p>
 </div></main>;
}
function Stat({label,value}:{label:string;value:number}){return <div className="rounded-2xl border border-[#e5ebe5] bg-white p-4 shadow-sm"><p className="text-xs text-[#718078]">{label}</p><p className="mt-1 text-2xl font-semibold text-[#183b2c]">{value.toLocaleString()}</p></div>}
function Card({title,children}:{title:string;children:ReactNode}){return <section className="rounded-2xl border border-[#e5ebe5] bg-white p-5 shadow-sm"><h2 className="mb-4 font-semibold text-[#183b2c]">{title}</h2>{children}</section>}
function Bar({label,value,max}:{label:string;value:number;max:number}){return <div><div className="flex justify-between text-xs"><span className="text-[#607067]">{label}</span><strong className="text-[#183b2c]">{value}</strong></div><div className="mt-1 h-2 rounded-full bg-[#edf1ed]"><div className="h-2 rounded-full bg-[#176b45]" style={{width:`${max?Math.min(100,value/max*100):0}%`}}/></div></div>}
function MemberList({rows,branches}:{rows:any[];branches:Branch[]}){return <div className="max-h-[560px] space-y-2 overflow-auto">{rows.length?rows.map(r=><div key={r.member.id} className="flex items-center justify-between gap-3 rounded-xl border p-3"><div><strong className="text-sm">{r.member.first_name} {r.member.last_name}</strong><p className="text-xs text-[#718078]">{r.member.member_number} · {branches.find(b=>b.id===r.member.branch_id)?.name||'Branch'} · {r.recent??0} attendance(s)</p></div><Link href={`/members/${r.member.id}`} className="text-xs font-semibold text-[#176b45]">Profile</Link></div>):<p className="text-sm text-[#718078]">No records in this category.</p>}</div>}
function FollowupList({rows,members}:{rows:Followup[];members:Member[]}){return <div className="space-y-2">{rows.slice(0,30).map(r=><div key={r.id} className="rounded-xl border p-3"><strong className="text-sm">{r.subject}</strong><p className="text-xs text-[#718078]">{members.find(m=>m.id===r.member_id)?.first_name||r.visitor_name||'Visitor'} · {r.status} · Due {r.due_date||'not set'}</p></div>)}</div>}
