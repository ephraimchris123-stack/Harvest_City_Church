# Next.js Organisation and Branch Switching

## Current source observations
The inspected source uses Next.js App Router, `@supabase/ssr`, server-side `createClient()`, a middleware session refresh, and a dashboard layout that currently renders `Sidebar` with only the signed-in email. The sidebar has no organisation or branch context selector. The middleware matcher currently includes `/dashboard/:path*` and `/login`; verify actual route groups and deployed route paths before changing it.

## Target UX
1. On login, load the user's active organisation memberships from a server-side query.
2. If exactly one active organisation exists, select it by default.
3. If multiple exist, show an organisation chooser; do not silently select an arbitrary tenant.
4. Load branches the user is allowed to access in the selected organisation.
5. Show a branch selector with an “All authorised branches” option only for users with an organisation-wide scope.
6. Switching context submits to a server action. The action authenticates with `supabase.auth.getUser()`, verifies membership and branch access from the database, then stores the selected context in a secure, HTTP-only, same-site cookie or server session.
7. Every page/API data query still relies on RLS. The cookie only selects UI context and must never itself confer database access.
8. If membership is suspended/revoked, every subsequent request fails closed and redirects to an access-denied or organisation-selection page.

## Recommended components
- `OrganizationSwitcher`: lists verified active memberships.
- `BranchSwitcher`: lists authorised branches for active organisation.
- `ActiveChurchContext`: server-resolved context object passed into layout/page components.
- `requireChurchContext()`: server-only helper that authenticates and validates selected context.
- `setActiveChurchContext()`: server action that validates requested IDs before updating cookie.

## Query rules
- Never trust `organization_id` or `branch_id` from query parameters/body as authorization.
- Include organisation/branch filters in queries for performance and UX, but treat RLS as the final authority.
- Never use service-role Supabase client in normal page rendering to bypass RLS.
- If a service-role client is required for a privileged admin workflow, check the user's permission first with the authenticated client and audit the operation.
- Use the existing `createClient()` server helper. Do not expose service role credentials in `NEXT_PUBLIC_*` variables.

## Integration steps
1. Add server-side query functions for active memberships and permitted branches after the database migration is verified.
2. Add secure context cookie utilities.
3. Add `requireChurchContext()` and apply it to the dashboard layout and all server actions/API routes.
4. Add organisation/branch switchers to the sidebar header.
5. Update data access functions to accept a typed context and filter by its organisation/branch.
6. Test stale cookie, tampered cookie, removed membership, inactive branch and cross-tenant IDs.
7. Only then add controlled AI route under `/api/ai/ask`.

See `active-context-reference.tsx` for an illustrative pattern. It deliberately uses placeholder query names because the final membership schema is not yet live.
