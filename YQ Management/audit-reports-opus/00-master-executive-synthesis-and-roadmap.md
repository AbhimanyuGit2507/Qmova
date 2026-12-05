# 00 — Master Executive Synthesis & Transformation Roadmap (Qmova)

**Persona:** Chief Technology & Product Officer, master synthesis.
**Inputs:** Reports `01`–`06` in `audit-reports-opus/`, all written from current source on disk with prior audit and plan material excluded. I also re-read the highest-severity claims in the source myself; those are marked **[CTPO-verified]**.
**Date:** 2026-12-04.

---

## 0. The decision in one paragraph

Qmova has a **genuinely differentiated engine** under an **untrustworthy surface**:

- **The engine:** walk-ins and bookings flow through one visit pipeline, with multi-stage journeys that include waiting periods and QR-verified collection, plus a cost-aware WhatsApp/Web Push waterfall that skips paid messages when the customer is watching.
- **The surface:** five layers of it are untrustworthy.
  1. **Security holes:** unauthenticated payment completion, a public tenant endpoint that leaks Meta tokens, and unauthenticated socket rooms.
  2. **Compliance copy that contradicts policy:** "escrow" and "automatic refunds", "HIPAA & POPIA compliant", and fake SMS delivery.
  3. **A domain model with no single truth** for bookings, capacity or price.
  4. **A frontend of page-sized monoliths with a design system that exists only in name.**
  5. **A go-to-market layer** with three plan sources, a hidden 5% take-rate and marketed features that have no code.

**The binding decision:**
- **Stop-ship security and compliance fixes now** (about 2 weeks).
- **Then put Business Abstraction v2 into the API contract, not yet the schema.**
- **Then do a strangler-fig frontend redesign (Option B)** inside the existing Next.js Pages Router app, customer booking first and the operator workbench second.
- **No clean-sheet rebuild.**
- **Commercial focus:** ZA automotive service centres as the 90-day beachhead, and multi-practitioner clinics as the design target, opened for sale only after a compliance gate.

---

## 1. Master 6-Dimension Executive Scorecard

| # | Dimension (report) | Score | One-line justification |
|---|---|---:|---|
| 01 | Architecture, Stack & Services | **3.5 / 10** | The right primitives exist: outbox with atomic claim, Redis socket adapter, BullMQ, fail-closed Paystack and tenant-Stripe verification. But webhooks fail open, uploads are ephemeral, there are no backups, prod env vars are missing, and 29 crons are mostly unlocked, so it **cannot run a second instance**. |
| 02 | Business Abstraction & Domain Model | **3.5 / 10** | Two booking aggregates (`Appointment` vs `Visit`). Six capacity truths, of which the slot engine honours two. Three journey mechanisms. About nine places store price. No membership model. Onboarding seeds an 8-stage hospital journey onto every clinic service. |
| 03 | Backend Implementation & Optimization | **3.5 / 10** | Business processes are implemented 2–4 times (no-show ×4, payment sweep ×3). GET paths perform writes. About 78% of request bodies bypass validation. `tsc` needs more than 2 GB of heap. About 1,100 `any`. Tests are `continue-on-error`. |
| 04 | Frontend Engineering | **3.5 / 10** | 22 files over 1,000 lines. No domain or data layer. Seven independent socket clients plus polling. Four status-pass implementations. `ignoreBuildErrors: true`. 227-chunk PWA precache on a first 3G visit. Salvageable through a strangler refactor. |
| 05 | Enterprise UI/UX & Design System | **3.6 / 10** | Tenant 4.5 · Customer 4.0 · Marketing/Onboarding 3.5 · Design System 2.5. Five shadcn primitives with near-zero adoption against 1,174 raw `<button>` elements. A broken `@theme` token block producing 9,795 manual `dark:` overrides. 1,127 micro-type usages. Four visual dialects. |
| 06 | Market & Product Fit | **5.0 / 10** | Workflow differentiation alone would score about 7. The GTM layer drags it down: a false HIPAA/POPIA claim, an unofficial WhatsApp default, fake SMS, no INR/GBP billing, a hidden take-rate, and features sold that do not exist. |

### Weighted Enterprise Readiness Score

| Dimension | Weight | Score | Contribution |
|---|---:|---:|---:|
| Business Abstraction (02) | 25% | 3.5 | 0.88 |
| Architecture (01) | 15% | 3.5 | 0.53 |
| Backend (03) | 15% | 3.5 | 0.53 |
| Frontend Engineering (04) | 15% | 3.5 | 0.53 |
| UI/UX & Design System (05) | 15% | 3.6 | 0.54 |
| Market & Fit (06) | 15% | 5.0 | 0.75 |
| **Enterprise Readiness** | 100% | | **3.7 / 10** |

The domain model gets the heaviest weight because the brief is right: a UI redesign built on today's abstraction would reproduce today's confusion in nicer typography.

