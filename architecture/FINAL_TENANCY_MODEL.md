# Final HCCMS Organisation Membership and Branch Model

## 1. Tenancy principles

1. One HCCMS deployment serves multiple independent church organisations.
2. Each organisation owns its branches and operational data.
3. A person has one Supabase Auth identity and may be a member of multiple organisations.
4. A person's role is scoped to an organisation and, optionally, a branch.
5. Branch access is explicit. Organisation membership does not automatically grant every branch unless an organisation-wide role explicitly grants that scope.
6. Tenant and branch isolation is enforced in PostgreSQL RLS and server-side services, not merely in navigation or client-side filters.
7. The active organisation/branch selector is a convenience and query context, never a security boundary.

## 2. Logical entities

### organizations
Existing tenant root. Retain its UUID primary key, unique slug, status/configuration and existing constraints. Add only fields confirmed missing after audit (recommended: `status`, `created_at`, `updated_at`, `default_timezone`, `currency_code`). Do not change the current Ghana currency rule without a separate product decision.

### branches
Existing child of organisation. Keep `(id, organization_id)` unique and enforce composite ownership relationships for branch-owned records. A branch must never be attached to a different organisation by changing only its `organization_id`.

### user_profiles
One profile per `auth.users.id`. Profile data is global identity/profile data, not the membership authority. The existing `organization_id NOT NULL` is a legacy compatibility field in the supplied source. Do not drop it in the first migration. After membership data is backfilled and all code has moved to memberships, it can be deprecated in a later migration.

### organization_memberships (new logical table)
Recommended columns:
- `id uuid primary key`
- `organization_id uuid not null references organizations(id)`
- `user_id uuid not null references user_profiles(id)`
- `membership_status text not null` constrained to `invited | active | suspended | revoked`
- `is_default boolean not null default false`
- `joined_at timestamptz`, `created_at timestamptz`, `updated_at timestamptz`
- `invited_by uuid null references user_profiles(id)`
- unique `(organization_id, user_id)`
- partial unique index `(user_id) where is_default and membership_status='active'`
- index `(user_id, membership_status)` and `(organization_id, membership_status)`

Membership is the authoritative proof that a user belongs to an organisation. Invitation acceptance and suspension/revocation must be audited.

### branch_user_access (existing table)
Keep the current relationship but ensure branch access can only be granted when the user has an active membership in the branch's organisation. If the current table has no organisation column, derive organisation through `branches`; do not duplicate it unless required for a composite FK and consistency.

### roles / permission_catalogue / role_permissions (existing)
Keep global role/permission definitions initially. Do not allow ordinary tenant administrators to mutate system role definitions or permission codes. Tenant-custom roles can be introduced later with explicit organisation ownership and role uniqueness scoped by organisation.

### user_role_assignments (existing table; extend logical scope)
A role assignment must identify:
- `user_id`
- `role_id`
- `organization_id` (explicit tenant scope)
- optional `branch_id` (null means organisation scope, not global platform scope)
- `assigned_by`, `created_at`, optional `expires_at`, `is_active`

The assignment's organisation must match the organisation of its branch when branch_id is not null. The user must have an active organization_membership. An organisation-scoped role must not silently grant platform-wide access.

The current unique index `(user_id, role_id, branch_id)` is insufficient for a user who has assignments in several organisations if branch_id is NULL. Replace only after checking current data; target uniqueness is `(user_id, role_id, organization_id, coalesce(branch_id, zero_uuid))` or separate partial unique indexes for organisation-level and branch-level assignments. Prefer partial indexes over a sentinel UUID if clean SQL is possible.

## 3. Role scope

- Platform operator: platform-level, separate from church organisation roles; no implicit access to church content.
- Organisation owner / organisation admin / senior pastor: organisation scope. Access to branches only according to explicit role policy.
- Branch administrator / pastor / accountant / ministry leader: branch scope.
- General staff / member: minimum required branch and module permissions.

Do not use the label `super_admin` ambiguously. Decide whether it means HCCMS platform operator or organisation-level super administrator. These must be distinct roles and permission namespaces.

## 4. Active context

The web application stores a selected organisation and branch for navigation and filtering. On every request, the server verifies that the authenticated user has active membership in that organisation and branch access (or an organisation-level role that permits branch-wide access). A tampered cookie, query parameter or request body must never grant access.

Preferred initial behaviour: use a server-validated active-context cookie or server-side session value for UI selection, but have RLS policies validate membership against each row's `organization_id` and branch. Do not make a client-editable `organization_id` claim authoritative. If a JWT claim is later used for query optimisation, issue it only through a trusted Auth hook and still validate membership in database policies.

## 5. Data ownership categories

- Global platform data: permission codes, immutable system role catalogue, platform configuration.
- Organisation-owned: organisation profile, memberships, tenant settings, finance chart of accounts, organisation-level roles, audit events.
- Branch-owned: members, attendance, services, departments, events, branch finance activity, ministry operations.
- Restricted: pastoral case records/notes, safeguarding data, child records, financial approvals. These require additional permission checks beyond tenant membership.

## 6. Invariants

- Every branch belongs to exactly one organisation.
- Every active user role assignment belongs to exactly one organisation.
- A branch-scoped assignment's branch belongs to the same organisation as the assignment.
- A user cannot receive a role in an organisation without an active membership there.
- A user cannot be granted branch access outside an active organisation membership.
- Tenant-owned child records cannot reference a parent from another tenant.
- Revoking membership immediately blocks data access, even if the user retains a valid Auth session.
