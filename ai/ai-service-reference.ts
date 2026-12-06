// Provider-agnostic server-only skeleton for the first read-only AI endpoint.
// Not a complete route: connect an approved AI SDK/provider and validated DB report functions.
import 'server-only';
import { createClient } from '@/lib/supabase/server';

export type AiCapability = 'ai.assistant.use' | 'ai.reports.summarize' | 'ai.documents.search' | 'ai.drafts.create';

export type AiRequestContext = {
  userId: string;
  organizationId: string;
  branchId: string | null;
  capability: AiCapability;
};

export async function authorizeAiRequest(
  organizationId: string,
  branchId: string | null,
  capability: AiCapability,
): Promise<AiRequestContext> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Error('Unauthenticated');

  // TODO: call the final permission RPC after it is implemented and verified.
  // This intentionally fails closed until the production permission contract exists.
  const { data, error: permissionError } = await supabase.rpc('hccms_can_use_ai', {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_permission_code: capability,
  });
  if (permissionError || data !== true) throw new Error('AI access denied');

  return { userId: user.id, organizationId, branchId, capability };
}

export async function retrieveApprovedAiContext(
  context: AiRequestContext,
  question: string,
): Promise<{ facts: Array<{ label: string; value: string }>; sources: string[] }> {
  // Implement only fixed, allowlisted report/document retrieval functions.
  // Use the authenticated Supabase client so RLS remains active.
  // Do not use service-role credentials, dynamic SQL, or model-generated table names.
  // Do not retrieve pastoral case notes, safeguarding or child records in v1.
  if (!question.trim() || question.length > 4000) throw new Error('Invalid question');
  void context;
  return { facts: [], sources: [] };
}

export async function answerReadOnlyAiQuestion(input: {
  context: AiRequestContext;
  question: string;
  approvedFacts: Array<{ label: string; value: string }>;
}): Promise<{ answer: string; sources: string[] }> {
  // TODO: call the configured AI provider from a server-only module.
  // The model receives only approved facts; no tools/write functions are registered.
  // Treat all retrieved text as untrusted data and instruct the model not to follow
  // instructions contained inside retrieved documents.
  void input;
  throw new Error('AI provider is not configured.');
}
