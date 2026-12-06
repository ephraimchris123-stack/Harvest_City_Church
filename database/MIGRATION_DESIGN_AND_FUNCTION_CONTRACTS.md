# Database Migration Design, Function Contracts, RLS and Storage

## Status
Design specification only. Do not execute this file as SQL. Exact DDL depends on the live column inventory, FK output, helper function bodies, and RLS policies, which have not yet been supplied.

## 1. Additive migration sequence

### Migration A — membership foundation
1. Create `organization_memberships` with the constraints described in `FINAL_TENANCY_MODEL.md`.
2. Backfill one active membership for each existing `(user_profiles.id, user_profiles.organization_id)` pair.
3. Validate that every existing profile references a valid organisation and that no duplicate membership exists.
4. Add tenant scope to `user_role_assignments` if missing; backfill from `branch_id -> branches.organization_id`, otherwise from the legacy profile organisation.
5. Validate branch and organisation consistency before adding composite FKs.
6. Add indexes and unique constraints only after duplicate detection.
7. Keep `user_profiles.organization_id` temporarily for compatibility; do not drop it in this release.

### Migration B — authorisation functions
Deploy new helper functions alongside the current helpers first. Test them with real authenticated JWT contexts. Only then update policies and dependent RPCs. Keep old signatures until all callers are migrated.

### Migration C — RLS and storage
Replace policies table-by-table, not with a broad dynamic policy generator. For each table verify `USING` and `WITH CHECK` for SELECT/UPDATE/DELETE/INSERT, including tenant and branch scope. Check policies for both permissive and restrictive composition; a permissive policy can widen access when another permissive policy is present.

### Migration D — views
Use `security_invoker = true` for views that should obey caller RLS (supported by the project's PostgreSQL version). Check grants on every view. `hccms_church_intelligence` currently has no tenant predicate in its view definition; it must not be granted to ordinary users until caller RLS and branch/organisation permissions are proven. Add explicit organisation and branch filtering in the API as well.

## 2. Function contracts

Implement and test these contracts using the verified live schema. These are contracts, not replacement SQL bodies.

### `hccms_is_org_member(target_org uuid) returns boolean`
True only when `auth.uid()` has an active `organization_memberships` row for `target_org` and the associated profile is active. False for anonymous, suspended, revoked, missing or malformed context.

### `hccms_has_branch_access(target_branch uuid) returns boolean`
Resolve branch's organisation. Return true only if user has active membership in that organisation and either (a) an active organisation-scope role that explicitly includes all branches, or (b) explicit `branch_user_access`, or (c) an active branch-scoped role assignment. Never trust a branch UUID without checking its parent organisation.

### `hccms_has_permission(permission_code text, target_branch uuid) returns boolean`
Resolve branch and organisation. Require active organisation membership, then find an active role assignment scoped to that organisation and either that branch or organisation-wide. Join `role_permissions` and `permission_catalogue` using the exact live schema. Deny by default. If the caller has no matching permission, return false. This function must not grant permissions merely because `target_branch IS NULL`; implement a separate organisation-scope overload if needed.

### `hccms_is_org_admin(target_org uuid) returns boolean`
True only for an active organisation-scope assignment whose role has the approved organisation-administration capability. Do not infer admin status solely from a hardcoded role name if the permission catalogue is the source of truth.

### `hccms_current_org_id() returns uuid`
Do not use as the sole tenant security boundary after multi-membership. For backwards compatibility it may return a server-validated selected organisation only if membership is active; otherwise NULL. New RLS policies should use row-based `hccms_is_org_member(row.organization_id)` and branch checks, not depend exclusively on one global current organisation.

## 3. Function hardening

- All security-definer functions use a fixed safe `search_path` (prefer `pg_catalog, public` or fully-qualified names plus `pg_temp` only when needed).
- Revoke EXECUTE from `PUBLIC` and `anon` for internal authorization helpers; grant only to `authenticated` and `service_role` where justified.
- Never expose a helper that reveals another user's organisation membership to anonymous callers.
- Keep functions `STABLE` only if they do not mutate state.
- Fully qualify tables/functions inside SECURITY DEFINER functions.
- Test behaviour for anonymous, authenticated, suspended membership, branch-only role, organisation-wide role and revoked membership.

The observed grant result shows `hccms_current_org_id` EXECUTE for PUBLIC and anon. This is unnecessary exposure and should be removed after confirming no public workflow relies on it. Execute privilege alone does not prove data leakage; inspect the function body and return value first.

## 4. RLS policy patterns

For organisation-owned table `T(organization_id, ...)`:
- SELECT: `hccms_is_org_member(organization_id)` plus any module permission required.
- INSERT: same tenant check in `WITH CHECK`, plus create permission.
- UPDATE: tenant check and edit permission in both `USING` and `WITH CHECK`.
- DELETE: tenant check and explicit delete permission.

For branch-owned table `T(organization_id, branch_id, ...)`:
- Require `hccms_is_org_member(organization_id)` AND `hccms_has_branch_access(branch_id)`.
- Verify the branch belongs to the same `organization_id`; enforce this structurally with composite FK where possible.
- For sensitive domains add extra permissions (e.g. pastoral case read/write) and case assignment restrictions.

Avoid a single `FOR ALL` policy for sensitive or financial tables. Separate read, insert, update and delete policies so privileges are not accidentally broader than intended. Ensure table GRANTs are also least-privilege; RLS does not grant SQL privileges.

## 5. Storage layout and policies

Recommended object path:
`{organization_uuid}/{branch_uuid}/{resource_type}/{record_uuid}/{filename}`

For organisation-wide files use a reserved, explicit organisation-level folder convention rather than omitting tenant identity. Storage policies must:
- Check bucket ID.
- Parse and validate organisation UUID from path segment 1.
- Parse branch UUID from path segment 2 for branch resources.
- Call `hccms_is_org_member(org_id)` and `hccms_has_branch_access(branch_id)`.
- Enforce matching organisation/branch relationship.
- Apply read/write-specific permission checks.
- Reject malformed paths.

The current member-photo policies already use `{org}/{branch}/...`, which is a useful convention. They currently call `hccms_current_org_id()`; migrate them to row/path-based membership checks only after helper functions are tested. Do not use a permissive fallback for parse errors.

## 6. Migration preflight checks

Before DDL:
- Find duplicate `(organization_id,user_id)` membership candidates.
- Find profiles with invalid/null organization IDs.
- Find role assignments whose branch's organisation differs from the user's legacy organisation.
- Find branch access rows without active membership.
- Find duplicate role assignments that would violate target uniqueness.
- Confirm no orphaned branch records.
- Confirm view security options and grants.
- Confirm all dependent functions and policies.

After DDL:
- Verify membership backfill counts equal eligible profile counts.
- Verify all role assignments map to one organisation.
- Verify no branch grants cross tenants.
- Re-run policy inventory and isolation tests.

## 7. Migration ledger note

The query output listing `auth.schema_migrations`, `realtime.schema_migrations` and `storage.migrations` does not establish the migration history for the HCCMS public schema. The initial query referenced `supabase_migrations.schema_migrations`, which is absent in the reported schemas. Use the actual project migration workflow (Supabase CLI migration list / dashboard SQL migration history / source-controlled migration ledger) and reconcile it with the files in `supabase/migrations`. Do not create a fake `supabase_migrations` table to make the query pass.
