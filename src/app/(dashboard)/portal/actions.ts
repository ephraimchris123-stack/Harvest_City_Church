'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function markPortalNotificationRead(formData: FormData) {
  const id = String(formData.get('notification_id') || '');
  if (!id) return;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Authentication required.');
  const { error } = await supabase.rpc('hccms_mark_portal_notification_read', { p_notification_id: id });
  if (error) throw new Error(error.message);
  revalidatePath('/portal');
}