**Reading the score:** 3.7 does **not** mean the product doesn't work. Single-tenant, single-instance SMB use works end to end. It means an enterprise security reviewer, a compliance officer, or a second application instance would each find a disqualifying issue within the first hour. Every persona independently converged on "structural flaws" (3.5), which is itself a strong signal.

**Achievable trajectory:**

| Milestone | Readiness score |
|---|---|
| After Phase 0 (about 2 weeks) | ~5.0 |
| After Phase 1 | ~5.8 |
| After Phases 2–3 | ~6.8 |
| After Phases 4–5 | ~7.5 |

---

## 2. Stop-Ship Findings (fix before any other work, including design)

These are not roadmap items. They are live liabilities.

| # | Finding | Evidence | Source |
|---|---|---|---|
| S1 | **Public tenant endpoint returns the full Tenant row**, including `metaCloudToken` and `aiConfig`, with no auth | `backend/src/tenant/tenant.controller.ts:136-139` → `tenant.service.ts:69-125` (`findUnique` with `include`, no `select`); fields at `schema.prisma` Tenant model (`metaCloudToken`, `aiConfig`) | 01 **[CTPO-verified]** |
| S2 | **Any OWNER can list every tenant** (unscoped `findMany`, which includes tokens) | `tenant.controller.ts:39-44` (`@Roles(SUPER_ADMIN, OWNER)`) → `tenant.service.ts:319-321` | 06 **[CTPO-verified]** |
| S3 | **Unauthenticated "complete payment"** marks any booking payment as paid. Method-level guards only; this route has none | `backend/src/tenant-payments/tenant-payments.controller.ts:226-245` | 03 **[CTPO-verified]** |
| S4 | **Ozow webhook signature never enforced in prod.** The controller falls back to a handler that checks only that a HashCheck is *present*; the secret is not passed in the production compose | `billing/billing-webhook.controller.ts:21-30` **[CTPO-verified]**, `payments/payments.service.ts:267-330`, `docker-compose.production.yml:86-114` | 01 |
| S5 | **Stripe platform, Meta and SES/SNS webhooks fail open or are unauthenticated** | `stripe-subscription.service.ts:252-271`, `whatsapp/whatsapp.controller.ts:273-284`, `notifications/notifications.controller.ts:89-94` | 01 |
| S6 | **Anonymous socket clients can join any `tenant_`/`queue_` room.** `sanitizePayload` exists but is never called; rooms receive customer names and the WhatsApp pairing QR | `queue/queue.gateway.ts:34-52, 67-85` **[CTPO-verified]** | 01, 03 |
| S7 | **Cross-tenant visit lookup by phone** returns bearer tokens | Report 03 §1 / F1 (`by-phone`/`lookup` endpoints) | 03 |
| S8 | **Uploads (ID and insurance-card proofs) written to the container filesystem with no volume, served without auth** | `upload/upload.controller.ts:41-51`, `main.ts:47` | 01 |
| S9 | **No backups.** The only backup script targets a developer laptop path | `backend/scripts/backup-db.sh:4,11` | 01 |
| S10 | **Passwords and OTPs logged** (pino logs the full request body at `debug`) | `app.module.ts:74-83` | 01, 03 |
| S11 | **Customer-facing refund copy contradicts policy**: "held under official banking escrow … full refunds are processed automatically" | `frontend/src/components/booking/PaymentStep.tsx:268-276, 514-527` **[CTPO-verified]** | 05 |
| S12 | **False compliance claim**: "HIPAA & POPIA compliant WhatsApp ticket updates", which contradicts Qmova's own Trust Center | `frontend/src/pages/for/[vertical].tsx:33` **[CTPO-verified]** vs `content/docs/trust/index.mdx:28` | 06 |
| S13 | **SMS stub returns `success: true`** and the orchestrator logs SENT at $0.035. The UI promises SMS in about 9 places | `backend/src/sms/sms.service.ts:7-20` **[CTPO-verified]**, `notification-orchestrator.service.ts:498-527`, Report 05 Appendix A | 01, 05, 06 |
| S14 | **Unpaid-visit auto-cancel after 15 minutes without asking the PSP**, so slow Ozow payments can end up paid but cancelled | `visit/visit.cron.ts:634-660` | 01, 03 |

**Effort:** about 8–10 engineer-days in total, as one hardening sprint. **Owner:** backend lead, with product and legal reviewing the copy.

---

## 3. Cross-Persona Conflict Resolution

### C1. "Fix the abstraction first" (02) vs "Fix the API contract first" (03) vs "Ship Booking v2 by week 6–10" (05)
**Tension:**
- **Report 02** wants Booking unification (`Appointment` + `Visit` → one `Booking`), a migration that takes several sprints.
- **Report 03** wants DTOs, BFF endpoints and a single state machine before any UI work.
- **Report 05** wants customer Booking v2 in front of pilot tenants by week 10.

**Resolution: put the abstraction into the API before the schema.** Phase 1 defines the v2 vocabulary (Offering, Booking, Availability, Charges, Member) as **public API contracts** (response DTOs, a generated `shared/` client, BFF endpoints). Those contracts are served by adapters over today's tables.

