# Harvest City Church Management System (HCCMS)

HCCMS is a multi-module church administration platform built with Next.js App Router, React, TypeScript, Tailwind CSS and Supabase/PostgreSQL. The current source includes member administration, attendance, departments, ministry workers, pastoral care, events, communications, finance/accounting, church intelligence, member portal, organisation/branch context switching and a controlled read-only AI assistant foundation.

## Technology
- Next.js 15 / React 19 / TypeScript
- Tailwind CSS 4 and Lucide icons
- Supabase Auth, PostgreSQL, Row Level Security and Storage
- Vercel deployment target
- Ghana cedi (GHS), Africa/Accra timezone

## Getting started
1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Run `npm ci`.
4. Run `npm run dev` and open the local development URL.
5. For a production build, run `npm run typecheck` and `npm run build`.

## Multi-organisation context
The dashboard resolves active organisation membership server-side and uses `hccms_set_tenant_context` to switch organisation/branch context. Database RLS remains the security boundary. The selected context must never be treated as permission by itself. See `architecture/FINAL_TENANCY_MODEL.md`, `nextjs/IMPLEMENTATION_GUIDE.md` and `docs/IMPLEMENTATION_HANDOFF_2026-12-06.md`.

## AI assistant
The AI endpoint is read-only and uses a fixed allowlist of aggregate operational queries. It does not have a service-role client or write tools. Apply `supabase/migrations/202612060001_controlled_ai_permission_gate.sql`, deliberately assign `ai.assistant.use` to an approved role, and configure `OPENAI_API_KEY` server-side before enabling access. No role receives AI permission automatically.

## Deployment caution
The uploaded source and live Supabase database may have different migration histories. Never rerun the original foundation migrations against an existing live project. Review the handoff and release gates before deployment. A successful Next.js build does not certify RLS, cross-organisation isolation, finance correctness or AI privacy.
