'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function queueCommunication(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'You must be signed in.' };
  const { data: orgId } = await supabase.rpc('hccms_current_org_id');
  if (!orgId) return { error: 'Organization context could not be determined.' };

  const channel = String(formData.get('channel') || 'sms');
  const recipientPhone = String(formData.get('recipient_phone') || '').trim();
  const recipientEmail = String(formData.get('recipient_email') || '').trim();
  const message = String(formData.get('message') || '').trim();
  const scheduledAtRaw = String(formData.get('scheduled_at') || '').trim();
  if (!message) return { error: 'Message content is required.' };
  if (channel !== 'email' && !recipientPhone) return { error: 'A phone number is required for SMS/WhatsApp.' };
  if (channel === 'email' && !recipientEmail) return { error: 'An email address is required.' };
  if (!['sms','whatsapp','email'].includes(channel)) return { error: 'Unsupported channel.' };

  const scheduledAt = scheduledAtRaw ? new Date(scheduledAtRaw).toISOString() : new Date().toISOString();
  const { error } = await supabase.from('hccms_communication_queue').insert({
    org_id: orgId, recipient_name: String(formData.get('recipient_name') || '').trim() || null,
    recipient_phone: recipientPhone || null, recipient_email: recipientEmail || null,
    channel, category: String(formData.get('category') || 'general'),
    subject: String(formData.get('subject') || '').trim() || null, message,
    scheduled_at: scheduledAt, status: 'pending', created_by: auth.user.id,
  });
  if (error) return { error: error.message };
  revalidatePath('/members/communications');
  return { success: true };
}

export async function saveCommunicationTemplate(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'You must be signed in.' };
  const { data: orgId } = await supabase.rpc('hccms_current_org_id');
  if (!orgId) return { error: 'Organization context could not be determined.' };
  const { error } = await supabase.from('hccms_communication_templates').insert({
    org_id: orgId, name: String(formData.get('name') || '').trim(),
    channel: String(formData.get('channel') || 'sms'), category: String(formData.get('category') || 'general'),
    subject: String(formData.get('subject') || '').trim() || null,
    body: String(formData.get('body') || '').trim(), created_by: auth.user.id,
  });
  if (error) return { error: error.message };
  revalidatePath('/members/communications');
  return { success: true };
}

export async function updateAutomation(formData: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: 'You must be signed in.' };
  const { data: orgId } = await supabase.rpc('hccms_current_org_id');
  if (!orgId) return { error: 'Organization context could not be determined.' };
  const key = String(formData.get('automation_key') || '');
  const enabled = formData.get('enabled') === 'on';
  const channel = String(formData.get('channel') || 'sms');
  if (!['birthday','anniversary','overdue_followup','new_member_onboarding','visitor_followup'].includes(key)) return { error: 'Invalid automation.' };
  const { error } = await supabase.from('hccms_communication_automation_settings').upsert({
    org_id: orgId, automation_key: key, enabled, channel, days_before: Number(formData.get('days_before') || 0), updated_by: auth.user.id, updated_at: new Date().toISOString()
  }, { onConflict: 'org_id,branch_id,automation_key' });
  if (error) return { error: error.message };
  revalidatePath('/members/communications');
  return { success: true };
}