- **The new UI is built only against v2 contracts.** It never sees `Queue`, `Appointment` or `FlowStepTemplate`.
- **The schema migration happens behind the contract** (Report 02 §5.4 Phases 2–4) without breaking the frontend.
- **Booking v2 can ship once two pieces land** (which happens in Phase 1, not after the full schema unification):
  - `GET /v2/offerings/:id/availability`, backed by the single `AdmissionService` + slot engine fix;
  - `POST /v2/bookings`.

This is how we honour "do not build UI on broken abstraction" without a six-month freeze.

### C2. Option B strangler (05) vs strangler refactor (04) vs App Router migration
**Tension:** Report 05 chose B (new design system and v2 shells alongside). Report 04 chose an in-place strangler and explicitly rejected a router migration. Both rejected C.

**Resolution:** these agree. B is executed **inside the existing Next.js Pages Router app**, with a new `@/ui` primitive package and v2 routes behind a per-tenant flag.
- **No App Router migration in 2027 H1.** Revisit it only for the `/_tenant/*` customer island after Phase 3, and only if the RSC payload measurably improves LCP on 3G.

### C3. AI Copilot and the WhatsApp chatbot: differentiator (06) or bloat (01/03)?
**Tension:** Report 06 lists AI blueprint onboarding as a win. Reports 01 and 03 flag `copilot.service.ts` (1,485 lines), `whatsapp.chatbot.ts` (2,152), a mislabelled "HYBRID_BM25_PGVECTOR" retrieval, and dead embedding columns.

**Resolution:**
- **Keep:** AI-assisted setup (`ai-setup`, `copilot/tools/onboarding.tools.ts`). It directly compresses time-to-first-booking.
- **Freeze:** the general-purpose operator copilot. No new tools until Phase 5, and stop marketing it.
- **Kill:** the pgvector labelling and the dead embedding columns.
- **Fold:** fold the chatbot into the single `AdmissionService` so WhatsApp bookings stop dual-writing `Appointment` and `Visit` (Report 02 §2.2).

### C4. Evolution API (unofficial WhatsApp) vs Meta Cloud API
**Tension:** Report 06 calls the unofficial transport, which is today the *default* onboarding path (`onboarding/index.tsx:1795-1830`), disqualifying for enterprise and healthcare. Report 01 notes the operating cost of a self-hosted Evolution container. The product constraint names Meta as primary and Evolution as an alternative.

**Resolution:**
- **Meta Cloud API becomes the default** in onboarding and all marketing.
- **Evolution becomes an explicit opt-in "Quick connect (unofficial)" mode,** with a risk disclosure. It is unavailable on Enterprise and on the clinic pack, and runs on isolated infrastructure.
- **Re-evaluate in two quarters:** sunset Evolution unless cohort data shows it materially lifts SMB activation.

### C5. Which vertical shapes the default abstraction: clinics (06 #1) vs speed to revenue (06 #2)?
**Resolution:**
- **Design target:** the multi-stage service visit (check-in → stage(s) → wait → collect/pay), common to clinics and auto centres.
- **Commercial beachhead (90 days):** ZA automotive service, tyre and fitment centres. Low regulatory burden and a clear "is my car ready?" WhatsApp ROI.
- **Clinics go on sale only after the Compliance Gate.** The gate requires all of:
  - HIPAA claim removed;
  - Meta default;
  - PHI encryption on by default with a KMS key and no `JWT_SECRET` fallback;
  - individual data-subject erasure;
  - accurate subprocessor list.
- **De-prioritise in marketing:** salons, QSR, logistics and events. Keep their templates under "Other".

### C6. Delete legacy infrastructure (01) vs keep everything "just in case"
**Resolution:** Report 01 wins. **One** deploy target: CI-built images to the registry, deployed by digest to the Docker + Caddy VPS. Delete the rest:
- Render, Vercel and PM2/nginx/DuckDNS remnants;
- `backend/docker-compose*.yml`;
- the 34 tracked ad-hoc `fix_*`/`test-pg*`/`query*` scripts;
- the Next `[...path]` API proxy.

Drift is a correctness risk, not just hygiene.

### C7. Encrypt PII (06 sees it as an asset) vs remove the split-brain encryption (01/03)
**Resolution:** encryption stays as a **sales asset**, but only once it is real:
- one KMS-keyed utility with no literal fallback key;
- applied uniformly to Customer, Visit notes, ClinicalNote and Prescription;
- a deterministic hash column for lookup.

Until then, **do not market it.**

---

## 4. Unified Over-Engineering vs Under-Engineering Cut List

### 4.1 KILL / SIMPLIFY (collapse immediately)

