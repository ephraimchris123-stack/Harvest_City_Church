import { createClient } from '@/lib/supabase/server';
import CommunicationWorkspace from './workspace';

export default async function CommunicationsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: orgId } = await supabase.rpc('hccms_current_org_id');
  if (!auth.user || !orgId) return <main className="p-8"><h1 className="text-xl font-semibold">Communication Center</h1><p className="mt-2 text-sm text-red-600">Sign in and select an organization to continue.</p></main>;
  const [{ data: queue }, { data: templates }, { data: settings }] = await Promise.all([
    supabase.from('hccms_communication_queue').select('*').order('scheduled_at', { ascending: false }).limit(500),
    supabase.from('hccms_communication_templates').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('hccms_communication_automation_settings').select('*').order('automation_key'),
  ]);
  return <CommunicationWorkspace queue={queue ?? []} templates={templates ?? []} settings={settings ?? []}/>;
}
