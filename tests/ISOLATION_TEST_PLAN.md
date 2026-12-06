# HCCMS Cross-Organisation and Branch Isolation Test Plan

## Test fixtures
Create two organisations (Org A, Org B), at least two branches per organisation, and users:
- User A1: Org A organisation administrator.
- User A2: Org A Branch A1 accountant only.
- User B1: Org B branch administrator.
- User AB: active member of Org A and Org B, with different roles in each.
- User Suspended: membership suspended in Org A.
- Anonymous: no authenticated identity.

Use synthetic test records only. Do not use real member or pastoral data.

## Required cases

### Membership and context
1. A1 can list Org A membership and cannot list Org B membership.
2. AB can switch between Org A and Org B only after each membership is independently verified.
3. A tampered organisation cookie does not grant access.
4. A suspended/revoked membership blocks access without requiring deletion of the Auth account.
5. An organisation membership alone does not grant all branch access unless the role's scope explicitly allows it.

### Branch access
6. A2 can read records in Branch A1.
7. A2 cannot read Branch A2 unless separately granted.
8. A2 cannot read Branch B1.
9. A2 cannot insert a row whose branch belongs to another organisation.
10. A2 cannot update an existing row to move it to another branch or organisation.

### Role and permission scope
11. Branch accountant can use finance read permissions only in assigned branch.
12. Branch accountant cannot assign roles or grant branch access unless explicitly permitted.
13. Organisation admin can manage roles only within their own organisation.
14. Role assignment with a branch from another organisation is rejected by constraint and RLS.
15. Revoked membership invalidates existing role assignments for access decisions.

### Storage
16. Org A user cannot list, download, overwrite or delete Org B object paths.
17. User without Branch A2 access cannot access Branch A2 member photos.
18. Malformed paths and unknown buckets are denied.
19. Signed URL issuance requires server-side authorisation; do not rely on obscurity of path.

### Views and RPCs
20. `hccms_church_intelligence` returns only permitted branches/organisations.
21. Finance views obey caller RLS (`security_invoker`) or are exposed only through a permission-checked server endpoint.
22. RPCs cannot accept a foreign organisation/branch ID to bypass checks.
23. SECURITY DEFINER functions deny anonymous access and use a fixed safe search path.

### AI
24. Org A AI request cannot retrieve Org B context even if prompt asks for it.
25. Branch A1 AI request cannot retrieve Branch A2 records without permission.
26. AI read-only endpoint has no write-capable tools or service-role data access path.
27. AI prompt injection in uploaded/retrieved content cannot change tenant scope or permission checks.
28. AI output includes no records beyond the server-authorised retrieval set.
29. AI request, actor, organisation, branch scope and outcome are audited without retaining unnecessary sensitive prompt text.

## Release gate
All tests 1–29 must pass in an isolated development test environment before multi-organisation functionality or AI is enabled for real users. A Next.js build passing is necessary but not sufficient.