| Cut | What it is today | Action | Source |
|---|---|---|---|
| SMS module and all SMS copy | A stub that reports success and costs | Delete the module and remove it from the fallback chains. Rewrite the ~9 copy sites to "WhatsApp, email and push" | 01, 03, 05, 06 |
| Four notification dispatch paths | Visit-notification legacy path, communication queue, whatsapp queue, orchestrator | **One pipeline:** Outbox → one BullMQ `notifications` queue → Orchestrator → providers that throw on failure (about −3k LOC) | 01 |
| Duplicate crons | No-show ×4, payment sweep ×3, reminders ×2 (incompatible tokens), SLA ×2, step expiry ×2, CSAT ×2 | One owner per process, run as BullMQ repeatable jobs or behind a fail-closed advisory lock | 01, 03 |
| Writes on GET | `autoSweepStaleVisits` in `findAll`, `autoSweepAbandonedPayments` in `listPayments` | Move into the single locked job | 03 |
| `AppointmentService.getAvailableSlots` mock | Returns six fake slots and is still routed | Delete; route callers to the real engine | 02 |
| Five deploy setups, nginx and PM2 configs, the Next API proxy, keep-alives | Drift and dead routes | Delete (see C6) | 01, 04 |
| Three SES clients and two encryption utilities | Two default regions, hard-coded fallback keys | One email provider client; one crypto utility | 01 |
| Plan sources ×3 (auto-seed, `prisma/seed-plans.ts`, pricing-page fallbacks) | Two ZAR price lists | DB-driven price book only; render features from `plan.features` | 06 |
| Marketed features with no code | Cross-branch analytics, white-label, CRM webhooks, review auditing, multi-zone voice, priority SLA | Remove from pricing until shipped | 06 |
| `BlueprintFlow/Step` + `INDUSTRY_TEMPLATES` + `BUSINESS_CATALOG` + `industryConfig` + `subIndustries` | Four or five industry taxonomies | One versioned **Industry Pack** registry | 02 |
| `OperatingMode` (Simple/Advanced) | A global mode that contradicts per-service toggles | Replace with progressive-disclosure **Levels** plus per-Offering online/walk-in toggles | 02, 05 |
| Status-pass pages ×4–6 | `customer/status`, `_tenant/status`, `public/ticket`, `booking/status`, `confirmation`… | One `<VisitStatusView>` / TicketPass; the other routes redirect | 04, 05 |
| Seven ad-hoc `io()` clients plus polling plus focus refetch | No single source of truth | One `SocketProvider` stream, room-scoped, invalidating React Query on reconnect | 04 |
| Visual noise | 143 gradients, 163 backdrop-blurs, 125 glows, 186 emoji, confetti | Token-level ban plus lint rules | 05 |
| Kill switches nothing enforces, `CacheModule`, `TenantContextMiddleware`, dead embedding columns, `InvitationModule`/`UsageModule` if unwired | Dead code | Delete or wire up | 01, 03 |

### 4.2 STRENGTHEN / BUILD (before scaling sales)

| Build | Why it matters | Source |
|---|---|---|
| **`AdmissionService` + one availability calculus** | One answer to "is this slot free?" for every entry door: kiosk, web, WhatsApp, reception, API. It must honour BlockOff, staff time windows, staff overlap and party size | 02 |
| **`VisitLifecycleService` state machine** | Today 14 files write visit state directly. UI buttons must map 1:1 to server transitions | 03 |
| **API contract layer** | Class DTOs for 153 untyped bodies, response serialisers, a `{code,message,details}` error envelope, cursor pagination, `/v1`/`/v2` prefixes, an OpenAPI-generated `shared/` client | 03, 04 |
| **BFF endpoints** | `/me/bootstrap` (replaces the multi-query `usePlan`), `/service-desk/board`, `/offerings/:id/availability`, server-filtered inbox | 03 |
| **Real-time contract v1** | A typed event catalogue, delta payloads with `seq`, the SSE filter bug fixed (`public-visit.controller.ts:84-93`), authenticated handshake | 03, 04 |
| **Tenant isolation primitive** | Request-scoped Prisma that *injects* `tenantId` (AsyncLocalStorage), with Postgres RLS on the top-10 tables as a backstop | 01, 03 |
| **Webhook ingress + `ProcessedWebhook(provider,eventId)`** | Fail-closed signature verification and durable dedupe for every provider | 01 |
| **Durable storage and backups** | S3/R2 with signed URLs; nightly `pg_dump` + WAL offsite, with a restore drill; `/health` that checks DB and Redis | 01 |
| **`Membership` model** | User × Org × role template × branch scope, collapsing three permission systems. This is what enables multi-branch enterprise | 02 |
| **Deposits, cancellation windows and fees; a `BookingCharge` ledger** | Table stakes against Fresha and Square; also fixes nine places that store price | 02 |
| **Two-way calendar sync (free/busy read)** | Calendly and Cal.com table stakes; today Google Calendar sync is push-only | 06 |
| **Data-subject erasure for end customers** | POPIA, GDPR and DPDP gap; there is no `customer.delete` | 06 |
| **INR/GBP price books and local rails** | IN and GB are target markets with no way to buy; ZA has no recurring billing | 06 |
| **Observability** | pino `redact`, stdout JSON, Sentry initialised early with 5–10% sampling | 01, 03 |
| **CI gates** | Remove `ignoreBuildErrors` and `continue-on-error`; `prisma migrate deploy` in CI; stop deleting `_prisma_migrations` rows in deploy | 01, 03, 04 |

