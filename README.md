# Harvest City Church Management System (HCCMS)

Phase 1 foundation: Next.js App Router + TypeScript + Tailwind CSS + Supabase PostgreSQL/Auth. This is a development foundation, not a production-certified complete church system.

## Requirements
- Node.js 20.9+ (Node 22 LTS recommended)
- npm
- A Supabase project (PostgreSQL + Auth)

## Local setup (Windows PowerShell)
```powershell
npm install
Copy-Item .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```
Open http://localhost:3000.

## Database setup
1. Open Supabase Dashboard → SQL Editor.
2. Run `supabase/migrations/0001_core_foundation.sql`.
3. Create the first user in Supabase Authentication → Users.
4. Add the matching `public.user_profiles` row and assign `super_admin` in `public.user_role_assignments` (see migration comments).
5. Sign in at `/login`.

Do not use the service-role key in the browser. Never expose it with a `NEXT_PUBLIC_` prefix. Do not add real pastoral, child, or financial data until the authorization policies have been independently tested.

## Important security note
The initial migration establishes organization, branch, role, member, service, attendance, event, and audit foundations with RLS. Specialized pastoral-care and children's-ministry tables will be added in their own migrations with narrower permissions. Financial accounting will be implemented as a posted journal/ledger with approvals and reversals, not editable balance fields.

## Current scope
Implemented in this first foundation:
- Responsive sign-in screen and session-aware routing.
- Authenticated dashboard shell and navigation.
- Live database queries for active members, branches, attendance check-ins and upcoming events.
- Initial normalized PostgreSQL schema and branch-scoped RLS policies.

Not yet implemented: member/branch CRUD screens, complete role administration UI, accounting workflows, SMS integration, report exports, pastoral-care and children's workflows, backups, and deployment. Do not treat these as complete until their phases are built and tested.

### Bootstrap the first organization administrator
After applying the migration and creating the first Auth user, replace the organization name, slug, branch details and email below, then run this once in the Supabase SQL Editor:

```sql
with org as (
  insert into public.organizations (name, slug)
  values ('Harvest City Church', 'harvest-city-church')
  returning id
), branch as (
  insert into public.branches (organization_id, name, branch_code, is_headquarters)
  select id, 'Headquarters', 'HCC-HQ', true from org
  returning id
), profile as (
  insert into public.user_profiles (id, organization_id, full_name)
  select u.id, org.id, 'System Administrator'
  from auth.users u cross join org
  where lower(u.email) = lower('ADMIN_EMAIL_HERE')
  returning id
)
insert into public.user_role_assignments (user_id, role_id, branch_id)
select profile.id, roles.id, null
from profile cross join public.roles
where roles.code = 'super_admin';
```

If this returns zero inserted rows, the email does not match an existing Supabase Auth user. Do not manually invent a UUID; create the Auth user first and use its actual email.
