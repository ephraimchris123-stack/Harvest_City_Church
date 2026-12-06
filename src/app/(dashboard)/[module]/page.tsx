import { createClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import { ModuleWorkspace } from '../modules/workspace';
import { MembersWorkspace } from '../modules/members-workspace';

const config: Record<string,{title:string;description:string;table:string;select:string;create:boolean}> = {
 branches:{title:'Branches',description:'Manage church locations and branch contact information.',table:'branches',select:'id,name,branch_code,address,phone,email,is_headquarters,is_active,created_at',create:true},
 members:{title:'Members',description:'Register, manage and maintain church membership records.',table:'members',select:'id,member_number,first_name,last_name,other_names,gender,date_of_birth,phone,email,residential_address,emergency_contact_name,emergency_contact_phone,membership_date,baptism_status,membership_status,branch_id,family_id,profile_photo_path,created_at',create:true},
 departments:{title:'Departments',description:'Organise ministry departments and identify department leaders.',table:'departments',select:'id,name,description,leader_member_id,is_active,branch_id,created_at',create:true},
 attendance:{title:'Attendance',description:'Create attendance sessions and record member or visitor check-ins.',table:'attendance_records',select:'id,session_id,member_id,visitor_name,visitor_phone,checked_in_at,branch_id',create:true},
 workers:{title:'Workers',description:'Assign members to ministry roles and departments.',table:'ministry_workers',select:'id,member_id,ministry_role,assigned_department_id,start_date,status,branch_id',create:true},
 'pastoral-care':{title:'Pastoral Care',description:'Restricted pastoral follow-ups, counselling, visitation and prayer-care records.',table:'pastoral_care_records',select:'id,member_id,care_type,subject,follow_up_date,status,assigned_to,created_at,branch_id',create:true},
 events:{title:'Events',description:'Schedule church programmes and manage event information.',table:'events',select:'id,title,location,starts_at,ends_at,registration_required,branch_id,created_at',create:true},
 children:{title:"Children's Ministry",description:'Maintain child profiles and guardian contact details with restricted access.',table:'children_ministry_profiles',select:'id,first_name,last_name,date_of_birth,guardian_name,guardian_phone,group_name,status,branch_id',create:true},
 'activity-log':{title:'Activity Log',description:'Review recorded system actions. Visibility is controlled by audit-log policies.',table:'audit_logs',select:'id,action,entity_table,entity_id,actor_user_id,occurred_at,metadata,branch_id',create:false},
 reports:{title:'Reports',description:'Operational overview for members, branches, attendance and events.',table:'members',select:'id,membership_status,branch_id',create:false},
};

export default async function ModulePage({params}:{params:Promise<{module:string}>}) {
 const {module}=await params; const cfg=config[module]; if(!cfg) notFound();
 const supabase=await createClient();
 const {data: activeBranchId}=await supabase.rpc('hccms_current_branch_id');
 if(module==='reports'){
  const [m,b,d,a,e]=await Promise.all([
   (activeBranchId ? supabase.from('members').select('id',{count:'exact',head:true}).eq('branch_id',activeBranchId) : supabase.from('members').select('id',{count:'exact',head:true})),
   supabase.from('branches').select('id',{count:'exact',head:true}).eq('is_active',true),
   supabase.from('departments').select('id',{count:'exact',head:true}).eq('is_active',true),
   (activeBranchId ? supabase.from('attendance_records').select('id',{count:'exact',head:true}).eq('branch_id',activeBranchId).gte('checked_in_at',new Date(Date.now()-30*86400000).toISOString()) : supabase.from('attendance_records').select('id',{count:'exact',head:true}).gte('checked_in_at',new Date(Date.now()-30*86400000).toISOString())),
   (activeBranchId ? supabase.from('events').select('id',{count:'exact',head:true}).eq('branch_id',activeBranchId).gte('starts_at',new Date().toISOString()) : supabase.from('events').select('id',{count:'exact',head:true}).gte('starts_at',new Date().toISOString())),
  ]);
  const cards=[['Members',m.count],['Active branches',b.count],['Active departments',d.count],['Attendance check-ins · 30 days',a.count],['Upcoming events',e.count]];
  return <main className="min-h-screen bg-[#f5f7f5] p-5 md:p-8"><header><p className="text-xs font-semibold tracking-[.18em] text-[#b08b34]">CHURCH OPERATIONS</p><h1 className="mt-2 text-3xl font-semibold text-[#183b2c]">Operational Reports</h1><p className="mt-1 text-sm text-[#718078]">Live counts from records your account is authorised to access.</p></header><section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([label,value])=><div key={String(label)} className="rounded-2xl border border-[#e8ede8] bg-white p-5"><p className="text-sm text-[#718078]">{label}</p><p className="mt-3 text-3xl font-semibold text-[#183b2c]">{value??'—'}</p></div>)}</section><p className="mt-5 rounded-xl border border-[#e8ede8] bg-white p-4 text-xs text-[#718078]">Counts are scoped by Supabase row-level security. They are operational summaries, not audited financial statements.</p></main>;
 }
 if(module==='members'){
  let memberQuery=supabase.from('members').select('id,member_number,first_name,last_name,other_names,gender,date_of_birth,phone,email,residential_address,emergency_contact_name,emergency_contact_phone,membership_date,baptism_status,membership_status,branch_id,family_id,profile_photo_path,created_at').order('created_at',{ascending:false}).limit(5000);
  let familyQuery=supabase.from('families').select('id,family_name,branch_id,primary_contact_phone').order('family_name');
  if(activeBranchId){memberQuery=memberQuery.eq('branch_id',activeBranchId);familyQuery=familyQuery.eq('branch_id',activeBranchId);}
  const [{data:memberRows},{data:branchRows},{data:familyRows}]=await Promise.all([
   memberQuery,
   supabase.from('branches').select('id,name').eq('is_active',true).order('name'),
   familyQuery,
  ]);
  return <MembersWorkspace rows={memberRows??[]} branches={branchRows??[]} families={familyRows??[]} canCreate={cfg.create}/>;
 }
 const orderColumn=module==='activity-log'?'occurred_at':module==='attendance'?'checked_in_at':'created_at';
 let recordsQuery=supabase.from(cfg.table).select(cfg.select).order(orderColumn,{ascending:false}).limit(250);
 let membersQuery=supabase.from('members').select('id,first_name,last_name,member_number,branch_id').eq('membership_status','active').order('last_name').limit(1000);
 let departmentsQuery=supabase.from('departments').select('id,name,branch_id').eq('is_active',true).order('name');
 let sessionsQuery=supabase.from('attendance_sessions').select('id,title,session_date,branch_id').order('session_date',{ascending:false}).limit(100);
 if(activeBranchId && module!=='branches'){recordsQuery=recordsQuery.eq('branch_id',activeBranchId);membersQuery=membersQuery.eq('branch_id',activeBranchId);departmentsQuery=departmentsQuery.eq('branch_id',activeBranchId);sessionsQuery=sessionsQuery.eq('branch_id',activeBranchId);}
 const [{data:rows,error},{data:branches},{data:members},{data:departments},{data:sessions}]=await Promise.all([
  recordsQuery,
  supabase.from('branches').select('id,name').eq('is_active',true).order('name'),
  membersQuery,
  departmentsQuery,
  sessionsQuery,
 ]);
 const canCreate=cfg.create&&module!=='activity-log'&&module!=='reports';
 return <ModuleWorkspace module={module} title={cfg.title} description={cfg.description} rows={rows??[]} branches={branches??[]} members={members??[]} departments={departments??[]} sessions={sessions??[]} canCreate={canCreate}/>;
}