---

## 5. Final Binding Decision: Frontend

### **Option B, a strangler-fig redesign inside the existing Next.js Pages Router app, gated on Phase 0 and Phase 1 contracts.**

| | A. Surgical refactor | **B. Strangler-fig (chosen)** | C. Clean-sheet rebuild |
|---|---|---|---|
| Effort (Report 05) | ~26 person-weeks | **~38 person-weeks** | ~80 person-weeks |
| Visual ceiling | ~6 / 10 | **~8.5 / 10** | ~8–8.5 / 10 realistically |
| First visible win | 3–4 weeks | **6–7 weeks (Booking v2 pilot)** | 6–8 months |
| Regression risk | Medium-high (edits inside 4,782-line files) | **Low-medium (flag-gated v2 routes)** | High (big-bang parity) |
| IA change | Relabel only | **Incremental, full** | Full |
| Engineering verdict (Report 04) | Insufficient: monoliths remain | **Matches the "strangler refactor" verdict** | Rejected: discards working journey, payment and OTP behaviour |

**Why not A:** what most damages perceived quality is **structure, not paint**:
- the 15-section visit panel;
- six ticket pages;
- three-tier settings navigation;
- a 16-gate onboarding funnel;
- 4,782-line page files.

A tops out at about 6 out of 10.

**Why not C:** about twice B's cost for the same realistic ceiling, plus a 6–8 month dark period. Report 04 also shows the reusable seams are real: `lib/api.ts`, `UIContext`, `usePlan`, `useTicketTracker`, the extracted booking step components, the tenant-resolution core of `middleware.ts`, and the push handlers in `worker/index.ts`.

**What we keep, and what gets replaced:**

**Keep and harden:**
- `fetchApi`, with the POST retry and `signal` fixed;
- the contexts, re-implemented on React Query;
- the plan, ticket and WhatsApp hooks;
- the booking step components;
- the middleware tenant resolution, without its hardcoded domains and fail-open branch;
- the push worker.

**Replace:**
- every page monolith;
- the token file;
- hand-rolled modals (93 overlays) → `@/ui` Dialog/Sheet;
- the seven socket clients;
- all status pages.

**Phase gates (each needs sign-off before the next begins):**

| Gate | Pass criteria |
|---|---|
| **G0 → start design work** | All 14 stop-ship items closed. Compliance copy rewritten. CI blocking on type errors and tests. |
| **G1 → start Booking v2 build** | `/v2/offerings/:id/availability` and `POST /v2/bookings` live behind `AdmissionService`. Generated typed client in `shared/`. Token file fixed. `@/ui` primitives (Button, Input, Select, Dialog, Sheet, Badge, Table, Tabs, Toast) published with lint guards. |
| **G2 → general availability of Booking v2** | Pilot tenants (≥5, ZA auto) show booking-completion rate ≥ legacy. Mobile LCP < 2.5 s on a throttled 4G mid-range Android. Zero refund or SMS copy violations. |
| **G3 → start Workbench v2** | `/service-desk/board` BFF and real-time contract v1 live (authenticated, `seq`-ordered deltas). `VisitLifecycleService` is the only state writer. |
| **G4 → retire legacy routes** | Each legacy page at parity (checklist) for 2 weeks, with error rate ≤ legacy. Redirects in place. |

---

## 6. Sequenced Transformation Roadmap

Effort key: **S** ≤ 1 week · **M** 1–3 weeks · **L** 3–6 weeks · **XL** > 6 weeks, measured on one senior-engineer-equivalent stream. Phases overlap where dependencies allow. Assumed team: 2 backend, 2 frontend, 1 designer, 0.5 product, 0.25 legal/compliance.

### Phase 0 — Stop-Ship Hardening & Honesty (weeks 0–2) · **M**
*A prerequisite to the brief's Phase 1. It cannot be deferred.*

| Deliverable | Effort | Depends on |
|---|---|---|
| Close S1–S8: explicit public tenant DTO; scope `GET /tenant` to SUPER_ADMIN; signed checkout token on payment complete/get; fail-closed webhook ingress + `ProcessedWebhook`; socket handshake auth + call `sanitizePayload`; tenant-scoped phone lookup with OTP; uploads to object storage | M | — |
| S9–S10: nightly backups with a restore drill; pino redaction; `env_file` + env validation that fails boot in prod; mock senders refuse to run in prod | S | — |
| S11–S13: rewrite refund/escrow copy to "case by case via support"; remove the HIPAA/POPIA claim; delete SMS and its ~9 copy sites; fix the subprocessor list (SES, Meta, Gemini/Groq, Stripe, Paystack, Ozow) | S | Legal review |
| S14: the payment sweep consults the PSP before cancelling | S | — |
| CI: remove `ignoreBuildErrors`, `continue-on-error` and the deploy-time `_prisma_migrations` deletion | S | — |

**Exit:** G0.

