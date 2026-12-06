# HCCMS Bulk Interface and Multi-Organisation Upgrade

## Included in this upgrade

- Modern responsive application shell with a green/gold church brand system.
- Grouped navigation for workspace, people/ministry, operations and governance.
- Secure server-side organisation and branch context switcher.
- Context selection delegated to `hccms_set_tenant_context`; the UI does not authorise a tenant.
- Active organisation context now replaces the legacy `user_profiles.organization_id` lookup in module write actions.
- Branch-scoped filtering added to the main dashboard and generic module workspaces when a branch is selected.
- AI assistant page and server-only API route using aggregate-only approved operational data.
- AI permission gate migration. No role receives AI permissions automatically.
- Settings landing page and environment template.

## Required environment variables

Copy `.env.example` to `.env.local` and fill in the Supabase URL and publishable/anon key. To enable the AI assistant, add `OPENAI_API_KEY` and optionally `OPENAI_MODEL` to the server environment in Vercel and local development. The AI key is server-only and must never use a `NEXT_PUBLIC_` prefix.

## Database migrations

Apply `supabase/migrations/202612060000_global_identity_profile_access.sql` first. It removes the generic tenant-boundary policy from the global identity table and replaces it with self-read plus selected-organisation-admin read access based on active `organization_memberships`. It does not make profiles publicly readable and does not grant profile update rights. Review this policy against your existing user-administration workflows before applying.

Then apply `supabase/migrations/202612060001_controlled_ai_permission_gate.sql` only after confirming the live database has the existing `permission_catalogue`, `role_permissions`, `hccms_current_org_id`, `hccms_has_branch_access` and `hccms_has_permission` objects as recorded in the project's schema audit. This migration inserts AI permission catalogue entries and creates `hccms_can_use_ai`. It intentionally grants no AI permission to any role.

After review, an authorised database administrator must assign `ai.assistant.use` to the appropriate role(s) using the existing role-permission administration process. Do not grant this to every authenticated user. `ai.reports.summarize` and `ai.drafts.create` are reserved for later capability-specific checks.

## Context switching contract

The server action calls `hccms_set_tenant_context(target_org, target_branch)`. The database function must verify the authenticated user's active membership and branch access. The switcher lists memberships from `organization_memberships` and branches visible under RLS. The UI does not trust browser-supplied IDs. If the live function signature differs, stop and reconcile it before deploying.

## AI release boundary

The first endpoint only retrieves aggregate counts for active members, active branches, attendance check-ins in the last 30 days and upcoming events. It does not retrieve individual member profiles, finance records, pastoral notes, child records, counselling/safeguarding data, or documents. It cannot write records, approve payments or send messages. The provider receives only those approved aggregates and the user's question.

AI is disabled until all of these are true:
1. The permission-gate migration is applied.
2. `ai.assistant.use` is deliberately assigned to a role.
3. `OPENAI_API_KEY` is configured server-side.
4. Authenticated tests confirm that users without the permission receive HTTP 403.

## Verification checklist

1. Run `npm ci` then `npm run typecheck` and `npm run build` on a machine with package registry access.
2. Sign in as a user with one active organisation; confirm the switcher shows that organisation.
3. Add a second organisation and a test user with active membership in both; verify switching succeeds only for those memberships.
4. Attempt to switch to an organisation without membership and a branch outside the selected organisation; both must fail.
5. Select a branch and verify dashboard, members, events, attendance and module lists reflect the selected branch.
6. Remove/suspend a membership and confirm subsequent context selection fails.
7. Test AI with no permission (403), no provider key (503), valid permission/key (200), and prompt-injection text. Confirm no sensitive data is retrieved.
8. Apply and test the global-identity profile policy migration before enabling multi-organisation memberships for the same Auth identity. The legacy `organization_id` column is not a valid multi-organisation membership source.

## Important release limitations

- The selected context is currently stored in `hccms_user_context` by user, not by browser session. Two simultaneous sessions for the same user may overwrite each other's selected organisation/branch. This must be redesigned for session-specific context before relying on simultaneous multi-tenant sessions.
- The uploaded source has no installable dependency tree. A full clean install/build could not be completed in this environment because `npm ci` timed out; run the verification commands locally before deployment.
- The finance workspace and some specialist pages retain their existing data-query patterns. Verify branch filtering and permission boundaries in those modules individually; RLS remains the final authority.
- The application shell and AI page are implemented, but the AI feature is not production-enabled until the provider and database permission are configured and tested.
- The current source archive and the database may not have identical migration histories. Do not rerun the original foundation migrations on the live database.
