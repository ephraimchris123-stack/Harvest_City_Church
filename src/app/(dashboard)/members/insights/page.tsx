import { createClient } from '@/lib/supabase/server';
import MemberGrowthWorkspace from './workspace';

export default async function MemberGrowthInsightsPage() {
  const supabase = await createClient();
  const [{ data: branches }, { data: members }, { data: attendance }, { data: departments }, { data: departmentLinks }, { data: followups }, { data: transfers }] = await Promise.all([
    supabase.from('branches').select('id,name,branch_code').order('name'),
    supabase.from('members').select('id,member_number,first_name,last_name,other_names,phone,date_of_birth,membership_date,membership_status,branch_id').order('last_name').limit(5000),
    supabase.from('attendance_records').select('member_id,branch_id,checked_in_at').not('member_id','is',null).order('checked_in_at',{ascending:false}).limit(20000),
    supabase.from('departments').select('id,name,branch_id,is_active').order('name'),
    supabase.from('department_members').select('department_id,member_id,branch_id,joined_at,left_at'),
    supabase.from('member_followups').select('id,branch_id,member_id,followup_type,subject,visitor_name,visitor_phone,assigned_to,due_date,status,created_at').order('created_at',{ascending:false}).limit(2000),
    supabase.from('member_branch_transfer_history').select('id,member_id,from_branch_id,to_branch_id,transfer_date,reason').order('transfer_date',{ascending:false}).limit(2000)
  ]);
  return <MemberGrowthWorkspace branches={branches??[]} members={members??[]} attendance={attendance??[]} departments={departments??[]} departmentLinks={departmentLinks??[]} followups={followups??[]} transfers={transfers??[]}/>;
}