### Phase 1 — Business Abstraction v2 & API Alignment (weeks 2–10) · **XL**

| Deliverable | Effort | Depends on |
|---|---|---|
| **v2 vocabulary frozen** (Report 02 §5): Organization, Branch, Offering, Journey/Stage, Provider, Space, Counter, Booking, Availability, Charge, Member. Glossary signed off by product | S | — |
| **`AdmissionService` + slot engine fix**: one admission policy for all doors; honour BlockOff, staff time windows, staff overlap and party size; delete the mock slot generator; stop the WhatsApp dual write | L | Phase 0 |
| **`VisitLifecycleService`**: explicit transition table; the only writer of visit state; side effects through the outbox only | L | — |
| **Contract layer**: class DTOs for the 153 untyped bodies; response serialisers (no raw Prisma includes; no clinical data on list endpoints); error envelope; cursor pagination; `/v2` namespace; OpenAPI → generated `shared/` client | L | — |
| **BFF endpoints**: `/v2/me/bootstrap`, `/v2/offerings/:id/availability`, `POST /v2/bookings`, `/v2/service-desk/board`, server-filtered inbox | M | AdmissionService, contracts |
| **Real-time contract v1**: typed events, `seq` deltas, SSE filter fix, one room per audience | M | Lifecycle service |
| **Onboarding seeding fix**: stop applying a whole industry template to every service; require a Location timezone at creation; fix the QUEUE_ONLY vs bookable contradiction | S | — |
| **Cron and notification consolidation** (one pipeline, one owner per job, fail-closed lock); Redis `noeviction` for BullMQ | M | Phase 0 |
| **Schema work that can start in parallel** (behind contracts): hot-path indexes (`Visit(serviceId, scheduledTime)`, `Customer(tenantId, phoneE164)` unique, partial outbox index); `Restrict` instead of `Cascade` on Visit parents | M | — |

**Exit:** G1. The deeper schema unification (Appointment → Booking, `Membership`, `AvailabilityRule`/`Closure`, `BookingCharge`) continues **behind the v2 contracts** through Phases 2–4, following Report 02 §5.4 Phases 2–4.

### Phase 2 — Enterprise Design System & Core Layout Shells (weeks 4–12, overlaps Phase 1) · **L**

| Deliverable | Effort | Depends on |
|---|---|---|
| **Token layer rebuilt**: fix the duplicate `@theme` keys; semantic tokens (canvas, surface, border, text-primary/secondary/muted, accent, status-success/warn/danger/info); dark mode through tokens, not 9,795 `dark:` overrides | M | — |
| **Typography**: self-hosted variable UI sans via `next/font` (all weights); tabular-nums / mono for tickets, times and money; a defined 7-step type scale; minimum 12 px in the app and 16 px+ on TV | S | Tokens |
| **`@/ui` primitives** on the existing base-ui basis: Button, Input, Select, Combobox, Dialog, Sheet/Drawer, Popover, Tabs, Table/DataGrid, Badge/StatusPill, Toast, Skeleton, EmptyState, one z-index scale | L | Tokens |
| **Lint guards**: ban raw hex, arbitrary `text-[Npx]`, gradients and blur outside allow-listed marketing files, and raw `<button>`/`fixed inset-0` in new code | S | Primitives |
| **Shells**: `CustomerShell` (merchant-branded, thumb-zone sticky CTA); `AppShell` (target IA from Report 05 §2: Today · Calendar · Customers · Inbox · Journeys · Reports · Settings; branch switcher; full ⌘K); `SettingsShell` (grouped, two-level maximum) | M | Primitives |
| **Frontend data layer**: `queryKeys` factory, typed endpoint modules on the generated client, `useVisitRealtime`, sane `QueryClient` defaults, Sentry wired | M | Phase 1 contracts |

**Exit:** primitives and shells in Storybook with visual-regression snapshots.

### Phase 3 — Customer-Facing Conversion Surfaces (weeks 8–16) · **L**

| Deliverable | Effort | Depends on |
|---|---|---|
| **Booking v2** (flag per tenant): at most 4 screens (Offering → Time → Details → Confirm/Pay); sticky CTA; server-priced; merchant branding with a neutral default (not indigo); locale-correct currency, dates and phone for ZA/US/IN/GB | L | G1, CustomerShell |
| **Pay v2 + PaymentStep rewrite**: honest trust cues; the provider-correct rail; dynamic import of Stripe/Paystack | M | Booking v2 |
| **TicketPass v2**: one `<VisitStatusView>` for all status routes (the others redirect); live journey stages; Web Push opt-in; presence signal for WhatsApp suppression | M | Real-time v1 |
| **Dynamic journey steps** (Form / Order / Pay / Collection) on the new primitives | M | TicketPass v2 |
| **Check-in, Kiosk, TV v2**: kiosk sized for tablets; TV typography readable at 3–5 m; voice calls retained | M | Primitives |
| **Performance**: scoped service worker (no 227-chunk precache); local fonts; `next/image` remote patterns fixed for tenant logos; dead booking-step code removed | S | — |

