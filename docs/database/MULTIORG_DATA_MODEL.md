# Multi-Organisation Data Model

## Proposed additions / changes (subject to live audit)

### `organization_memberships`
- `id uuid primary key`
- `organization_id uuid not null references organizations(id)`
- `user_id uuid not null references user_profiles(id)`
- `membership_status text not null` — invited, active, suspended, revoked
- `is_default boolean not null default false`
- `joined_at`, `created_at`, `updated_at`
- unique `(organization_id, user_id)`
- partial unique index: one default active organisation per user

### `user_role_assignments`
Add `organization_id` if absent, backfill from verified branch or legacy profile ownership, and enforce a composite relationship to the organisation and branch. Organisation-wide assignment has `branch_id IS NULL`; branch-specific assignment has a branch belonging to the same organisation.

### `branch_user_access`
Add `organization_id` if absent and enforce that branch and organisation match. Access must be revocable and auditable.

### `permissions` and `role_permissions`
Audit whether equivalent tables already exist before creating them. Permission codes should be stable strings (for example `members.view`, `members.create`, `attendance.record`, `finance.view`, `finance.transaction.post`, `pastoral.case.view`, `ai.query`). Assignments should support organisation and optional branch scope.

## Existing-source compatibility observations
The supplied `0001_core_foundation.sql` defines `user_profiles.organization_id NOT NULL`; `user_role_assignments` has `user_id`, `role_id`, `branch_id` but no `organization_id`; `branch_user_access` has only `user_id` and `branch_id`. The profile organisation is used by application server actions. These are source observations, not proof of live database state.

## Required audit before migration
- Confirm live definitions and constraints for all listed tables.
- Find every table with `organization_id`, `org_id`, or `branch_id`.
- Find every foreign key involving branches or organisations.
- Inspect all views, functions and triggers that derive organisation context.
- Inspect all policies and storage policies.
- Confirm `hccms_current_org_id()` and `hccms_has_permission(text, uuid)` definitions.
- Confirm installed migration history, including any 0010 enterprise upgrade.

## Migration sequencing
1. Snapshot and inventory.
2. Create membership table and indexes.
3. Backfill one active membership per existing profile from the existing `organization_id`.
4. Add organisation scope to role and branch grants, with safe backfill.
5. Add composite tenant-consistency constraints after checking for invalid legacy rows.
6. Replace context helpers with membership-aware helpers while preserving compatibility signatures where required.
7. Update RLS policies and storage policies.
8. Update application context resolution and user administration.
9. Add cross-tenant and cross-branch tests.
10. Only then deprecate single-organisation assumptions.

Never run this sequence as a single unreviewed production SQL paste. Each stage requires validation and a recovery plan.
