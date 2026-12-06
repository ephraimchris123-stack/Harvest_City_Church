# HCCMS Enterprise Bulk Upgrade — Finance 7.3 to Church Portal 12.0

## Package contents
- `supabase/migrations/0010_enterprise_bulk_upgrade_7_3_to_12_0.sql`
- `src/app/(dashboard)/finance/actions.ts` (adds controlled auto-journal, reversal and account-mapping actions)
- `src/app/(dashboard)/portal/page.tsx` and `actions.ts`
- `src/app/(dashboard)/church-intelligence/page.tsx`
- `src/components/sidebar.tsx` (adds portal and intelligence navigation)

This is an additive upgrade against the uploaded HCCMS source. It does not replace existing Finance 7.2 migration 0009.

## Prerequisites
1. Finance migrations 0001–0009 are installed, including `0009_finance_7_2_controls.sql`.
2. The live database has the authorization helper functions already used by HCCMS:
   - `hccms_current_org_id()`
   - `hccms_has_branch_access(uuid)`
   - `hccms_is_org_admin(uuid)`
   - `hccms_has_permission(text, uuid)`
3. Test on a Supabase staging project and take a database backup before production.

## Installation
1. Stop the Next.js development server.
2. Extract the package into the project root `C:\hccms\hccms`, preserving the folder paths. Allow the included files to merge/replace.
3. In Supabase SQL Editor, execute `supabase/migrations/0010_enterprise_bulk_upgrade_7_3_to_12_0.sql` once.
4. Run:
   ```powershell
   cd C:\hccms\hccms
   npm.cmd run build
   ```
5. Resolve any reported build or SQL errors before deployment.

## Finance 7.3 usage and account setup
The migration creates `hccms_finance_account_mappings` and the RPC `hccms_generate_journal_for_transaction`.
For each branch, configure:
- a cash/bank account of type `asset`
- an income account of type `income`
- an expense account of type `expense`

The server action `saveFinanceAccountMapping` saves a branch mapping. The action `generateJournalForTransaction` generates and posts a balanced journal for an already-posted income or expense transaction. It is idempotent for the same source transaction under a transaction lock. It requires `finance.transaction.create` and `finance.transaction.post` permissions. It does not silently choose accounts.

`hccms_reverse_journal_entry` creates and posts a separate reversing journal. The original posted journal remains immutable; the reversal is linked through `source_id` and audit metadata.

**Important:** Existing historical transactions are not bulk-converted automatically. Run journal generation deliberately after validating account mappings. Transfers and adjustments are not covered by the automatic journal RPC.

## Modules delivered
- 8.0: facilities, facility bookings, asset register, maintenance requests and event registrations.
- 9.0: restricted pastoral care records, pastoral visits, prayer requests and discipleship enrolments.
- 10.0: ministry workers, volunteer assignments and ministry programmes.
- 11.0: branch-level descriptive church intelligence view and page.
- 12.0: member portal identity link, secure read RPC, notifications and portal page.

The existing `/workers`, `/pastoral-care`, `/children`, and `/events` workspaces use the newly supplied compatible tables. The new facilities, asset, maintenance, volunteer and programme tables are database foundations; dedicated create/edit screens and workflows remain a subsequent UI integration task.

## Portal onboarding
An organization administrator links a member's existing Supabase Auth user to the member record by calling:
```sql
select public.hccms_link_member_portal_user('MEMBER_UUID', 'AUTH_USER_UUID');
```
Only an organization administrator can perform this operation. A member cannot view portal data until linked. The portal RPC returns only that linked member's own profile, branch events and notifications.

## Finance reporting notes
The migration adds:
- `hccms_cash_flow_statement` (based on configured branch cash/bank account mappings)
- `hccms_fund_activity`
- `hccms_budget_vs_actual`
- `hccms_church_intelligence`

These views are descriptive reporting sources. The cash-flow view only includes configured cash/bank accounts. Budget actuals depend on posted journals, so source transactions must be journalised first. The church intelligence view is descriptive, not predictive.

## Security and operational cautions
- Pastoral care records and pastoral visits are limited to organization administrators and pastor/senior pastor roles with branch access.
- Prayer requests are limited to pastoral/admin and prayer-team role codes. If the church uses a different role code, update the policy deliberately.
- Other operational records are protected by organization and branch access.
- The package assumes the live `hccms_has_permission` helper is already present. The uploaded source's migration history references it but does not define it. Do not replace your live authorization helper with a permissive fallback.
- The migration does not create external SMS, WhatsApp, payment gateway, or native Android integrations. Those require provider configuration and separate testing.
- A successful TypeScript build does not prove database RLS, financial posting or role assignments are correct. Test with administrator, accountant, pastor, branch administrator and ordinary member accounts.

## Rollback
This migration is additive and contains no destructive `DROP TABLE` statements. Do not manually drop objects in production as a rollback. Restore the pre-upgrade backup or prepare a reviewed reverse migration if rollback is required.
