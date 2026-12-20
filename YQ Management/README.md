# Qmova — Visit Operations OS

Multi-tenant SaaS platform that unifies online bookings, walk-in queues, multi-stage customer journeys, staff workspaces (**Service Desk** & **Station**), WhatsApp AI assistance, lobby TV displays, and payments — without proprietary kiosk hardware.

## Core Surfaces

- **Public & Marketing Site** (`/` · `/for/*` · `/pricing` · `/docs` · `/blog` · `/about` · `/contact` · `/book-demo` · `/support` · `/changelog`) — Night/moon/marigold design system (`Instrument Serif` + `Plus Jakarta Sans`), regional PPP pricing (`ZAR` / `INR` / `USD` / `EUR`), and 7 vertical landing pages.
- **Auth & 5-Step Light-Mode Onboarding** (`/login` · `/register` · `/join` · `/onboarding`) — Business → First Branch → First Service → Plan Fit → Invite Team & Launch (QR poster, email/link invites, optional AI visit-stage drafter).
- **Merchant Dashboard** (`/dashboard`) — Service Desk (front-desk orchestration), **Station** (`/dashboard/station`, specialist workspace with clinical/service records, attachments & availability), single full-height Settings suite, Analytics, Billing, Team & Copilot.
- **Customer Portal** (`<subdomain>.qmova.yqbuddy.com` or verified custom domains) — Custom-branded booking, live QR ticket tracking, intake forms, self check-in, and pay-at-counter or online checkout.
- **Lobby Displays & Kiosks** (`/tv/[tenantId]`, `/kiosk`) — Privacy-safe ticket-only TV boards with neural voice announcements and browser-based self check-in kiosks.

## Architecture & Workspaces

Monorepo (npm workspaces) located under `YQ Management/`:

| Workspace | Stack | Purpose |
| --- | --- | --- |
| `frontend/` | Next.js 16 (Pages Router), React, Tailwind, TanStack Query | Marketing, Auth, Onboarding, Dashboard, Station, Customer Portal, TV/Kiosk |
| `backend/` | NestJS, Prisma, PostgreSQL 16 (RLS backstop), Redis / BullMQ, Socket.IO | Multi-tenant API, queues, journeys, AI copilot, WhatsApp (Meta + Evolution), SES/Brevo email, Stripe/Paystack/Razorpay/Ozow |
| `shared/` | `@yq/shared` (CommonJS TS package) | Shared types, regional pricing helpers, and plan definitions |

**Database:** 67 Prisma migrations (`backend/prisma/migrations/`), **86 tables**, **14 seeded industry blueprints** (`backend/src/service-flow/seed-blueprints.ts`).

## Local Development

```bash
./start-local.sh
```

Starts Postgres (`:5455`), Redis (`:6380`), and Evolution API (`:8080`), compiles `@yq/shared`, runs `prisma migrate deploy` + `generate`, and starts:
- Backend API: `http://localhost:3000` (`/health/ready`)
- Frontend App: `http://localhost:3001`

### Verification Commands

```bash
# Backend
cd backend && npm run typecheck && npm test

# Frontend
cd frontend && npm run lint && npx tsc --noEmit && npm run test:unit && npm run build
```

## Production Deployment

Hosted on Ubuntu VPS with Docker Compose (`docker-compose.production.yml`) + Caddy automatic TLS (`api.qmova.yqbuddy.com`, `qmova.yqbuddy.com`, wildcard `*.qmova.yqbuddy.com`).

`scripts/deploy.sh` runs on the server:
1. Syncs `/var/www/yq` to `origin/main` while preserving `.env`.
2. Copies `shared/` into `frontend/` and `backend/` and builds Docker images.
3. Takes a pre-deploy Postgres backup, applies `prisma migrate deploy`, and seeds industry blueprints.
4. Recreates containers cleanly via `docker compose up -d --remove-orphans --wait`.

> **Schema Rule:** Never run `prisma db push`. Always edit `backend/prisma/schema.prisma`, generate a migration with `npx prisma migrate dev --name <name>`, and commit the SQL file.

## Key Documentation

- [Pitch & Product Blueprint](docs/QMOVA_PITCH_AND_PRODUCT_BLUEPRINT.md)
- [VC Pitch Package](docs/pitch/QMOVA_VC_PITCH_PACKAGE.md)
- [Public Pages Theme Audit & Plan](docs/PUBLIC_PAGES_THEME_AUDIT_AND_PLAN.md)
- [Onboarding Audit & 10/10 Upgrade Plan](docs/ONBOARDING_AUDIT_AND_PLAN.md)
- [Production Operations](docs/production.md)

