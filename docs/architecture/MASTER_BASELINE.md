# HCCMS Multi-Organisation, Multi-Branch and Controlled AI Baseline

## Approved scope
One governed HCCMS platform serves multiple independent church organisations. Each organisation can operate multiple branches. Users may be members of one or more organisations and may have different roles and branch access in each. Controlled AI is included as a permission-aware, initially read-only assistant.

Out of scope for this milestone: Expo mobile implementation, media platform, LMS, facilities expansion, subscriptions and broad digital-church features.

## Architecture
- Web/API: existing Next.js modular monolith.
- Data: existing Supabase PostgreSQL.
- Identity: Supabase Auth.
- Authorisation: database-enforced RLS plus server-side permission checks.
- Files: private Supabase Storage with tenant-aware object paths and policies.
- AI: server-side orchestration only; no provider key in browser/mobile code.
- Background work: Supabase Edge Functions or durable database-backed jobs where needed.

## Tenancy model
- `organizations`: tenant root.
- `branches`: child of exactly one organization.
- `user_profiles`: global authenticated-user profile; retain current `organization_id` temporarily as a legacy/default-organization field until all application references are migrated.
- `organization_memberships`: user-to-organization membership, status, default organisation and membership metadata.
- `branch_user_access`: explicit branch grants within an organisation.
- `roles`, `permissions`, `role_permissions`: role catalogue and permission catalogue.
- `user_role_assignments`: role assignment scoped to an organisation and optionally a branch.

A user is not authorised merely because they know an organisation or branch UUID. Membership, active status, role scope and branch grant must all be checked.

## Active organisation context
The active organisation must be resolved from a verified membership. It must not be trusted solely from a user-editable request field or local storage. A server action that switches organisation must validate membership and persist a server-verified context. Every data operation must still check tenant ownership through RLS; active context is a selector, not the security boundary.

## Branch scope
An organisation-wide role may access all branches in its organisation only when the role's permissions explicitly grant that scope. Branch-level roles require an explicit branch assignment or branch grant. A branch ID must always be validated as belonging to the active organisation.

## Compatibility strategy
The uploaded source uses `user_profiles.organization_id` in server actions and uses `hccms_current_org_id()` in RLS and finance functions. Do not remove or make the legacy column nullable until all call sites and all database functions have been migrated and tested. Introduce membership relationships additively, backfill the existing profile organisation into memberships, then migrate application reads/writes, then deprecate the legacy assumption in a later migration.

## Non-negotiable invariants
1. Every tenant-owned row belongs to exactly one organisation.
2. Every branch-scoped row references a branch in the same organisation.
3. A user cannot read or mutate another organisation's rows.
4. A branch user cannot access an unassigned branch.
5. Cross-organisation relationships are rejected by composite foreign keys or equivalent validated constraints.
6. Privileged operations are checked in server code and in the database.
7. AI receives only data already authorised for the requesting user.
8. AI-generated tool calls never constitute authorisation.

## Application structure direction
Keep the existing repository structure during the first implementation. Add domain-oriented modules without an immediate monorepo rewrite. Candidate boundaries: `tenancy`, `identity`, `authorization`, `audit`, `ai`.
