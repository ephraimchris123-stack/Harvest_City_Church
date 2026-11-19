'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const allowed = new Set([
  'branches','members','departments','attendance','workers',
  'pastoral-care','events','children','activity-log','reports'
]);
const clean = (v: FormDataEntryValue | null) => String(v ?? '').trim();
const pathFor = (m: string) => `/${m}`;

async function context() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Your session has expired. Sign in again.');
  const { data: profile, error } = await supabase.from('user_profiles')
    .select('organization_id, full_name').eq('id', user.id).single();
  if (error || !profile) throw new Error('Your active church profile could not be found.');
  return { supabase, user, profile };
}

export async function createModuleRecord(module: string, formData: FormData) {
  if (!allowed.has(module)) return { error: 'Unknown module.' };
  try {
    const { supabase, user, profile } = await context();
    const branchId = clean(formData.get('branch_id'));
    const payload: Record<string, any> = {
      organization_id: profile.organization_id,
      branch_id: branchId,
      created_by: user.id,
    };

    if (module === 'branches') {
      const name = clean(formData.get('name'));
      const code = clean(formData.get('branch_code')).toUpperCase();
      if (!name || !/^[A-Z0-9-]{2,20}$/.test(code)) return { error: 'Enter a branch name and valid code (2–20 letters, numbers or hyphens).' };
      const { error } = await supabase.from('branches').insert({
        organization_id: profile.organization_id, name, branch_code: code,
        address: clean(formData.get('address')) || null,
        phone: clean(formData.get('phone')) || null,
        email: clean(formData.get('email')) || null,
      });
      if (error) return { error: error.message };
    } else if (module === 'members') {
  const first = clean(formData.get('first_name'));
  const last = clean(formData.get('last_name'));

  if (!branchId || !first || !last) {
    return {
      error: 'Select a branch and enter the member name.',
    };
  }

  const { count, error: countError } = await supabase
    .from('members')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', profile.organization_id);

  if (countError) {
    return { error: 'Unable to generate member number.' };
  }

  const number = `HCC-${String((count ?? 0) + 1).padStart(5, '0')}`;

  const { error } = await supabase.from('members').insert({
    ...payload,

    member_number:
      clean(formData.get('member_number')) || number,

    first_name: first,
    last_name: last,
    other_names: clean(formData.get('other_names')) || null,

    gender: clean(formData.get('gender')) || 'not_specified',

    date_of_birth:
      clean(formData.get('date_of_birth')) || null,

    phone: clean(formData.get('phone')) || null,
    email: clean(formData.get('email')) || null,

    residential_address:
      clean(formData.get('residential_address')) || null,

    emergency_contact_name:
      clean(formData.get('emergency_contact_name')) || null,

    emergency_contact_phone:
      clean(formData.get('emergency_contact_phone')) || null,

    membership_date:
      clean(formData.get('membership_date')) || undefined,

    baptism_status:
      clean(formData.get('baptism_status')) || 'unknown',

    membership_status:
      clean(formData.get('membership_status')) || 'active',
  });

  if (error) {
    return { error: error.message };
  }
    } else if (module === 'departments') {
      if (!branchId || !clean(formData.get('name'))) return { error: 'Select a branch and enter a department name.' };
      const { error } = await supabase.from('departments').insert({
        organization_id: profile.organization_id,
        branch_id: branchId,
        name: clean(formData.get('name')),
        description: clean(formData.get('description')) || null,
        leader_member_id: clean(formData.get('leader_member_id')) || null,
      });
      if (error) return { error: error.message };
    } else if (module === 'workers') {
      if (!branchId || !clean(formData.get('member_id')) || !clean(formData.get('ministry_role'))) return { error: 'Select a branch, member and ministry role.' };
      const { error } = await supabase.from('ministry_workers').insert({
        ...payload, member_id: clean(formData.get('member_id')),
        ministry_role: clean(formData.get('ministry_role')),
        assigned_department_id: clean(formData.get('assigned_department_id')) || null,
        start_date: clean(formData.get('start_date')) || new Date().toISOString().slice(0,10),
        notes: clean(formData.get('notes')) || null,
      });
      if (error) return { error: error.message };
    } else if (module === 'events') {
      if (!branchId || !clean(formData.get('title')) || !clean(formData.get('starts_at'))) return { error: 'Select a branch, event title and start date/time.' };
      const start = new Date(clean(formData.get('starts_at')));
      if (Number.isNaN(start.getTime())) return { error: 'Invalid event start date.' };
      const { error } = await supabase.from('events').insert({
        ...payload, title: clean(formData.get('title')),
        description: clean(formData.get('description')) || null,
        location: clean(formData.get('location')) || null,
        starts_at: start.toISOString(),
        ends_at: clean(formData.get('ends_at')) ? new Date(clean(formData.get('ends_at'))).toISOString() : null,
        registration_required: formData.get('registration_required') === 'on',
      });
      if (error) return { error: error.message };
    } else if (module === 'children') {
      if (!branchId || !clean(formData.get('first_name')) || !clean(formData.get('last_name')) || !clean(formData.get('guardian_name')) || !clean(formData.get('guardian_phone'))) return { error: 'Complete child name and guardian contact details.' };
      const { error } = await supabase.from('children_ministry_profiles').insert({
        ...payload, first_name: clean(formData.get('first_name')), last_name: clean(formData.get('last_name')),
        date_of_birth: clean(formData.get('date_of_birth')) || null,
        guardian_name: clean(formData.get('guardian_name')), guardian_phone: clean(formData.get('guardian_phone')),
        emergency_contact_name: clean(formData.get('emergency_contact_name')) || null,
        emergency_contact_phone: clean(formData.get('emergency_contact_phone')) || null,
        group_name: clean(formData.get('group_name')) || null,
      });
      if (error) return { error: error.message };
    } else if (module === 'pastoral-care') {
      if (!branchId || !clean(formData.get('care_type')) || !clean(formData.get('subject')) || !clean(formData.get('details'))) return { error: 'Complete the care type, subject and confidential notes.' };
      const { error } = await supabase.from('pastoral_care_records').insert({
        ...payload, member_id: clean(formData.get('member_id')) || null,
        care_type: clean(formData.get('care_type')), subject: clean(formData.get('subject')),
        details: clean(formData.get('details')),
        follow_up_date: clean(formData.get('follow_up_date')) || null,
        assigned_to: clean(formData.get('assigned_to')) || null,
      });
      if (error) return { error: error.message };
    } else if (module === 'attendance') {
      const sessionId = clean(formData.get('session_id'));
      const memberId = clean(formData.get('member_id'));
      const visitorName = clean(formData.get('visitor_name'));
      if (!branchId || !sessionId || (!memberId && !visitorName)) return { error: 'Choose a session and either a member or visitor name.' };
      const { error } = await supabase.from('attendance_records').insert({
        organization_id: profile.organization_id, branch_id: branchId, session_id: sessionId, member_id: memberId || null,
        visitor_name: memberId ? null : visitorName,
        visitor_phone: clean(formData.get('visitor_phone')) || null,
        recorded_by: user.id,
      });
      if (error) return { error: error.message };
    }
    revalidatePath(pathFor(module)); revalidatePath('/dashboard');
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Unable to save this record.' };
  }
}

