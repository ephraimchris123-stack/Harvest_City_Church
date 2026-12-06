'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const allowed = new Set(['branches','members','departments','attendance','workers','pastoral-care','events','children','activity-log','reports']);
const clean = (v: FormDataEntryValue | null) => String(v ?? '').trim();
const pathFor = (m: string) => `/${m}`;
const memberStatuses = new Set(['active','visitor','transferred','inactive','deceased']);
const baptismStatuses = new Set(['baptized','not_baptized','unknown']);

async function context() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Your session has expired. Sign in again.');
  const [{ data: organizationId, error: contextError }, { data: profile }] = await Promise.all([
    supabase.rpc('hccms_current_org_id'),
    supabase.from('user_profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ]);
  if (contextError || !organizationId) throw new Error('Your active organisation context could not be verified.');
  // Do not use the legacy user_profiles.organization_id as a tenant selector.
  return { supabase, user, profile: { organization_id: organizationId, full_name: profile?.full_name ?? '' } };
}

async function nextMemberNumber(supabase: any, organizationId: string) {
  const { data, error } = await supabase.rpc('hccms_next_member_number', { target_org: organizationId });
  if (error || !data) throw new Error('Unable to safely generate a member number. Apply migration 0002 first.');
  return String(data);
}

export async function createModuleRecord(module: string, formData: FormData) {
  if (!allowed.has(module)) return { error: 'Unknown module.' };
  try {
    const { supabase, user, profile } = await context();
    const branchId = clean(formData.get('branch_id'));
    const payload: Record<string, any> = { organization_id: profile.organization_id, branch_id: branchId, created_by: user.id };

    if (module === 'branches') {
      const name = clean(formData.get('name'));
      const code = clean(formData.get('branch_code')).toUpperCase();
      if (!name || !/^[A-Z0-9-]{2,20}$/.test(code)) return { error: 'Enter a branch name and valid code (2–20 letters, numbers or hyphens).' };
      const { error } = await supabase.from('branches').insert({ organization_id: profile.organization_id, name, branch_code: code, address: clean(formData.get('address')) || null, phone: clean(formData.get('phone')) || null, email: clean(formData.get('email')) || null });
      if (error) return { error: error.message };
    } else if (module === 'members') {
      const first = clean(formData.get('first_name')); const last = clean(formData.get('last_name'));
      if (!branchId || !first || !last) return { error: 'Select a branch and enter the member name.' };
      const number = clean(formData.get('member_number')) || await nextMemberNumber(supabase, profile.organization_id);
      const baptism = clean(formData.get('baptism_status')) || 'unknown'; const status = clean(formData.get('membership_status')) || 'active';
      if (!baptismStatuses.has(baptism) || !memberStatuses.has(status)) return { error: 'Invalid membership or baptism status.' };
      const { error } = await supabase.from('members').insert({ ...payload, member_number: number, family_id: clean(formData.get('family_id')) || null, first_name: first, last_name: last, other_names: clean(formData.get('other_names')) || null, gender: clean(formData.get('gender')) || 'not_specified', date_of_birth: clean(formData.get('date_of_birth')) || null, phone: clean(formData.get('phone')) || null, email: clean(formData.get('email')) || null, residential_address: clean(formData.get('residential_address')) || null, emergency_contact_name: clean(formData.get('emergency_contact_name')) || null, emergency_contact_phone: clean(formData.get('emergency_contact_phone')) || null, membership_date: clean(formData.get('membership_date')) || undefined, baptism_status: baptism, membership_status: status });
      if (error) return { error: error.message };
    } else if (module === 'departments') {
      if (!branchId || !clean(formData.get('name'))) return { error: 'Select a branch and enter a department name.' };
      const { error } = await supabase.from('departments').insert({ organization_id: profile.organization_id, branch_id: branchId, name: clean(formData.get('name')), description: clean(formData.get('description')) || null, leader_member_id: clean(formData.get('leader_member_id')) || null });
      if (error) return { error: error.message };
    } else if (module === 'workers') {
      if (!branchId || !clean(formData.get('member_id')) || !clean(formData.get('ministry_role'))) return { error: 'Select a branch, member and ministry role.' };
      const { error } = await supabase.from('ministry_workers').insert({ ...payload, member_id: clean(formData.get('member_id')), ministry_role: clean(formData.get('ministry_role')), assigned_department_id: clean(formData.get('assigned_department_id')) || null, start_date: clean(formData.get('start_date')) || new Date().toISOString().slice(0,10), notes: clean(formData.get('notes')) || null });
      if (error) return { error: error.message };
    } else if (module === 'events') {
      if (!branchId || !clean(formData.get('title')) || !clean(formData.get('starts_at'))) return { error: 'Select a branch, event title and start date/time.' };
      const start = new Date(clean(formData.get('starts_at'))); if (Number.isNaN(start.getTime())) return { error: 'Invalid event start date.' };
      const endValue = clean(formData.get('ends_at')); const end = endValue ? new Date(endValue) : null;
      if (end && (Number.isNaN(end.getTime()) || end <= start)) return { error: 'Event end must be after its start.' };
      const { error } = await supabase.from('events').insert({ ...payload, title: clean(formData.get('title')), description: clean(formData.get('description')) || null, location: clean(formData.get('location')) || null, starts_at: start.toISOString(), ends_at: end?.toISOString() ?? null, registration_required: formData.get('registration_required') === 'on' });
      if (error) return { error: error.message };
    } else if (module === 'children') {
      if (!branchId || !clean(formData.get('first_name')) || !clean(formData.get('last_name')) || !clean(formData.get('guardian_name')) || !clean(formData.get('guardian_phone'))) return { error: 'Complete child name and guardian contact details.' };
      const { error } = await supabase.from('children_ministry_profiles').insert({ ...payload, first_name: clean(formData.get('first_name')), last_name: clean(formData.get('last_name')), date_of_birth: clean(formData.get('date_of_birth')) || null, guardian_name: clean(formData.get('guardian_name')), guardian_phone: clean(formData.get('guardian_phone')), emergency_contact_name: clean(formData.get('emergency_contact_name')) || null, emergency_contact_phone: clean(formData.get('emergency_contact_phone')) || null, group_name: clean(formData.get('group_name')) || null });
      if (error) return { error: error.message };
    } else if (module === 'pastoral-care') {
      if (!branchId || !clean(formData.get('care_type')) || !clean(formData.get('subject')) || !clean(formData.get('details'))) return { error: 'Complete the care type, subject and confidential notes.' };
      const { error } = await supabase.from('pastoral_care_records').insert({ ...payload, member_id: clean(formData.get('member_id')) || null, care_type: clean(formData.get('care_type')), subject: clean(formData.get('subject')), details: clean(formData.get('details')), follow_up_date: clean(formData.get('follow_up_date')) || null, assigned_to: clean(formData.get('assigned_to')) || null });
      if (error) return { error: error.message };
    } else if (module === 'attendance') {
      const sessionId = clean(formData.get('session_id')); const memberId = clean(formData.get('member_id')); const visitorName = clean(formData.get('visitor_name'));
      if (!branchId || !sessionId || (!memberId && !visitorName)) return { error: 'Choose a session and either a member or visitor name.' };
      const { error } = await supabase.from('attendance_records').insert({ organization_id: profile.organization_id, branch_id: branchId, session_id: sessionId, member_id: memberId || null, visitor_name: memberId ? null : visitorName, visitor_phone: clean(formData.get('visitor_phone')) || null, recorded_by: user.id });
      if (error) return { error: error.message };
    }
    revalidatePath(pathFor(module)); revalidatePath('/dashboard'); return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to save this record.' }; }
}

export async function updateMember(id: string, formData: FormData) {
  if (!id) return { error: 'Member ID is required.' };
  try {
    const { supabase, profile } = await context();
    const first = clean(formData.get('first_name')); const last = clean(formData.get('last_name'));
    const status = clean(formData.get('membership_status')); const baptism = clean(formData.get('baptism_status'));
    if (!first || !last) return { error: 'First and last name are required.' };
    if (!memberStatuses.has(status) || !baptismStatuses.has(baptism)) return { error: 'Invalid membership or baptism status.' };
    const { error } = await supabase.from('members').update({ first_name: first, last_name: last, other_names: clean(formData.get('other_names')) || null, gender: clean(formData.get('gender')) || 'not_specified', date_of_birth: clean(formData.get('date_of_birth')) || null, phone: clean(formData.get('phone')) || null, email: clean(formData.get('email')) || null, residential_address: clean(formData.get('residential_address')) || null, emergency_contact_name: clean(formData.get('emergency_contact_name')) || null, emergency_contact_phone: clean(formData.get('emergency_contact_phone')) || null, membership_date: clean(formData.get('membership_date')) || undefined, baptism_status: baptism, membership_status: status, family_id: clean(formData.get('family_id')) || null, updated_at: new Date().toISOString() }).eq('id', id).eq('organization_id', profile.organization_id);
    if (error) return { error: error.message };
    revalidatePath('/members'); revalidatePath('/dashboard'); return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to update member.' }; }
}

export async function bulkUpdateMemberStatus(ids: string[], status: string) {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) return { error: 'Select between 1 and 500 members.' };
  if (!memberStatuses.has(status)) return { error: 'Invalid membership status.' };
  try {
    const { supabase, profile } = await context();
    const { error } = await supabase.from('members').update({ membership_status: status, updated_at: new Date().toISOString() }).in('id', ids).eq('organization_id', profile.organization_id);
    if (error) return { error: error.message };
    revalidatePath('/members'); return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Bulk update failed.' }; }
}

export async function createFamily(formData: FormData) {
  try {
    const { supabase, profile } = await context();
    const branchId = clean(formData.get('branch_id')); const familyName = clean(formData.get('family_name'));
    if (!branchId || familyName.length < 2) return { error: 'Select a branch and enter a family name.' };
    const { error } = await supabase.from('families').insert({ organization_id: profile.organization_id, branch_id: branchId, family_name: familyName, primary_contact_phone: clean(formData.get('primary_contact_phone')) || null, address: clean(formData.get('address')) || null });
    if (error) return { error: error.message };
    revalidatePath('/members'); return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to create family.' }; }
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (ch === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((ch === '\n' || ch === '\r') && !quoted) { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(v => v.trim())) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some(v => v.trim())) rows.push(row);
  return rows;
}

export async function importMembersCsv(formData: FormData) {
  try {
    const { supabase, profile, user } = await context();
    const file = formData.get('file'); if (!(file instanceof File)) return { error: 'Choose a CSV file.' };
    if (file.size > 2 * 1024 * 1024) return { error: 'CSV must be 2 MB or smaller.' };
    const parsed = parseCsv(await file.text()); if (parsed.length < 2) return { error: 'CSV must contain a header and at least one data row.' };
    const headers = parsed[0].map(h => h.trim().toLowerCase().replace(/^\uFEFF/, ''));
    const required = ['first_name','last_name','branch_id'];
    if (required.some(h => !headers.includes(h))) return { error: 'CSV must include first_name, last_name and branch_id columns.' };
    const rows = parsed.slice(1); if (rows.length > 500) return { error: 'Import is limited to 500 rows per upload.' };
    const results = { imported: 0, skipped: 0, errors: [] as string[] };
    for (let i = 0; i < rows.length; i++) {
      const values = rows[i]; const record: Record<string,string> = {};
      headers.forEach((h, idx) => record[h] = String(values[idx] ?? '').trim());
      const first = record.first_name; const last = record.last_name; const branchId = record.branch_id;
      if (!first || !last || !branchId) { results.skipped++; results.errors.push(`Row ${i + 2}: missing first_name, last_name or branch_id.`); continue; }
      const status = record.membership_status || 'active'; const baptism = record.baptism_status || 'unknown';
      if (!memberStatuses.has(status) || !baptismStatuses.has(baptism)) { results.skipped++; results.errors.push(`Row ${i + 2}: invalid membership_status or baptism_status.`); continue; }
      const memberNumber = record.member_number || await nextMemberNumber(supabase, profile.organization_id);
      const { error } = await supabase.from('members').insert({ organization_id: profile.organization_id, branch_id: branchId, created_by: user.id, member_number: memberNumber, first_name: first, last_name: last, other_names: record.other_names || null, gender: record.gender || 'not_specified', date_of_birth: record.date_of_birth || null, phone: record.phone || null, email: record.email || null, residential_address: record.residential_address || null, emergency_contact_name: record.emergency_contact_name || null, emergency_contact_phone: record.emergency_contact_phone || null, membership_date: record.membership_date || undefined, baptism_status: baptism, membership_status: status });
      if (error) { results.skipped++; results.errors.push(`Row ${i + 2}: ${error.message}`); } else results.imported++;
    }
    revalidatePath('/members');
    return { success: true, ...results };
  } catch (e) { return { error: e instanceof Error ? e.message : 'CSV import failed.' }; }
}

export async function createAttendanceSession(formData: FormData) {
  try { const { supabase, user, profile } = await context(); const branchId = clean(formData.get('branch_id')); const title = clean(formData.get('title')); const date = clean(formData.get('session_date')); if (!branchId || !title || !date) return { error: 'Complete branch, session title and date.' }; const { error } = await supabase.from('attendance_sessions').insert({ organization_id: profile.organization_id, branch_id: branchId, title, session_date: date, created_by: user.id }); if (error) return { error: error.message }; revalidatePath('/attendance'); return { success: true }; } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to create session.' }; }
}

export async function updateModuleStatus(module: string, id: string, status: string) {
  const tables: Record<string,{table:string;column:string}> = { members:{table:'members',column:'membership_status'}, departments:{table:'departments',column:'is_active'}, workers:{table:'ministry_workers',column:'status'}, children:{table:'children_ministry_profiles',column:'status'}, 'pastoral-care':{table:'pastoral_care_records',column:'status'} };
  const config = tables[module]; if (!config || !id) return { error: 'Unsupported status change.' };
  try { const { supabase } = await context(); const value = config.column === 'is_active' ? status === 'true' : status; const { error } = await supabase.from(config.table).update({ [config.column]: value, updated_at: new Date().toISOString() }).eq('id', id); if (error) return { error: error.message }; revalidatePath(pathFor(module)); return { success: true }; } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to update record.' }; }
}

export async function uploadMemberPhoto(formData: FormData) {
  try {
    const { supabase, profile } = await context();
    const memberId = clean(formData.get('member_id'));
    const file = formData.get('photo');
    if (!memberId || !(file instanceof File) || file.size === 0) return { error: 'Choose a photo and member.' };
    if (file.size > 5 * 1024 * 1024) return { error: 'Photo must be 5 MB or smaller.' };
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return { error: 'Only JPG, PNG and WebP photos are allowed.' };
    const { data: member, error: memberError } = await supabase.from('members').select('id,organization_id,branch_id,profile_photo_path').eq('id',memberId).eq('organization_id',profile.organization_id).single();
    if (memberError || !member) return { error: 'Member not found or access denied.' };
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${member.organization_id}/${member.branch_id}/${member.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('hccms-member-photos').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) return { error: uploadError.message };
    const { error: updateError } = await supabase.from('members').update({ profile_photo_path: path, updated_at: new Date().toISOString() }).eq('id', member.id).eq('organization_id', profile.organization_id);
    if (updateError) { await supabase.storage.from('hccms-member-photos').remove([path]); return { error: updateError.message }; }
    if (member.profile_photo_path) await supabase.storage.from('hccms-member-photos').remove([member.profile_photo_path]);
    revalidatePath(`/members/${member.id}`); revalidatePath('/members');
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to upload member photo.' }; }
}

// Members Management 3.0 — Ministry & Member Engagement
export async function createMemberFollowup(formData: FormData) {
  try {
    const { supabase, user, profile } = await context();
    const branchId = clean(formData.get('branch_id'));
    const memberId = clean(formData.get('member_id')) || null;
    const type = clean(formData.get('followup_type'));
    const subject = clean(formData.get('subject'));
    const visitorName = clean(formData.get('visitor_name')) || null;
    if (!branchId || !subject || !['new_member','visitor','pastoral','general'].includes(type) || (!memberId && !visitorName)) return { error: 'Complete branch, follow-up type, subject and member/visitor details.' };
    const { error } = await supabase.from('member_followups').insert({ organization_id: profile.organization_id, branch_id: branchId, member_id: memberId, followup_type: type, subject, visitor_name: visitorName, visitor_phone: clean(formData.get('visitor_phone')) || null, assigned_to: clean(formData.get('assigned_to')) || null, due_date: clean(formData.get('due_date')) || null, notes: clean(formData.get('notes')) || null, created_by: user.id });
    if (error) return { error: error.message };
    revalidatePath('/members/engagement');
    if (memberId) revalidatePath(`/members/${memberId}`);
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to create follow-up.' }; }
}

export async function updateMemberFollowupStatus(id: string, status: string) {
  if (!id || !['pending','in_progress','completed','cancelled'].includes(status)) return { error: 'Invalid follow-up update.' };
  try {
    const { supabase, profile } = await context();
    const { error } = await supabase.from('member_followups').update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', id).eq('organization_id', profile.organization_id);
    if (error) return { error: error.message };
    revalidatePath('/members/engagement');
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to update follow-up.' }; }
}

export async function assignMemberToDepartment(formData: FormData) {
  try {
    const { supabase, profile } = await context();
    const memberId = clean(formData.get('member_id'));
    const departmentId = clean(formData.get('department_id'));
    const joinedAt = clean(formData.get('joined_at')) || new Date().toISOString().slice(0,10);
    if (!memberId || !departmentId) return { error: 'Select a member and ministry/department.' };
    const [{ data: member, error: memberError }, { data: department, error: departmentError }] = await Promise.all([
      supabase.from('members').select('id,branch_id,organization_id').eq('id',memberId).eq('organization_id',profile.organization_id).single(),
      supabase.from('departments').select('id,branch_id,organization_id,is_active').eq('id',departmentId).eq('organization_id',profile.organization_id).single()
    ]);
    if (memberError || !member) return { error: 'Member not found or access denied.' };
    if (departmentError || !department || !department.is_active) return { error: 'Department not found or inactive.' };
    if (member.branch_id !== department.branch_id) return { error: 'Member and department must belong to the same branch. Transfer the member first.' };
    const { error } = await supabase.from('department_members').upsert({ department_id: departmentId, member_id: memberId, branch_id: member.branch_id, joined_at: joinedAt, left_at: null }, { onConflict: 'department_id,member_id' });
    if (error) return { error: error.message };
    revalidatePath('/members/engagement'); revalidatePath(`/members/${memberId}`); revalidatePath('/departments');
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to assign ministry.' }; }
}

export async function endMemberDepartmentMembership(memberId: string, departmentId: string, leftAt?: string) {
  if (!memberId || !departmentId) return { error: 'Member and department are required.' };
  try {
    const { supabase } = await context();
    const { error } = await supabase.from('department_members').update({ left_at: leftAt || new Date().toISOString().slice(0,10) }).eq('member_id',memberId).eq('department_id',departmentId).is('left_at',null);
    if (error) return { error: error.message };
    revalidatePath('/members/engagement'); revalidatePath(`/members/${memberId}`);
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to end ministry membership.' }; }
}

export async function transferMemberBranch(formData: FormData) {
  try {
    const { supabase } = await context();
    const memberId = clean(formData.get('member_id'));
    const targetBranch = clean(formData.get('target_branch_id'));
    const date = clean(formData.get('transfer_date')) || new Date().toISOString().slice(0,10);
    const reason = clean(formData.get('reason')) || null;
    if (!memberId || !targetBranch) return { error: 'Select a member and destination branch.' };
    const { error } = await supabase.rpc('hccms_transfer_member_branch', { target_member: memberId, target_branch: targetBranch, transfer_date: date, transfer_reason: reason });
    if (error) return { error: error.message };
    revalidatePath('/members'); revalidatePath('/members/engagement'); revalidatePath(`/members/${memberId}`);
    return { success: true };
  } catch (e) { return { error: e instanceof Error ? e.message : 'Unable to transfer member.' }; }
}
