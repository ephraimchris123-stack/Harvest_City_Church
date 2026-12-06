# Implementation Backlog — Multi-Organisation + Controlled AI

| ID | Priority | Work | Acceptance evidence |
|---|---|---|---|
| TEN-001 | P0 | Complete live schema and migration audit | Saved catalog, helper, RLS and migration reports |
| TEN-002 | P0 | Map all tenant-owned and branch-scoped tables | Ownership matrix with no unclassified operational table |
| TEN-003 | P0 | Review `hccms_current_org_id()` and `hccms_has_permission()` | Function definitions, grants, callers and behaviour documented |
| TEN-004 | P0 | Design organisation membership migration | Existing users backfilled without losing default organisation |
| TEN-005 | P0 | Add scoped role assignment and branch grant constraints | Organisation/branch consistency enforced |
| TEN-006 | P0 | Implement membership-aware active organisation context | Only verified active memberships can be selected |
| TEN-007 | P0 | Update RLS policies and RPCs | Every tenant-owned table uses verified organisation/branch checks |
| TEN-008 | P0 | Update Next.js server context and actions | No privileged action trusts client-supplied tenant IDs |
| TEN-009 | P0 | Build organisation and branch switcher | Switch is membership-validated and server-authoritative |
| TEN-010 | P0 | Add tenant isolation test fixtures and tests | Cross-tenant and cross-branch negative tests pass |
| AI-001 | P1 | Define AI permission codes and policy | `ai.query` and module permissions explicitly documented |
| AI-002 | P1 | Implement server-only AI gateway | No provider credentials in client bundle |
| AI-003 | P1 | Implement permission-filtered retrieval | Data access is checked before model invocation |
| AI-004 | P1 | Add read-only assistant and drafting | No record mutation or external sending tools available |
| AI-005 | P1 | Add AI audit metadata and usage controls | Requests are traceable without excessive sensitive logging |
| AI-006 | P1 | Run AI security tests | Prompt injection, tenant leakage and permission tests pass |

## Dependency order
TEN-001 → TEN-002 → TEN-003 → TEN-004/005 → TEN-006/007 → TEN-008/009 → TEN-010 → AI-001 through AI-006.
