// ILLUSTRATIVE REFERENCE ONLY — adapt query/table/column names after the approved DB migration.
// This is not a drop-in file. Keep it server-only; do not import into Client Components.

import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const COOKIE_NAME = 'hccms_active_context';

type ChurchContext = {
  organizationId: string;
  organizationName: string;
  branchId: string | null; // null means all authorised branches only if membership scope permits it
  branchName: string | null;
};

export async function requireChurchContext(): Promise<ChurchContext> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect('/login');

  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  let selected: { organizationId?: string; branchId?: string | null } = {};
  try { selected = raw ? JSON.parse(raw) : {}; } catch { selected = {}; }

  // TODO: query organization_memberships joined to organizations, filtering:
  // user_id = user.id AND membership_status = 'active'.
  // If selected org is absent/invalid, redirect to /select-organization.
  // Do not infer membership from user_profiles.organization_id after migration.
  const { data: membership } = await supabase
    .from('organization_memberships')
    .select('organization_id, organizations(name)')
    .eq('user_id', user.id)
    .eq('membership_status', 'active')
    .eq('organization_id', selected.organizationId ?? '')
    .maybeSingle();

  if (!membership) redirect('/select-organization');

  let branchName: string | null = null;
  if (selected.branchId) {
    // TODO: branch access must be independently checked by RLS and membership/role policies.
    const { data: branch } = await supabase
      .from('branches')
      .select('id, name')
      .eq('id', selected.branchId)
      .eq('organization_id', membership.organization_id)
      .maybeSingle();
    if (!branch) redirect('/select-branch');
    branchName = branch.name;
  }

  const org = membership.organizations as unknown as { name: string };
  return {
    organizationId: membership.organization_id,
    organizationName: org.name,
    branchId: selected.branchId ?? null,
    branchName,
  };
}

// Server action sketch. In production, validate requested IDs with authenticated RLS queries,
// set secure/httpOnly/sameSite cookies, and audit the switch. Never accept an unverified ID.
export async function setActiveChurchContext(input: { organizationId: string; branchId?: string | null }) {
  'use server';
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthenticated');

  const { data: membership } = await supabase
    .from('organization_memberships')
    .select('organization_id')
    .eq('user_id', user.id)
    .eq('organization_id', input.organizationId)
    .eq('membership_status', 'active')
    .maybeSingle();
  if (!membership) throw new Error('Organisation access denied');

  if (input.branchId) {
    // TODO: verify branch membership via the approved hccms_has_branch_access contract/RLS.
    const { data: branch } = await supabase
      .from('branches')
      .select('id')
      .eq('id', input.branchId)
      .eq('organization_id', input.organizationId)
      .maybeSingle();
    if (!branch) throw new Error('Branch access denied');
  }

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, JSON.stringify({
    organizationId: input.organizationId,
    branchId: input.branchId ?? null,
  }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}