**Exit:** G2. Then legacy customer routes retire (G4).

### Phase 4 — Tenant Workbench & Operational Flows (weeks 12–28) · **XL**

| Deliverable | Effort | Depends on |
|---|---|---|
| **Today workbench v2**: split pane (pool / pipeline / VisitSheet); optimistic call, start and complete; the 15-section visit panel reduced to a tabbed sheet; unified walk-in + appointment rows | L | G3 |
| **VisitSheet** shared by Today, Calendar, Customers and Inbox (one visit-detail implementation instead of two) | M | Today v2 |
| **Calendar v2** on the unified Booking read model (provider and space lanes, BlockOff, drag-to-reschedule) | L | Booking unification (schema) |
| **Customers (CRM) v2**: unified timeline (bookings, messages, payments, notes); merge duplicates; per-customer erasure | M | Customer unique constraint, erasure API |
| **Onboarding v2**: 3 steps (business + pack → first Offering → share link), AI setup optional, plan selection after first value | M | Industry Pack registry |
| **Offering editor**: replaces `ServiceModal` + `ServiceInPageEditor`; Level 0 = name, duration, price, online/walk-in; a Stages tab reveals Journey; payment policy in one place | M | Phase 1 vocabulary |
| **Journeys builder re-host**: canvas kept; inspector rebuilt on primitives; typed Stage config | M | Stage typing (schema) |
| **Inbox, Reports, Settings v2**: settings regrouped (Organization · Branches · Offerings · Team & Roles · Messaging · Payments · Billing · Developer) | L | SettingsShell, Membership |
| **Membership + branch-scoped RBAC + branch roll-up reporting** (backend + UI) | L | Report 02 Phase 3 |

**Exit:** G4 for operator surfaces; legacy dashboard pages retired.

### Phase 5 — Performance Optimization & Enterprise Polish (weeks 20–36) · **L**

| Deliverable | Effort | Depends on |
|---|---|---|
| Decompose the god services (VisitService 3,581 lines → Intake/Query/Lifecycle/Public/Clinical; WhatsappService 3,330 → InstanceManager/InboundRouter/OutboundSender/Chatbot); replace the `forwardRef` web with domain events | XL | Lifecycle service |
| Analytics rollup tables + SQL `GROUP BY` + cache; fix super-admin MRR currency mixing | M | — |
| Build health: SWC builder, `declaration:false`, `@googleapis/calendar` instead of the meta-package, typed service returns, a `tsc` budget under 2 GB | M | — |
| Tenant RLS backstop; KMS-keyed uniform field encryption → **then** market it | L | Isolation primitive |
| Two-way calendar sync; deposits and cancellation fees on the `BookingCharge` ledger; waitlist backfill; recurring series | L | Schema Phase 4 |
| Commercial: DB-driven price books for ZAR/USD/GBP/INR, a local IN rail, ZA recurring billing, a published and reduced take-rate; packaging per Report 06 §4.5, to be validated through discovery calls | M | — |
| Enterprise: SSO/SAML, tenant API keys, audit export, SOC 2 readiness programme (policies plus evidence; the code-level controls are now real) | L | — |
| Multi-instance: run 2 backend replicas behind Caddy with sticky sockets; zero-downtime deploys by image digest | S | All crons locked |

### Roadmap at a glance

```
Week:      0    2    4    6    8   10   12   14   16   18   20   24   28   32   36
Phase 0    ████                                                                   G0
Phase 1         ████████████████                                                  G1 (~wk 10)
Phase 2              ████████████████                                             primitives + shells
Phase 3                        ████████████████                                   G2 (~wk 16)
Phase 4                                  ████████████████████████████            G3 → G4
Phase 5                                            ████████████████████████████████
Schema v2 (behind contracts):   ─────── Booking unify ─── Membership ─── Availability/Charges ───
```

**Calendar estimate:** about 9 months to an enterprise-credible 7.5/10 with the team assumed above. The first customer-visible win (Booking v2 pilot) lands around week 14–16. The first trust-visible win (stop-ship fixes and honest copy) lands at week 2.

---

## 7. Positioning to carry through the redesign (from Report 06)

The new UI should make these four already-built capabilities its heroes:

1. **"Every visit is a journey."** Multi-stage visits with waiting periods, collection and pay-at-stage, on one ticket (`visit-step.service.ts:1367-1430`, `industry-templates.ts`).
2. **Messaging that costs cents.** A Web Push → email → capped WhatsApp waterfall with presence suppression (`notification-orchestrator.service.ts:104-121, 183-495`).
3. **AI-assisted setup.** Describe your business and get your branches, offerings and journeys (`ai-setup.service.ts:68-133`).
4. **ZA-native money.** ZAR, Paystack subaccounts, Ozow and 15% VAT invoices (`tenant-payments.service.ts:113-177`, `invoice/tax-engine.ts:20`).

---

## 8. Audit Coverage Manifest