export async function createAttendanceSession(formData: FormData) {
  try {
    const { supabase, user, profile } = await context();
    const branchId = clean(formData.get('branch_id'));
    const title = clean(formData.get('title'));
    const date = clean(formData.get('session_date'));
    if (!branchId || !title || !date) return { error: 'Complete branch, session title and date.' };
    const { error } = await supabase.from('attendance_sessions').insert({
      organization_id: profile.organization_id, branch_id: branchId, title,
      session_date: date, created_by: user.id,
    });
    if (error) return { error: error.message };
    revalidatePath('/attendance'); return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to create session.' }; }
}

export async function updateModuleStatus(module: string, id: string, status: string) {
  const tables: Record<string, {table:string; column:string}> = {
    members: {table:'members',column:'membership_status'},
    departments: {table:'departments',column:'is_active'},
    workers: {table:'ministry_workers',column:'status'},
    children: {table:'children_ministry_profiles',column:'status'},
    'pastoral-care': {table:'pastoral_care_records',column:'status'},
  };
  const config = tables[module];
  if (!config || !id) return { error: 'Unsupported status change.' };
  try {
    const { supabase } = await context();
    const value = config.column === 'is_active' ? status === 'true' : status;
    const { error } = await supabase.from(config.table).update({[config.column]:value, updated_at:new Date().toISOString()}).eq('id',id);
    if (error) return { error: error.message };
    revalidatePath(pathFor(module)); return { success: true };
  } catch(e) { return {error:e instanceof Error?e.message:'Unable to update record.'}; }
}
