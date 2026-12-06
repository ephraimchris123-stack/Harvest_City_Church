# Security and Release Gates

## Tenant isolation tests
Create at least two test organisations (Org A and Org B), two branches per organisation, and users with distinct scopes:
- Org A organisation administrator.
- Org A Branch A worker.
- Org A Branch B worker.
- Org B organisation administrator.
- User belonging to both organisations with different roles in each.

Required negative tests:
1. Org A user cannot select, insert, update or delete Org B rows.
2. Org A Branch A worker cannot read or mutate Branch B records without a grant.
3. A branch ID from Org B cannot be inserted with Org A organisation ID.
4. A user cannot self-assign an organisation membership or elevated role.
5. Switching to an organisation without active membership fails.
6. Revoked/suspended membership immediately blocks access.
7. A server action cannot bypass RLS using a client-supplied organisation ID.
8. Storage paths from another organisation cannot be listed or downloaded.
9. Views, RPCs, exports and dashboard aggregates do not leak another tenant's data.
10. A user with AI permission but without finance permission cannot obtain finance data through AI.

## AI tests
- AI requests without authentication fail.
- AI requests without `ai.query` permission fail.
- AI requests for an unselected/unapproved organisation fail.
- Retrieval is filtered before model invocation.
- Pastoral/safeguarding records are excluded from initial retrieval.
- Prompt injection inside a retrieved document cannot alter system policy or invoke tools.
- No model-generated action executes in read-only mode.
- AI provider credentials are absent from browser bundles.
- Audit records contain minimal metadata and do not store secrets or unnecessary personal data.

## Release blockers
Do not release until all tests pass in a staging-like environment, the RLS policies are reviewed, backup/restore is tested, and a human security review signs off.
