# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Qmova (YQ Management): a multi-tenant SaaS for queue management, appointments, visits/customer journeys, messaging (WhatsApp/email/SMS) and payments. The git root is the parent directory (`../`); this folder holds the app. npm workspaces: `frontend` (Next.js), `backend` (NestJS + Prisma), `shared` (`@yq/shared`: types, plan definitions, experience config used by both).

## Commands

Local stack: `./start-local.sh` brings up Postgres (host port 5455), Redis (6380) and Evolution API (WhatsApp, 8080) via `docker compose`, builds `shared`, runs `prisma migrate deploy` + `generate`, then starts the backend on :3000 (`/health`) and the frontend on :3001. Logs go to `logs/log.txt`.

Backend (`cd backend`):
- `npm run start:dev`: watch mode. `prestart*`/`prebuild` compile `shared` first; if `@yq/shared` fails to resolve, run `npx tsc -p ../shared/tsconfig.json`.
- `npm run build`, `npm run typecheck`, `npm run lint` (eslint `--fix`).
- `npm test`: Jest unit tests, `src/**/*.spec.ts` (rootDir `src`). Single file: `npx jest src/tts/tts.service.spec.ts`; by name: `npx jest -t "name"`.
- `npm run test:e2e`: `test/*.e2e-spec.ts`, needs a live DB/Redis.
- `npm run seed:all`: seed data + service-flow blueprints.

Frontend (`cd frontend`):
- `npm run dev` (port 3001, `--webpack`), `npm run build`, `npm run lint`.
- `npm run test:unit`: Playwright runner, `tests/unit/*.spec.ts` (pure functions, no browser). `tests/unit/*.test.ts` files belong to the `node:test` suite instead.
- `npm run test:e2e`: Playwright against `localhost:3001`. Single test: `npx playwright test tests/e2e/auth.spec.ts`.

Husky + lint-staged run each package's lint on commit.

## Rules

- **Never use `prisma db push`.** Change `backend/prisma/schema.prisma`, then `npx prisma migrate dev --name <name>` and commit the generated SQL migration. Production runs `prisma migrate deploy`, so a schema change with no migration causes 500s in prod. (`.agents/rules/prisma-migrations.md`)
- The frontend runs Next.js 16 with the **Pages Router**. APIs differ from older versions; read `frontend/node_modules/next/dist/docs/` before using Next APIs (`frontend/AGENTS.md`).
- Project skills in `.claude/skills/`: `qmova-security-check` (any controller, payment, appointment or public-visit change), `qmova-ux-rules` (any UI change), `qmova-verify` (before calling work done).
- Don't run production deploys or touch prod infra. `scripts/deploy.sh` runs on the VPS: it resets to `origin/main`, copies `shared/` into `frontend/` and `backend/` and rewrites `@yq/shared` to `file:./shared`, then builds Docker images. Keep `shared` buildable on its own as CommonJS.

## Backend architecture (`backend/src`)

- One NestJS module per domain (`visit`, `queue`, `appointment`, `service-flow`, `payments`, `tenant-payments`, `whatsapp`, `communication`, `notifications`, `billing`, `super-admin`, …), wired in `app.module.ts`. Also: BullMQ (Redis) jobs, `@nestjs/schedule` crons, a throttler, a pino logger and Sentry.
- **Tenancy**: every query is scoped by `tenantId` taken from the JWT, never from the request body or params. `prisma/with-tenant.ts` `withTenant()` adds a Postgres RLS backstop by setting `app.tenant_id` in a transaction (use the `tx` client for every query inside it). `withRlsBypass()` marks deliberate cross-tenant work such as crons and roll-ups. Shared helpers live in `common/tenant-ownership.ts`.
- **Auth/authorization**: `JwtAuthGuard` plus an explicit check on every protected route: `@Roles` + `RolesGuard`, `@RequirePermissions`, or `@RequirePagePermission` (`auth/`, `permissions/`). Use `@BranchScoped` (`membership/`) for per-location access. Public customer endpoints identify a visit by its `accessToken`, never the raw `Visit.id`.
- **Domain events** (`events/domain-events.ts`): producers such as appointment and visit emit through EventEmitter2. Listeners (WhatsApp, notifications, calendar, booking rules, realtime) react without being imported by the producer, which is what avoids circular module dependencies. Listeners must catch their own errors. Send websocket broadcasts through `RealtimeBus` rather than injecting `QueueGateway`. Socket.io scales across processes through `redis/redis-io.adapter.ts`.
- Some sensitive columns use field-level encryption (`crypto/`). `/uploads/proofs/*` is deliberately not served statically (`main.ts`).
- Startup aborts in production on unsafe env config (`config/env.validation.ts`).

## Frontend architecture (`frontend/src`)

- **Multi-tenant routing** in `middleware.ts`: tenant subdomains and verified custom domains are rewritten to `pages/_tenant/[subdomain]/…` (the white-label customer portal). Marketing and admin routes are blocked on custom domains (`WHITE_LABEL_BLOCKED_PREFIXES`).
- Main surfaces: `pages/dashboard` (merchant admin), `pages/dashboard/station.tsx` (specialist Station workspace), `pages/onboarding` (5-step light-mode flow), `kiosk`, `tv` (queue display), `super-admin`, the customer flows (`book`, `customer`, `public`, `_tenant`), and the marketing pages.
- `lib/api.ts`: the API client. Auth is an HttpOnly cookie plus an in-memory token. Don't put tokens in localStorage; kiosk tokens are kept separate from admin JWTs. Server state uses TanStack Query, realtime uses `SocketProvider`, and auth and the current location come from `AuthContext` and `LocationContext`.
- UI is Tailwind plus shadcn-style primitives in `components/ui`.

## Reference docs

- Audit baseline (commit 9b4c2144, 2026-12-14): @docs/qmova-full-audit/audit-data.md — schema/RBAC/Journey/Settings findings. Re-verify against code before fixing; some items are already fixed (e.g. the ZAR <R8 OTP bypass).
- Customer UI scorecard + Wave 1–4 plan: @docs/CUSTOMER_UI_AUDIT_AND_UPGRADE_PLAN.md (frontend waves done; backend security recs tracked in Workstream A).
- docs/qmova-full-audit/ is untracked; the 50 MB PDF must stay out of git.

`docs/production.md` (VPS, Docker, Caddy, deploy), `docs/PRODUCT_SPEC.md`, `docs/billing-architecture.md`. The many top-level audit, report and `scratch/` files are historical notes, not sources of truth.

## Autonomy Rule
- Execute end-to-end without pausing to ask for permission or presenting A/B choices.
- When encountering minor pre-existing lint/type blockers in untouched files, fix them cleanly in a separate commit rather than bypassing git hooks with `--no-verify`.