| Report | Verified substantially | Notable UNVERIFIED boundaries |
|---|---|---|
| **01 Architecture** | `main.ts`, `app.module.ts`, `prisma.service.ts`, Redis service/adapter, env validation, health, encryption utilities, outbox processor, SMS, all compose files, Caddyfile, nginx, ecosystem, Dockerfiles, `deploy.yml`; partial: `tasks.service.ts`, `visit.cron.ts`, tenant service/controller, WhatsApp gateway/controller, notifications, email services. Grep inventories: 29 `@Cron`, 117 `forwardRef`, 48 controllers, 11 spec files, 34 ad-hoc scripts | Actual VPS runtime env; `.env.prod.ssh` contents (tracked in git, deliberately not opened, **needs a secrets review**); Ozow's real HashCheck algorithm; at-rest encryption of OAuth tokens; chatbot, copilot, super-admin and analytics internals; no runtime latency or cost measured |
| **02 Domain Model** | `schema.prisma` **1–1706 in full**; `service.service.ts` and `appointment.service.ts` in full; `service-flow.service.ts` in full; most of `visit.service.ts` and `visit-step.service.ts`; onboarding service/controller; `industry-templates.ts` 1–220 plus index | `visit.service.ts` query/sweep/public-token methods beyond the index; `public-checkin` internals; frontend internals of `ServiceModal`, `FlowBuilder`, `service-desk`, `people`, `appointments`; form/consent versioning |
| **03 Backend** | `app.module.ts`, `main.ts`, Prisma/Redis modules, exception filter, `visit.cron.ts` in full, `visit.service.ts` 1–1238 and 1416–1870, `public-visit.controller.ts`, visit DTOs, `tsconfig*`, `eslint.config.mjs`, `usePlan.ts` | Bodies of `communication.service.ts`, `visit-notification.service.ts`, `subscription.cron.ts`, billing/payments/webhooks, Google service, industry templates, copilot drafts; unit and e2e spec bodies; behaviour of the HTTP-context filter/interceptor inside the WS gateway. **The tsc OOM diagnosis is inferred, not reproduced** |
| **04 Frontend Eng.** | `middleware.ts`, the API proxy routes, `_app`, `_document`, `lib/api.ts`, every context provider, `next.config.ts`, `tsconfig`, eslint, Sentry config, manifest, TV and staff-desk pages; booking page 1–1048 and 2428–2560 | Rest of `journeys/[id]`, super-admin tenant page, `ScannerInterface`, inbox, `ServiceInPageEditor`, billing, `ServiceModal`, `MatrixCalendar`, `VisitDrawer`, `FlowBuilder`, `PaymentStep` bodies (grep metrics only); runtime PWA behaviour; SSE heartbeat vs proxy timeout |
| **05 UI/UX** | `globals.css` in full, `_document`, `AdminLayout` 200–1337, `SettingsLayout`, command palette, primitives, the key render sections of service-desk, booking, my-desk, queues, settings, status and TV; repo-wide quantitative scans (gradients, blur, radii, z-index, type sizes, raw elements, SMS and refund copy, locale) | **No browser rendering**: all visual judgements are from code. Booking step-3 slot-picker internals; mobile rendering below 768 px; reachability of `GlobalSearchModal` and `OnboardingChecklist`; super-admin UI |
| **06 Market** | `plans.service.ts` auto-seed, `seed-plans.ts`, pricing page, `for/[vertical].tsx`, `usePlan.ts`, `subIndustries`/`industryConfig`, payment providers, orchestrator, Google integration, trust/legal MDX content, tenant controller/service, customer controller | All competitor facts are web-sourced (tagged by domain) or marked `[analyst estimate]`; Meta per-market utility rates; Qminder and WaitWell pricing; Ozow/Paystack recurring availability; social-proof claims ("500+ businesses"); **all proposed prices need discovery validation** |
| **00 Synthesis (this report)** | Re-verified in source: S1 (`tenant.controller.ts:136-139`, `tenant.service.ts:69-125`, Tenant fields), S2 (`tenant.controller.ts:39-44`, `tenant.service.ts:319-321`), S3 (`tenant-payments.controller.ts:226-245`, method-level guards only), S4 fallback (`billing-webhook.controller.ts:21-30`), S6 (`queue.gateway.ts:34-85`), S11 (`PaymentStep.tsx:268-276`), S12 (`for/[vertical].tsx:33`), S13 (`sms.service.ts:1-20`) | Everything else is relayed from Reports 01–06 with their citations and was not independently re-read |

**Explicitly excluded per the brief:** `audit-reports/`, `audit-reports-v2/`, `docs/`, `reports/`, `frontend/frontend_audit_report.md`, `staff_role_and_industry_dashboards_audit.md`, `messaging_templates_audit.md`, `future_implementation_my_desk.md`, `stitch_markdown_design_system/`, `yq research/`, `run_log*.txt`, and all other prior audit or roadmap markdown.

**Global UNVERIFIED boundary:** no persona ran the application, a build, the tests, or a browser, and no production traffic, latency or cost was measured. Every performance and cost statement is structural, derived from code.
