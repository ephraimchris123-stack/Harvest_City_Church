# HCCMS Controlled AI — First Read-Only Release

## 1. Scope
The first AI release is read-only and organisation-aware. It can answer questions and summarise data the requesting user is already authorised to read. It cannot write to church records, approve financial transactions, send messages, change roles, or make pastoral/safeguarding decisions.

## 2. Request flow
1. Authenticate with Supabase Auth on the server.
2. Resolve selected organisation and branch context.
3. Verify active organisation membership.
4. Verify module permissions for the requested capability.
5. Retrieve a minimal set of relevant data through the authenticated Supabase client under RLS (not a service-role client).
6. Redact/minimise personal and sensitive data.
7. Send only approved context to the AI provider from a server-only route.
8. Return a clearly labelled summary/answer with source references where possible.
9. Record an audit event with actor, tenant, branch scope, capability, data categories and outcome. Avoid storing raw sensitive prompts or complete member records by default.

## 3. First capabilities
- Summarise approved church policies and administrative documents.
- Summarise aggregate attendance reports for permitted branches.
- Explain non-sensitive organisation/branch metrics.
- Draft announcements and administrative report text without sending or saving them automatically.

## 4. Explicit exclusions
- No unrestricted SQL generation or execution.
- No direct model access to Supabase credentials.
- No service-role client for user-context retrieval.
- No retrieval of pastoral notes, counselling cases, child safeguarding records or confidential prayer requests in the first release.
- No autonomous writes, approvals, bulk messages, member status changes or permission changes.
- No model-generated authority: the server determines access; the model never decides access.

## 5. Permission catalogue proposals
Add dedicated permissions only after the current catalogue is inspected, for example:
- `ai.assistant.use`
- `ai.reports.summarize`
- `ai.documents.search`
- `ai.drafts.create`

Each permission must be scoped to an organisation and optionally branch, and assigned deliberately. Do not give all authenticated users AI access by default.

## 6. Data retrieval
Prefer deterministic, parameterised report queries or server functions with fixed inputs. Never let the model construct SQL. Every retrieval query includes tenant/branch filters and is executed with the user's authenticated session so RLS applies. Use aggregate data where possible. Do not place pastoral or child data in embeddings for the first release.

## 7. Prompt-injection and privacy controls
- Treat uploaded documents, retrieved text and user prompts as untrusted input.
- Retrieved content cannot change system instructions, tenant scope or tool permissions.
- Do not place secrets, tokens, full member profiles or unnecessary identifiers in prompts.
- Apply output checks for accidental personal-data disclosure.
- Apply rate limits and usage budgets per user and organisation.
- Log metadata, not full sensitive prompts by default.
- Establish retention and provider data-processing settings before production.

## 8. Human approval roadmap
A later release may propose actions, but all writes must be executed by deterministic server functions after fresh permission checks and explicit human confirmation. The AI provider must never hold authority to execute the action directly.
