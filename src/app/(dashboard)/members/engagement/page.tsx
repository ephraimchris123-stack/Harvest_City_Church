import { createClient } from '@/lib/supabase/server';
import MemberEngagementWorkspace from './workspace';

export default async function MemberEngagementPage() {
  const supabase = await createClient();
  const [{ data: branches }, { data: members }, { data: departments }, { data: followups }, { data: links }, { data: staff }, { data: transfers }] = await Promise.all([
    supabase.from('branches').select('id,name,branch_code').order('name'),
    supabase.from('members').select('id,member_number,first_name,last_name,other_names,phone,date_of_birth,membership_date,membership_status,branch_id').order('last_name').limit(2000),
    supabase.from('departments').select('id,name,branch_id,is_active').order('name'),
    supabase.from('member_followups').select('id,branch_id,member_id,followup_type,subject,visitor_name,visitor_phone,assigned_to,due_date,status,notes,created_at').order('due_date',{ascending:true}).limit(500),
    supabase.from('department_members').select('department_id,member_id,branch_id,joined_at,left_at'),
    supabase.from('user_profiles').select('id,full_name').order('full_name'),
    supabase.from('member_branch_transfer_history').select('id,member_id,from_branch_id,to_branch_id,transfer_date,reason,created_at').order('transfer_date',{ascending:false}).limit(100)
  ]);
  return <MemberEngagementWorkspace branches={branches ?? []} members={members ?? []} departments={departments ?? []} followups={followups ?? []} links={links ?? []} staff={staff ?? []} transfers={transfers ?? []}/>;
}
