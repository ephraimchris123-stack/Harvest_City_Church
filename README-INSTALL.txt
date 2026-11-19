HCCMS FINANCE UPGRADE

Files:
- supabase/migrations/202611170001_finance_reporting_and_reconciliation_review.sql
- src/app/(dashboard)/finance/actions.ts
- src/app/(dashboard)/finance/finance-tools.tsx
- src/app/(dashboard)/finance/page.tsx

INSTALL:
1. Run the SQL migration in Supabase SQL Editor.
2. Replace src/app/(dashboard)/finance/actions.ts.
3. Add src/app/(dashboard)/finance/finance-tools.tsx.
4. Replace src/app/(dashboard)/finance/page.tsx.
5. Keep your existing service-collections.tsx unchanged.
6. Run npm run build.

IMPORTANT:
- This migration assumes the prior finance_payment_reconciliations table and hccms_create_payment_reconciliation RPC exist.
- Report RPC requires finance.reports.
- Reconciliation creation is permission-checked by the existing RPC.
- Audit log visibility remains controlled by existing audit_logs RLS. Do not make audit logs public to populate this screen.
- book_balance in the existing reconciliation schema represents posted ledger movement during the chosen period, not an opening-adjusted closing balance. Compare it with actual movement for the same period.
- Reconciliation history is displayed for the selected date range. Collection history is posted service-linked income only.
- Dashboard snapshot cards are clearly labelled as latest 100 transactions; use the filtered report for period totals.
- Run migration only after confirming the existing helper functions and reconciliation table match the project schema.
