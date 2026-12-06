'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function switchChurchContext(formData: FormData) {
  const organizationId = String(formData.get('organization_id') ?? '').trim();
  const branchValue = String(formData.get('branch_id') ?? '').trim();
  const branchId = branchValue || null;
  if (!organizationId) redirect('/dashboard?context_error=Choose%20an%20organisation.');

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect('/login');

  // The database RPC is the authority: it validates active membership and branch access.
  const { error } = await supabase.rpc('hccms_set_tenant_context', {
    target_org: organizationId,
    target_branch: branchId,
  });
  if (error) redirect(`/dashboard?context_error=${encodeURIComponent('Context was not changed. ' + error.message)}`);

  revalidatePath('/', 'layout');
  redirect('/dashboard?context_changed=1');
}
