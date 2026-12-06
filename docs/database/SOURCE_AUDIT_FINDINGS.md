# Source Audit Findings (Uploaded HCCMS ZIP)

Inspection basis: `/mnt/data/hccms.zip` and the supplied `HCCMS_Enterprise_Bulk_Upgrade_7_3_to_12_0.zip`. This is not a live Supabase inspection.

## Confirmed in supplied source
- `0001_core_foundation.sql` creates `organizations` and `branches`.
- `user_profiles.organization_id` is `NOT NULL` and references one organisation.
- `user_role_assignments` contains `user_id`, `role_id`, nullable `branch_id`, `assigned_by`, `created_at`; the supplied core migration does not give it an organisation column.
- `branch_user_access` contains `user_id` and `branch_id`; the supplied core migration does not give it an organisation column.
- The core helper `hccms_current_org_id()` selects `organization_id` from the single user profile.
- The core helper `hccms_is_org_admin(target_org)` checks the profile's single organisation.
- The core helper `hccms_has_branch_access(target_branch)` joins branches through the profile's single organisation.
- Core RLS policies use `hccms_current_org_id()` and `hccms_has_branch_access()` for tenant/branch filtering.
- Application server actions read `user_profiles.organization_id` and use it to populate organisation ownership fields.
- The enterprise migration and finance migrations call `hccms_has_permission(text, uuid)`.

## Critical source-package gap
The supplied migrations do not define `hccms_has_permission(text, uuid)`, even though application code and SQL migrations call it. The enterprise upgrade README states that the live helper is assumed to exist and must not be replaced with a permissive fallback. The actual live definition must be obtained from the development database before changing the permission engine.

## Migration-history caution
The uploaded current source ZIP contains migrations `0001`, `0002`, `0004`–`0009` and a timestamped finance review migration. It does not contain `0003`. The enterprise upgrade ZIP contains `0010_enterprise_bulk_upgrade_7_3_to_12_0.sql`. The user has previously reported applying the 0010 upgrade, but the actual installed migration history must be checked in Supabase before selecting the next migration number or applying changes.

## Application compatibility concern
The supplied Next.js server actions and pages make direct use of `user_profiles.organization_id`. A database-only membership change will not create a working multi-organisation experience. Application context resolution, organisation switching, user administration, all write actions and all relevant RPCs must be updated together.

## Conclusion
The source supports a multi-branch single-organisation-per-user baseline. It does not, by itself, prove complete multi-organisation membership or context switching. The next safe action is to run the read-only audit scripts against the development Supabase project and return the outputs. Only then should an additive migration be authored.
