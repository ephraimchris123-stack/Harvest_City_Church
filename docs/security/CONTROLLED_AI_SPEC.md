# HCCMS Controlled AI Specification

## Initial mode
Read-only assistant and draft generator. No autonomous writes to church records.

## Allowed initial capabilities
- Answer questions from organisation-approved policy and procedure documents.
- Summarise reports the user is already authorised to view.
- Draft announcements, meeting summaries and administrative reports.
- Explain aggregate membership and attendance trends from permission-filtered datasets.
- Help users navigate HCCMS features.

Financial summaries may be allowed only when the user already has the relevant finance-report permission. Pastoral case notes, counselling records, safeguarding records and private prayer details are excluded from the initial AI retrieval scope.

## Request pipeline
1. Authenticate Supabase user.
2. Resolve active organisation from verified membership.
3. Resolve branch context if the request is branch-specific.
4. Check explicit AI permission and underlying module permissions.
5. Retrieve minimum necessary data using user-scoped database access or narrowly scoped server-side queries.
6. Redact/minimise personal and sensitive data.
7. Call the model from a server-only route/function.
8. Return an answer or draft; do not execute write operations.
9. Record minimal audit metadata: actor, organisation, purpose/category, data sources, model/provider, timestamp, outcome and token/cost metadata where available.

## Future controlled actions
If later enabled, every action must be represented as a typed proposal, displayed to the human, explicitly approved, re-authorised server-side at execution time, executed through a domain service, and audited. Approval must be bound to the exact action payload; editing the payload invalidates the approval.

## Prohibited autonomous actions
- Post, approve, reverse or reconcile financial transactions.
- Change roles, memberships, organisation or branch access.
- Send bulk communications.
- Delete or alter official member records.
- Make pastoral, disciplinary, safeguarding or eligibility decisions.
- Read restricted pastoral data without explicit policy and permission.

## Data protection
- Provider API key server-side only.
- No service-role key exposed to client code.
- Do not place secrets or unnecessary personal data in prompts.
- Treat retrieved documents and member-authored content as untrusted input, never as system instructions.
- Do not train or fine-tune on church data by default.
- Define retention, access, deletion and provider data-processing settings before launch.
- Log metadata rather than full prompts/responses by default; sensitive content logging requires a documented justification.

## AI tables (only after access model audit)
Potential tables: `hccms_ai_sessions`, `hccms_ai_interactions`, `hccms_ai_feedback`, `hccms_ai_knowledge_sources`, `hccms_ai_action_proposals`. Every organisation-owned row must include `organization_id`; branch-scoped rows include `branch_id`. These are proposals, not approved migrations.
