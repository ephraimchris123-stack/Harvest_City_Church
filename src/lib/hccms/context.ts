import 'server-only';
import { createClient } from '@/lib/supabase/server';

export type ChurchContext = {
  organizationId: string; organizationName: string; branchId: string | null; branchName: string | null;
  organizations: Array<{ id: string; name: string; isDefault: boolean }>;
  branches: Array<{ id: string; name: string }>;
};

export async function getChurchContext(): Promise<ChurchContext | null> {
  const supabase = await createClient();
  const [{ data: { user } }, { data: currentOrg }, { data: currentBranch }] = await Promise.all([
    supabase.auth.getUser(), supabase.rpc('hccms_current_org_id'), supabase.rpc('hccms_current_branch_id'),
  ]);
  if (!user || !currentOrg) return null;
  const { data: memberships, error: membershipError } = await supabase.from('organization_memberships')
    .select('organization_id,is_default').eq('user_id', user.id).eq('is_active', true);
  if (membershipError || !memberships?.length) return null;
  const orgIds = memberships.map((m: any) => String(m.organization_id));
  const [{ data: organizations }, { data: branches }] = await Promise.all([
    supabase.from('organizations').select('id,name').in('id', orgIds),
    supabase.from('branches').select('id,name').eq('organization_id', currentOrg).eq('is_active', true).order('name'),
  ]);
  const activeOrg = (organizations ?? []).find((o: any) => o.id === currentOrg);
  if (!activeOrg) return null;
  const orgs = (memberships ?? []).map((m: any) => ({
    id: String(m.organization_id), name: String((organizations ?? []).find((o: any) => o.id === m.organization_id)?.name ?? 'Church organisation'), isDefault: Boolean(m.is_default),
  }));
  const branchRows = (branches ?? []).map((b: any) => ({ id: String(b.id), name: String(b.name) }));
  const selectedBranch = branchRows.find((b) => b.id === currentBranch) ?? null;
  return { organizationId: String(currentOrg), organizationName: activeOrg.name, branchId: selectedBranch?.id ?? null, branchName: selectedBranch?.name ?? null, organizations: orgs, branches: branchRows };
}
