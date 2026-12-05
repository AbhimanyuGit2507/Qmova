# Qmova Backend Implementation & Optimization Audit

**Persona:** Principal Backend & Performance Engineer
**Scope:** `backend/` (NestJS 11, Prisma 7.8 with `@prisma/adapter-pg`, BullMQ, ioredis, socket.io), `shared/`, plus the frontend only where the API shape forces its behaviour.
**Method:** Static, read-only. No `tsc`, `nest build`, eslint, tests or installs were run. Line numbers refer to the working tree on 2026-12-04 (HEAD `d97cba4`, with uncommitted changes to `billing/billing.module.ts` that were not reviewed). Conclusions marked **(inferred)** come from reasoning, not execution.

---

## 0. Executive summary

Qmova's backend has the right ingredients for its stage: a transactional outbox, a Redis socket.io adapter, BullMQ, timezone-aware date maths in most places, one `FOR UPDATE` on booking, and a SQL KPI rollup. Around them, the codebase has grown by **accretion, not design**:

- **The same business process is implemented several times, in parallel.**
  - No-show sweeps: 4 places.
  - Abandoned-payment sweeps: 3.
  - Appointment reminders: 2, with incompatible dedupe tokens.
  - SLA monitors: 2.
  - Step-expiry jobs: 2.
  - CSAT dispatch: 2.
- **Most crons run on every instance without a lock.**
- **The read path writes.** `GET /visits?scope=today` runs a sweep that can issue up to ~300 sequential UPDATEs. `GET` on payments calls Stripe.
- **About 78% of request bodies bypass validation entirely.** They are typed as inline TS shapes, `any` or `Record`, so the global `ValidationPipe` cannot see them.
- **Several unauthenticated or cross-tenant paths are live.** These are a contract problem, not only a security one, because the frontend redesign has to change these calls:
  - Completing a payment.
  - Looking up every visit for a phone number across all tenants.
  - Joining any tenant's socket room. That room receives the WhatsApp pairing QR.
- **Build and toolchain are unhealthy.**
  - `tsc` needs more than 2 GB of heap, and every script sets `--max-old-space-size=4096`.
  - `declaration: true` is set on an application.
  - The whole `googleapis` meta-package is imported for one Calendar call.
  - A 6.4 MB Prisma `index.d.ts` is loaded.
  - Backend tests are `continue-on-error` in CI.

**Calibrated score: 3.5 / 10.** It works for a single small instance. It has structural flaws that will break under multi-instance scale-out, multi-branch tenants, and a frontend redesign that relies on a stable API.

---

## 1. Module & Codebase Health Audit

### 1.1 God-services: measured

Public and private method counts come from signature greps at 2-space indent. Each file was then read in chunks.

| File | Lines | Public | Private | Ctor deps | Largest single method |
|---|---|---|---|---|---|
| `src/visit/visit.service.ts` | 3581 | 34 | 1 | 10 (7 via `forwardRef`) | `joinMultiple` 1416–1857 (≈440 lines); `findAll` 421–763 (≈340, **14 positional params**); `validateToken` 2904–3246 (≈340) |
| `src/whatsapp/whatsapp.service.ts` | 3330 | 37 | 9 | 10 (6 via `forwardRef`) | `handleWebhook` 1319–2142 (**≈820 lines**) |
| `src/tenant-payments/tenant-payments.service.ts` | 2207 | 22 | 4 | 7 | `listPayments` 1487–1859 (≈370) |
| `src/whatsapp/whatsapp.chatbot.ts` | 2152 | 1 | 23 | 7 (manual `new`, not DI: `whatsapp.service.ts:1971`, `:2562`) | `process` 19–313 |
| `src/visit-step/visit-step.service.ts` | 1828 | 19 | 1 | 3 | `evaluateNextSteps` 1129–1570 (≈440) |
| `src/copilot/copilot.service.ts` | 1485 | 6 | 4 | 5 | `processChat` 667–1139 (≈470); `getSuperAdminStats` 1139–1434 |
| `src/super-admin/super-admin.service.ts` | 1454 | 39 | 0 | 2 | `getPlatformAnalytics` 427–713 |
| `src/messages/messages.service.ts` | 1239 | 12 | 1 | 5 | `getInboxDossier` 659–1016 |
| `src/service/service.service.ts` | 1238 | 11 | 1 | 3 | `getAvailableSlots` 927–1154 |
| `src/analytics/analytics.service.ts` | 1183 | **2** | 0 | 1 | `getDashboardAnalytics` 15–1108 (**≈1,095 lines in one method**) |
| `src/communication/visit-notification.service.ts` | 1080 | 2 | 15 | 6 | `handleVisitCreated` 519–637 |
| `src/users/users.service.ts` | 1069 | 15 | 0 | 4 | `createUser` 239–516 |

Responsibilities that one class owns but should not:

- **VisitService** handles many concerns:
  - CRUD.
  - Walk-in intake (`staffWalkIn` 98–180).
  - A day-rollover sweeper (`autoSweepStaleVisits` 182–419).
  - Staff list and search (`findAll`).
  - Public lookups (`findVisitsByContact`, `findOnePublic`, `findMultiplePublic`).
  - Queue joining and multi-booking with payment-gateway selection, OTP verification and slot validation (`joinMultiple`).
  - The full state machine: call, check-in, start, complete, skip, cancel, no-show, transfer.
  - Billing (`getVisitBill`).
  - Token parsing (`validateToken`).
  - Clinical notes and prescriptions (3496–3581).
- **WhatsappService** handles:
  - Evolution instance lifecycle, QR and pairing.
  - An unlocked cron reconciler (`syncAllInstances` 99–265).
  - Evolution and Meta webhooks (`handleWebhook`, `handleMetaIncomingWebhook` 2410–2645).
  - Sending through both Evolution and Meta (text, media, list, buttons).
  - Chatbot dispatch and feedback.
  - Validation codes.
  - Per-tenant debug logs.
- **CopilotService** handles:
  - Three hand-written tool schemas (101–473).
  - Tool execution.
  - LLM orchestration.
  - Thread CRUD.
  - Super-admin platform stats and quota management (1139–1460). These belong in `super-admin`.
- **AnalyticsService** is one 1,095-line function with two code paths (raw SQL KPIs plus an in-memory pass, see 3.5).

### 1.2 Circular dependencies

- **44 module-level `forwardRef(() => …Module)`** across 19 modules. Grep over `*.module.ts`; `visit.module.ts:17-22` alone has 6, `whatsapp.module.ts:27-33` has 7.
- **37 provider-level `@Inject(forwardRef(...))`.** Examples: `visit.service.ts:37-53`, `whatsapp.service.ts:57-72`, `tasks.service.ts:22-25`, `outbox-processor.service.ts:56`.
- The dependency graph is effectively one strongly-connected component: Visit ↔ Whatsapp ↔ Appointment ↔ Service ↔ Queue ↔ Subscription ↔ TenantPayments ↔ Communication ↔ Notifications.
- The root cause is that domain services call each other directly to perform side effects instead of emitting events. One example: `VisitService` injects `WhatsappService`, and `WhatsappService` injects `VisitService` (`whatsapp.service.ts:65-66`).

### 1.3 Duplicated business logic (the most expensive debt)

| Process | Implementations | Divergence / bug |
|---|---|---|
| **No-show / rollover** | `VisitService.markNoShow` `visit.service.ts:2835-2902`; `VisitService.autoSweepStaleVisits` `:182-419`; `VisitCron.handleOverdueVisitsSweep` `visit.cron.ts:706-840`; `VisitCron.handleEndOfDaySweeps` `visit.cron.ts:223-385` | `autoSweepStaleVisits` lines 308–413 is a near-verbatim copy of the cron at 706–840. The end-of-day sweep uses `updateMany` and writes **no outbox event**, so sockets and notifications never fire. The overdue sweep skips VisitSteps; the JIT sweep does not, so steps are left `ACTIVE` on a `NO_SHOW` visit. |
| **Abandoned payments** | `VisitCron.handlePendingPaymentExpiration` `visit.cron.ts:634-697` (every 5 min, **no lock, no provider check**); `TasksService.handleAbandonedPaymentsCleanup` `tasks.service.ts:253-~390` (every 15 min, locked, reconciles with Stripe/Paystack first); `TenantPaymentsService.autoSweepAbandonedPayments` `tenant-payments.service.ts:1409-1480` (JIT, called from `listPayments` `:1503`) | The unsafe 5-minute job cancels `PENDING_PAYMENT` visits and their `PENDING` payments with no provider check (`visit.cron.ts:662`, `:675`). It always reaches them before the reconciling 15-minute job. A customer whose webhook arrives late can be cancelled after paying. |
| **Appointment reminders** | `AppointmentReminderCron` `appointment-reminder.cron.ts:18-102` writes `reminderStatus: 'SENT_24H'` (`:87`); `VisitCron.handleAppointmentReminders` `visit.cron.ts:387-583` checks `reminderStatus.split(',')` for `'24h'` (`:532`) | The tokens never match, so the 24h reminder is sent twice. The cron's own comment (`:530`) documents the `SENT_24H` format the code ignores. The first cron also sends for *every* appointment in the next 24h, not a 24h window (`:29-33`). |
| **SLA monitor** | `VisitCron.handleSlaMonitor` `visit.cron.ts:25-104`; `TasksService.handleSlaMonitoring` `tasks.service.ts:530-~590` | Both run every minute with different thresholds and logic. The VisitCron version writes outbox type `'queue_status_changed'` (`visit.cron.ts:69`). The outbox only recognises `'QUEUE_STATE_CHANGED'` (`outbox-processor.service.ts:265`), so it logs "Unknown outbox event type" and marks the event COMPLETED (dead event). |
| **Step expiry** | `VisitCron.handleExpiredVisitSteps` `visit.cron.ts:182-221` (hourly); `TasksService.handleExpiredStepsCleanup` `tasks.service.ts:482-~530` (15 min) | Two writers race on `visitStep.status = EXPIRED`. |
| **CSAT survey** | Outbox enqueues a delayed `VISIT_CSAT` job (`outbox-processor.service.ts:246-261`); `TasksService.handleCsatSurveys` `tasks.service.ts:592-630` | Deduped only by a read-then-write `surveySent` flag (`visit-notification.service.ts:900`, `:951`), which is a race. |
| **WhatsApp send path** | `WhatsappService.sendMessage`, `EvolutionProvider` (`communication/providers/evolution.provider.ts`), `WhatsAppGatewayService`, `NotificationsService` via BullMQ `'whatsapp'`, `OutboxProcessor` via BullMQ `'queue_whatsapp'` | There are 23 direct `whatsappService.send*` calls outside `whatsapp/` (5 in `visit.cron.ts`, 10 in `communication.service.ts`). Those bypass templates, opt-out, presence suppression and the idempotency lock in `whatsapp-gateway.service.ts:56-75`. |
| **Visit state writes** | About 45 literal `currentState: '<STATE>'` grep hits across 14 files, including the chatbot, AI service, payments service, `public-visit.controller.ts` and `ewt.util.ts` | There is no single transition guard. `PATCH /visits/:id` accepts `currentState` directly (`create-visit.dto.ts`, via `PartialType` in `update-visit.dto.ts`; `visit.service.ts:1230-1233`). |
| **Phone normalisation** | `common/phone.util.ts:9` (`getPhoneVariants`), `utils/phone.util.ts:48` (`normalizePhoneZA`, used for **all** markets incl. US/IN/GB), `visit-notification.service.ts:228` (private `normalizePhone`), plus an inline `slice(-9)` in `messages.service.ts:162` | Customer de-duplication and inbox matching disagree across markets. |
| **Slot overlap** | `ServiceService.getAvailableSlots` `service.service.ts:1055-1137` (Visits + Appointments, `[start, start+dur+buf)`) vs `joinMultiple` pessimistic check `visit.service.ts:1714-1748` (Visits only, `(start-total, start+total)`) | Availability shown to the customer and the server-side reservation check use different algorithms. |

### 1.4 Dead / orphaned code

- **`InvitationModule` is never imported** (no reference outside `invitation/`). The routes `POST /invitations`, `/invitations/send-email`, `/invitations/join-code`, and `DELETE /invitations/:id` (`invitation/invitation.controller.ts:23-99`) are not mounted. Meanwhile `TasksService.handleCleanupExpiredInvitations` (`tasks.service.ts:90-~150`) still maintains the table.
- `UsageModule` is orphaned. `UsageService` is provided ad hoc in `billing.module.ts:47,58`.
- `HealthModule` is orphaned. `HealthController` is registered directly in `app.module.ts:161`.
- **SMS is a stub that reports success:**
  - `sms/sms.service.ts:9-19` logs the full message and phone, and returns `{success: true, providerId: 'sms_stub_…'}`.
  - It is imported globally (`app.module.ts:157`) and called by `visit-notification.service.ts:436` and `notification-orchestrator.service.ts:505-508`.
  - The product has **no SMS**, yet fallbacks record "sent" notifications that never left the server, and PII goes into logs.
- **`CacheModule`** (`app.module.ts:109-115`) is registered but never injected. There are zero `CACHE_MANAGER` / `CacheInterceptor` usages, and the import at `:9` is unused. `cache-manager` 7.2.9 with `cache-manager-redis-store` 3.0.1 is an incompatible pairing; v7 ignores the legacy `store` option **(inferred)**.
- `TenantContextMiddleware` (`tenant-context.middleware.ts:44-47`) resolves `req.tenant` on every subdomain request (Redis plus DB on a miss), but **nothing reads `req.tenant`** (grep).
- **Super-admin "kill switches"** are in-process memory (`super-admin.service.ts:18-38`). `otpVerification`, `paymentGateway`, `kioskCheckin` and `automatedWebhooks` are never read anywhere; only `keepAlive*` is (`health/keep-alive.service.ts:29`). They are UI-only and reset on restart.
- **Socket gateway:** `QueueGateway.sanitizePayload` (`queue.gateway.ts:34-52`) is never called, and `WsJwtGuard` is imported (`:15`) but never applied.
- **Schema:** `TenantKnowledgeChunk.embedding` / `questionEmbedding` / `embeddingV2` (`schema.prisma:1600-1617`) are never read in `src/`. `content_tsv` exists only in a migration (`migrations/20261123000000_add_copilot_communications_pwa/migration.sql:83`), not in the schema, so `prisma migrate dev` will try to drop it **(inferred)**.
- **Frontend listens for events the backend never emits:** `token_serving`, `token_missed`, `token_completed`, `token_joined` and `visit_step_updated` have zero emitters in `backend/src`.
- **Repo hygiene:** 27 ad-hoc `*.js|*.ts|*.sh|*.sql` files at `backend/` root (`fix_*.js`, `test-pg*.js`, `query*.js`, `scratch.ts`, `patch_analytics.sh`, `billing/billing.controller.ts.patch`). Several data-fix migrations (`20261110044500_cleanup_demo_visits`, `20261111000200_set_demo_password_…`) mix demo-data operations into schema history.

### 1.5 Test coverage

- **Unit tests:** 11 `*.spec.ts` files, 2,049 lines in total, against roughly 64k lines of source (about 3% by line ratio). Only `VisitService` (2 specs), `VisitStepService`, `AnalyticsService`, `AppointmentService`, `OnboardingService`, `ServiceFlowService`, the permissions guard, the phone util and the config resolver are touched. There is nothing for `TenantPaymentsService`, `WhatsappService` or chatbot, `MessagesService`, crons, outbox or `SubscriptionService.checkLimit`.
- **E2E tests:** 6 files, 1,131 lines in `backend/test/`.
  - They boot the full `AppModule` against a live DB and Redis (`visit.e2e-spec.ts:20-26`).
  - They use a different `ValidationPipe` (`{transform: true}`) from production (`main.ts:111-113`, `whitelist + forbidNonWhitelisted`), so they don't test production validation.
- **CI:**
  - `.github/workflows/ci.yml:33-35` runs backend tests with `continue-on-error: true`.
  - There is no backend lint in `ci.yml`.
  - The Playwright job uses `prisma db push --accept-data-loss` (`ci.yml:115-117`), so migrations are never exercised.
  - `test.yml` runs `npm run lint`, which includes `--fix`.

---

## 2. Database, Prisma & Query Optimization Audit

The schema has 64 models, 71 `Json` columns, 116 `@@index`, only **5 `@@unique`**, and **70 `onDelete: Cascade`**.

### 2.1 Indexes vs hot paths

| Hot query | Location | Index situation |
|---|---|---|
| Slot generation: `visit.findMany({serviceId, currentState notIn, scheduledTime range})` | `service.service.ts:1055-1068` | **There is no index on `Visit.serviceId` at all** (`schema.prisma:771-779`). Postgres will choose `currentState` or `tenantId` and filter. Add `@@index([serviceId, scheduledTime])`. |
| Booking overlap `count` under `FOR UPDATE` | `visit.service.ts:1727-1742` | Same missing index, and it runs while the Service row is locked. |
| Queue position: `count({queueId, currentState in, createdAt lt})`, per visit | `visit.service.ts:1194-1201` | Only `@@index([queueId])`. Needs `(queueId, currentState, createdAt)`. |
| Customer dedupe: `customer.findFirst({tenantId, OR:[{phone},{email}]})` | `visit.service.ts:1326-1334`, `:1523-1531` | `Customer` has only `@@index([tenantId])` (`schema.prisma:513`). There is no `(tenantId, phone)` / `(tenantId, email)` index and **no unique**, so concurrent joins create duplicate customers. |
| Public contact lookup: `customer.phone contains <last10>` across **all** tenants | `visit.service.ts:845-874` | Leading-wildcard `LIKE`, which means a sequential scan of `Customer` on an unauthenticated endpoint. |
| `findOne` by `displayId` case-insensitive | `visit.service.ts:765-787` | No `displayId` index; the `ILIKE` inside an `OR` forces a tenant-scoped scan. |
| Today view: 7-branch `OR` over `scheduledTime`/`createdAt`/`checkInTime`/`actualArrival`/`serviceStart`/`completedAt` | `visit.service.ts:549-582` | Only `(tenantId, createdAt)` helps, and the other branches turn it into a BitmapOr or a tenant-wide filter. |
| Outbox poll `status='PENDING' ORDER BY createdAt` every 1s per instance | `outbox-processor.service.ts:119-123` | Separate `@@index([status])` and `@@index([createdAt])` (`schema.prisma:853-854`). Needs a composite or partial index `(status, createdAt) WHERE status='PENDING'`. |
| Webhook tenant resolution `tenant.findFirst({whatsappInstanceId})` | `whatsapp.service.ts:1355-1357` and others | `whatsappInstanceId` is not indexed or unique (`schema.prisma:14`). |
| Cron sweeps over `Visit.currentState IN (…)` cross-tenant | `visit.cron.ts:30-41`, `:713-737` | `@@index([currentState])` is low-cardinality; acceptable only while small. |

### 2.2 N+1 and unbounded reads

- **Await-Prisma-inside-loop sites:** about 55 by heuristic scan, concentrated in `tasks.service.ts` (6), `service.service.ts` (6), `visit-step.service.ts` (4) and `copilot/drafts` (4). Worst offenders:
  - `findMultiplePublic` (`visit.service.ts:1191-1226`): for every visit it runs a `count` plus `calculateAdvancedEWT` (more queries). This runs **on every SSE refresh and every 60 seconds per open customer tab** (`public-visit.controller.ts:74-104`).
  - `handleDeferredSteps` (`visit.cron.ts:604-626`): 2 writes per step, sequential, every minute.
  - `handleOverdueVisitsSweep` (`visit.cron.ts:743-838`): up to 4 sequential writes per visit, every minute, cross-tenant.
  - `handleEndOfDaySweeps` (`visit.cron.ts:228-336`): loads **all locations of all tenants** every hour and runs 2–4 queries per location, plus sequential WhatsApp HTTP sends inside the loop (`:299-318`).
  - `OutboxProcessor.processOutbox`: claims each event with its own `updateMany` and then its own `update` (`:125-151`), so 100 round-trips per 50-event batch.
- **`findMany` without `take`:** 178 of 231 (heuristic, multi-line parse). Some are small bounded relations. The dangerous ones:
  - `AnalyticsService` (`analytics.service.ts:124-198`): every visit in the window **with nested `visitSteps`, customer PII, `operatorUser.personalSettings`**. `timeframe=all` covers the whole tenant history.
  - `MessagesService.getInbox` for multi-location tenants (`messages.service.ts:166-215`) loads **every visit and appointment of the tenant (this location and all others)** just to build phone sets. Cost grows with tenant lifetime, exactly for the multi-branch enterprise wedge.
  - `CustomerService.findAll` (`customer.service.ts:23-37`) is cursor-paginated but includes **all visits per customer** to compute stats in JS.
  - `VisitService.findAll` lets the client pass any `limit`, with a default of 1000 for `records`/`analytics` (`visit.service.ts:718-726`). It loads 9 relations per row, including `clinicalNotes`, `prescriptions` and `operatorUser.personalSettings` (`:735-750`).
  - `findVisitsByContact` (`:860-874`): unbounded, cross-tenant.
  - The `visit.cron.ts` jobs have 11 unbounded `findMany` calls, several including the **full `tenant` row** (`:39`, `:122`, `:277`). That row carries `aiConfig`, `chatbotConfig`, `taxConfig`, `communicationConfig` and other JSON blobs, loaded per visit, every minute.

### 2.3 Raw SQL vs Prisma

- **5 raw sites.**
  - `analytics.service.ts:258-314` is parameterised and fine. However, its KPI predicate is a 4-branch `OR` that duplicates, by hand, the `isScheduledBooking` logic also written in TS at `:234-241`. Two sources of truth.
  - `copilot/tools/analytics.tools.ts:253-261` uses **`$queryRawUnsafe` with string interpolation of `tenantId`, `queryTerm` and `maxRating`**. `queryTerm` only strips quotes and backslashes. Today the values come from a Zod-validated LLM tool call, but a single schema change makes this injectable. It also references `content_tsv`, a column the Prisma schema does not know.
  - `prisma.service.ts:45-46` is a raw query for the privacy flag.

### 2.4 Transactions & locking

- 33 `$transaction` sites, 29 of them interactive (`async tx =>`). **No isolation levels or timeouts are configured anywhere** (grep: zero `isolationLevel` / `maxWait`), so the Prisma defaults apply (5 s timeout, 2 s maxWait).
- **`joinMultiple` holds a transaction across heavy and non-transactional work** (`visit.service.ts:1441-1849`):
  - OTP reads and deletes in Redis (`:1495-1516`).
  - A Redis `INCR` for the token, which is not rolled back on abort and so leaves gaps (`:1590`).
  - `serviceService.getAvailableSlots` on the **non-transaction client** (`:1696-1699`). That means a second pool connection while the transaction holds one.
  - `subscriptionService.checkLimit`, per booking (`:1770`). It calls `getSubscription`, which runs **3 more queries plus a possible `expireTrial` write**, again on the root client (`subscription.service.ts:22-76`).
  - **Under a burst, each booking holds 1 connection and needs 2 or more others.** With `DB_POOL_MAX` defaulting to 20 (`prisma.service.ts:28`), around 10 concurrent bookings can starve the pool and deadlock until the 5 s timeout **(inferred)**.
- **Lock scope and placement:**
  - `SELECT … FROM "Service" … FOR UPDATE` (`visit.service.ts:1711`) is taken *after* the availability check. The non-transactional slot read is therefore unserialised. The lock also serialises **all bookings for a service regardless of time slot**, which is coarse.
  - The pessimistic count ignores the `Appointment` model, which the slot generator includes (`service.service.ts:1070-1079`).
- **`joinQueue` capacity check runs outside the transaction** (`visit.service.ts:1278-1288`, transaction starts at `:1305`). This is a TOCTOU race: `maxCapacity` can be exceeded.
- **`evaluateNextSteps`** (`visit-step.service.ts:1137-1139`) locks the Visit row, but it runs as a *separate* transaction after the step update has committed (`:1125`), so step completion and transition are not atomic. It also reads via `this.prisma` inside the transaction (`:1201`).
- **Swallowing errors inside a transaction:** `tx.serviceFlow.delete(...).catch(() => {})` (`service.service.ts:688`, also at about `:714`). In Postgres a failed statement aborts the whole transaction (25P02), so the `.catch` hides the cause and the next statement fails anyway **(inferred)**.

### 2.5 JSONB use

| Model | JSON columns | Assessment |
|---|---|---|
| `Tenant` | 7 (`schema.prisma:13-47`): `branding`, `chatbotConfig`, `customerExperience`, `aiConfig`, `taxConfig`, `staffViewLayout`, `communicationConfig` | Config blobs are acceptable. However, they are untyped (no Zod at read), and the whole row is dragged into cron loops and public includes. `getQueueById` (`queue.service.ts:255-293`), behind the **public** `GET /queue/public/:id` (`queue.controller.ts:181-183`), returns the full tenant row minus subscriptions, including `whatsappInstanceId`, `aiConfig`, `chatbotConfig` and `taxConfig`. |
| `Visit` | `metadata`, `formResponses`, `itinerary` (deprecated), `lineItems` | **`metadata` is used as a state store:** reminder dedupe (`visit.cron.ts:438-440`), no-show audit (`:776-785`), customer name and phone copies (`visit.service.ts:1371-1376`), menu/order selections (`:1794-1800`). Read-modify-write without locking means lost updates. The PII duplication defeats the privacy design (2.7). |
| `Location`/`Service`/`Staff` | `businessHours`, `exceptionDates`, `businessHoursOverride`, `weeklySchedule` | These are the **inputs to slot generation**, parsed with ad-hoc shape sniffing (array vs `{start,end,closed}`, `service.service.ts:1000-1044`) and no schema. Staff `weeklySchedule` is **not consulted by slot generation at all**, and neither is `BlockOff`. Slots can be offered when the assigned provider is off or the queue is blocked. |
| `Plan.limits` / `features` | | Sometimes stored as a string and sometimes as JSON. Both backend (`subscription.service.ts:103-105`) and frontend (`usePlan.ts:132`, `:187`) defensively `JSON.parse`. |
| `TenantKnowledgeChunk` | embeddings as JSON | Dead (1.4). |

### 2.6 `onDelete: Cascade` risks

- `Visit` cascades from `Customer`, `Location`, `Service` and `Tenant` (`schema.prisma:759,761,764,765`). `location.service.ts:483` deletes a location, with the comment "cascades services, visits, appointments, staff". **Deleting a branch wipes its visit history and analytics.**
- **Cascade chain on the archive path:**
  1. Archiving a service deletes its `ServiceFlow` (`service.service.ts:687-689`).
  2. `FlowStepTemplate` cascades from `ServiceFlow` (`schema.prisma:1007`).
  3. `VisitStep` cascades from `FlowStepTemplate` (`schema.prisma:1064`).
  4. Result: archiving a service hard-deletes every historical VisitStep for it, on a path the code calls "soft-delete / archive".
- `SuperAdminService.deleteTenant` is a bare `tenant.delete` (`super-admin.service.ts:247-250`), which cascades through 34 relations. There is no soft delete, export or grace period.

### 2.7 Tenant-scoping gaps (confirmed by reading)

| # | Gap | Evidence |
|---|---|---|
| 1 | **Unauthenticated, cross-tenant visit lookup by phone or email**, returning `accessToken` (the bearer for cancel, rate and form submit) and tenant name | `public-visit.controller.ts:295-315` calls `visit.service.ts:845-874` |
| 2 | **Unauthenticated payment completion.** `POST /tenant-payments/public/payment/:id/complete` with `method: 'CASH'` marks a payment `SUCCEEDED` without provider verification. `GET public/payment/:id` returns `paymentAccount` (connected-account and Paystack bank fields) and customer PII. | `tenant-payments.controller.ts:221-245`; `tenant-payments.service.ts:704-723`, `:744-753`, `:794-800` |
| 3 | **Socket rooms are unauthenticated.** `joinTenantRoom` and `joinQueueRoom` accept any ID. The tenant room receives every visit event and the **WhatsApp pairing QR code** (`whatsapp.service.ts:1355-1380`, `broadcastTenantUpdate(... qr ...)`). `subscribeToVisit` with a bare string skips token checks ("legacy"). Gateway CORS is `origin: true` with credentials. | `queue.gateway.ts:17-22`, `:67-85`, `:102-106`; `redis-io.adapter.ts:28-32` |
| 4 | **OTP bypass.** The public `POST /public-visit/join-multiple` body is an inline type, so `ValidationPipe` does not strip unknown keys. It is passed whole to `joinMultiple`, which honours `skipOtp`. | `public-visit.controller.ts:402-453`; `visit.service.ts:1488-1490` |
| 5 | **Cross-tenant booking.** The tenant is derived from the *first* service, and subsequent `bookings[].serviceId` are never checked against it. | `visit.service.ts:1443-1450`, `:1552-1556` |
| 6 | **`PATCH /visits/:id` can rewrite `tenantId`, `customerId`, `serviceId` and `currentState`.** `POST /visits` accepts foreign `customerId`/`serviceId`/`locationId` from another tenant. | `update-visit.dto.ts` (PartialType of CreateVisitDto); `visit.service.ts:73-92`, `:1230-1233`; `visit.controller.ts:27-35`, `:80-86` |
| 7 | **IDOR on queue token skip.** `skipVisit` has no tenant filter. | `queue.controller.ts:164-171` calls `queue.service.ts:603-605` and `visit.service.ts:2685-2688` |
| 8 | `markNoShow` treats `tenantId` as optional | `visit.service.ts:2835-2851` |
| 9 | The Prisma "tenant guard" only **warns**, and only on `extendedClient`. That client is used by 4 services (customer, location, policies, service, plus clinical notes). About 23 direct `prisma.customer`/`tx.customer` sites bypass it. | `prisma.service.ts:60-85` |

**The PII "vault" is inconsistent:**
- The extension encrypts only `Customer` and `Visit` (`prisma.service.ts:92-119`). Clinical notes and prescriptions go through `extendedClient` (`visit.service.ts:3497-3568`) but are **not** encrypted.
- Customers created by `joinQueue`, `joinMultiple` or the chatbot use the raw client and are stored in plaintext.
- Customers created via `CustomerService` are ciphertext. Every raw read of them returns ciphertext, and phone-equality dedupe never matches them **(inferred)**.
- Plaintext name and phone are also copied into `Visit.metadata` (`visit.service.ts:1371-1376`).

---

## 3. Runtime, Memory & Build Optimization

### 3.1 Why `tsc` needs more than 2 GB (inferred, not reproduced)

Ranked by likely contribution:

1. **`declaration: true` in an application** (`tsconfig.json`).
   - Declaration emit must serialise every inferred return type.
   - Services return un-annotated, deeply nested Prisma payload types. Examples: `findAll`'s 9-relation include (`visit.service.ts:735-750`), `findMultiplePublic`'s 6-level `select` (`:1106-1188`), `$transaction(async tx => …)` results.
   - Expanding `Prisma.VisitGetPayload<…>` for these shapes is the single largest memory multiplier. Apps don't need `.d.ts`.
2. **The Prisma client typings are large:** `node_modules/.prisma/client/index.d.ts` is **6.4 MB**, for 64 models and 71 JSON fields with a dense relation graph. They are loaded in full by every file that imports `PrismaService`, which is effectively all of them.
3. **`import { google } from 'googleapis'`** (`integrations/google/google.service.ts:10`) pulls the meta-package: **335 API surfaces, 209 MB on disk**. Only `google.calendar(` is used (`:147`). The type graph for all APIs is loaded.
4. **There is no `include` in `tsconfig.json`.** The program also includes `test/`, `scripts/`, `prisma/seed*.ts`, `scratch.ts` and `check_*.ts` (24 extra files, 3,639 lines). `tsconfig.build.json` narrows this for `nest build`, but `nest start --watch`, ESLint's `projectService` and editors use the wide program.
5. **Widespread `any`** (329 `as any`, 779 `: any`) plus large literal `where` objects typed `any` are cheap. The opposite case, contextual typing of large inline Prisma args inside 2–3k-line files, is expensive. Combined with `incremental: true` in watch mode, heap grows across rebuilds.
6. Heavy SDK typings: `stripe` 22, `@aws-sdk/client-sesv2`, `@google/genai`, `@sentry/*`, `ts-morph` as a dev dependency.

**Fix (S–M effort):**
- Set `declaration: false`.
- Add `"include": ["src"]` to the base tsconfig and give `test`/`scripts` their own config.
- Replace `googleapis` with `@googleapis/calendar`.
- Annotate return types on public god-service methods, using DTO/response types (also needed for section 4).
- Build with `nest build --builder swc` and run `tsc --noEmit` as a separate CI step.
- Consider Prisma's newer `prisma-client` generator with split output (UNVERIFIED for 7.8 in this repo).

### 3.2 ESLint debt sizing

- `eslint.config.mjs` uses `recommendedTypeChecked` with type-aware `projectService`, so it has the **same memory profile as `tsc`**.
- `no-explicit-any` is off. 13 type-safety rules are downgraded to `warn`, including `no-floating-promises`, `no-misused-promises`, all five `no-unsafe-*` rules and `require-await`.
- **There are zero `eslint-disable` comments** and one `@ts-expect-error` (`main.ts:58`). The team does not suppress warnings, it tolerates them.
- Each of the roughly 1,100 explicit `any` usages typically fans out into several `no-unsafe-member-access`/`assignment`/`call` warnings. The estimated warning count is in the **low thousands**. Errors are mostly `prettier/prettier` **(inferred; not run)**.
- **`no-floating-promises` at `warn` is a real bug class here.** Examples:
  - `processOutbox()` fire-and-forget (`outbox-processor.service.ts:64`, `:90`).
  - The `publishVisitUpdate` result ignored (`:196`).
  - `.then` chains in `jwt.strategy.ts:96-109`.
- Root `package.json` lint-staged runs `npm run lint --prefix backend` on every commit. That is a **whole-project, type-aware lint with `--fix`**, not a staged-files lint. It is slow, OOM-prone and mutates unrelated files.

### 3.3 Cold start & memory footprint

- **Eager boot:**
  - About 50 modules, all eagerly instantiated.
  - `PrismaService.$connect`.
  - **About 22 Redis connections** (3.4).
  - The `googleapis` require.
  - Sentry with **`profilesSampleRate: 1.0` and `tracesSampleRate: 1.0`** (`main.ts:31-36`), initialised *after* `NestFactory.create`. Express, http and pg auto-instrumentation therefore likely never hooks **(inferred)**.
  - `Sentry.setupExpressErrorHandler` (`main.ts:119`) never sees errors, because `AllExceptionsFilter` handles them first. Sentry is effectively blind to API errors **(inferred)**.
- **Startup jobs fire immediately:**
  - `OutboxProcessor` starts a 1 s poll loop on boot (`outbox-processor.service.ts:63-64`, `:157`).
  - `WhatsappService` calls Evolution and reconciles all tenants 5 s after boot (`whatsapp.service.ts:74-80`).
- **Memory ceilings:**
  - `backend/docker-compose.prod.yml:42-49` limits the container to **512 MB and 0.5 CPU**.
  - `ecosystem.config.js` restarts PM2 at **500 MB**.
  - Against that: 100% profiling, the heavy `findMany` payloads in analytics, records and inbox, and building with 4 GB.
  - A single `timeframe=all` analytics call for a mature tenant can push the process over 500 MB and cause a restart loop **(inferred)**.
- **Logging cost and exposure:**
  - The pino `req` serializer logs **full request bodies**, including passwords on `/auth/*` and OTPs (`app.module.ts:74-83`, `body: req.raw?.body || req.body`). No `redact` is configured anywhere.
  - The default level is `debug` (`:69`).
  - The routing transport is in-process (`pino-abstract-transport`, `config/log-routing.ts:97-140`). It does `JSON.stringify` on the main thread and writes each line to **2–3 append-only files with no rotation** (`system`, `http-traffic`, plus a service file). Evolution and WhatsApp lines go to both `evolution.log` and `whatsapp.log`.
  - This is CPU on the hot path, unbounded disk growth, and PII at rest.
- **Database writes on every request or error:**
  - `AllExceptionsFilter` writes a `SystemLog` row for **every exception, including 4xx** (`all-exceptions.filter.ts:75-84`).
  - `AuditInterceptor` writes an `AuditLog` row for **every non-GET request** (`audit.interceptor.ts:35-45`, `:113+`), including public endpoints and every inbound WhatsApp webhook POST.
  - A bot hammering 404s, or a webhook storm, becomes DB write amplification.
- **Request size:** `express.json({limit: '15mb'})` is global (`main.ts:38-46`), including unauthenticated public routes. Registering it before Nest's own parser means the 15 MB limit is likely the effective one **(inferred)**.

### 3.4 Redis connection count (per instance, inferred from code)

| Source | Connections |
|---|---|
| `RedisService` client + subscriber (`redis.service.ts:38-39`) | 2 |
| Socket.io adapter pub + sub (`redis-io.adapter.ts:10`, `:18`) | 2 |
| Ad-hoc `new Redis` in `NotificationOrchestratorService` (`notification-orchestrator.service.ts:93`), `MultiTenantEmailService` (`multi-tenant-email.service.ts:62`), `WhatsAppGatewayService` (`whatsapp-gateway.service.ts:43`) | 3 |
| BullMQ: 5 queues (`communication`, `whatsapp`, `queue_webhooks`, `queue_whatsapp`, `whatsapp-webhooks`), 1 producer connection each | 5 |
| BullMQ: 5 `@Processor` workers, about 2 connections each (client + blocking) | ~10 |
| **Total** | **≈22** (`cache-manager-redis-store` possibly +1) |

- **No `REDIS_PASSWORD`, `REDIS_URL` or TLS** is supported anywhere (grep), so Redis must run unauthenticated on the network.
- **`backend/docker-compose.prod.yml:54` runs Redis with `--maxmemory 128mb --maxmemory-policy allkeys-lru`.** BullMQ requires `noeviction`. Under memory pressure Redis will evict:
  - Job hashes.
  - Cron locks.
  - OTPs.
  - Booking idempotency keys.
  - **Token sequence counters** (`visit.service.ts:63-68`), which produces duplicate display tokens.

  The root `docker-compose.production.yml:34` has no maxmemory. Which compose file is live is UNVERIFIED.
- `RedisService.client` uses `enableOfflineQueue: false` with `maxRetriesPerRequest: 5` (`redis.service.ts:30-35`). During a reconnect, every `incr` for token generation throws, so walk-ins fail rather than queue.

### 3.5 Cron and worker contention, multi-instance duplication

- There are **29 `@Cron` handlers**. Only the **10 in `TasksService`** use `withDistributedLock` (`tasks.service.ts:31-70`). Even that lock:
  - Fails open when Redis errors (`:50-56`).
  - Is never released early; the TTL is the only release.
  - Has no fencing.
- **Unlocked crons, which run on every instance:**
  - All 8 in `VisitCron` (5 of them every minute).
  - 4 in `SubscriptionCron`.
  - `AppointmentReminderCron`.
  - `WhatsappService.handleCronSync`, which **creates and deletes Evolution instances** (`whatsapp.service.ts:86-265`).
  - `OutboxProcessor.recoverStuckEvents`.
  - `TenantService` midnight job.
  - `KeepAliveService`.
  - `AnalyticsDigestCron`.
- **Scaling to 2 instances therefore duplicates:** WhatsApp SLA alerts, step-delay messages, end-of-day "we missed you" messages, reminders, subscription transitions and Evolution recovery actions.
- **The step-delay notification fires only when `activeMins === rule.delayMinutes`** (`visit.cron.ts:158`). It is skipped if a tick slips, and duplicated by N instances otherwise.
- **Outbox delivery semantics:**
  - Claiming is safe (atomic `updateMany`).
  - `recoverStuckEvents` resets by **`createdAt`** rather than claim time (`outbox-processor.service.ts:100-102`), so a slow event can be re-processed and double-sent.
  - `FAILED` events are never retried.
  - Every instance polls the table every second even when idle.
- **Webhook and WhatsApp jobs** use `removeOnComplete: true` with no `removeOnFail`. Failed jobs accumulate in the 128 MB Redis, which compounds the eviction risk.

### 3.6 Hot-path latency

**1. Booking slot generation** (`ServiceService.getAvailableSlots`, `service.service.ts:927-1154`)
- **Algorithm:** O(slots × bookings), computed in memory. It is fine algorithmically.
- **Missing index:** the `Visit(serviceId, scheduledTime)` index does not exist (2.1).
- **No caching:** recomputed on every call, with nothing cached in Redis.
- **Ignored inputs:** `BlockOff` and staff `weeklySchedule` are not considered, and `providerId` (assigned staff) is ignored when counting capacity.
- **Month view:** `getAvailableDates` (`:1156-1237`) only checks business hours, not capacity. Fully-booked days show as available, and the frontend must call the slots endpoint per day to find out.
- **Called again inside the booking transaction** (2.4).

**2. Service-desk refresh**
- **Fat refetch on every event.** The desk loads `GET /visits?scope=today` (`frontend/src/pages/dashboard/service-desk.tsx:903`) and **invalidates the whole list on every tenant-room socket event** (`:1028-1036`). Each refetch:
  - runs `autoSweepStaleVisits` (**writes on a GET**, up to about 300 sequential UPDATEs plus outbox inserts, `visit.service.ts:527-534`, `:309-413`);
  - then a 7-branch `OR` query with 9 includes, at default limit 100.
- **Load multiplies.** With N desks per tenant and M events per minute, the load is N×M fat reads plus N×M sweeps.
- **Payloads are raw.** The socket payloads are raw outbox payloads with lowercase type names (`outbox-processor.service.ts:180-210`) and no delta. The frontend has no choice but to refetch.

**3. Public customer tracker (SSE)**
- **Per-visit updates never fire.** The SSE `updates$` filter compares `event.visitId` against the *access tokens* the client supplied (`public-visit.controller.ts:84-93`). **None of the 40 outbox writers put `accessToken` in the payload** (grep: 0). As a result:
  - Per-visit events never match.
  - Every event *without* a `visitId` matches **every SSE connection across all tenants** and triggers the N+1 `findMultiplePublic`.
- **The tracker therefore falls back to the 60 s poll** (`:98-104`), while generating thundering-herd load on broadcast events.

**4. Analytics aggregation** (`analytics.service.ts:15-1108`)
- **Hybrid approach:** a raw-SQL KPI rollup (`:258-314`) plus a **full in-memory pass over every visit in range** (`:124-198`), used for charts, heatmap, staff and service performance and an **unpaginated `customerReviews`** array (`:1056-1085`).
- **Query cost:** two scans of the same range, no caching, no materialised daily rollups.
- **CSV export** re-runs the whole thing (`:1110-1121`), and values are not escaped against formula injection.
- **`SuperAdminService.getPlatformAnalytics`** (`super-admin.service.ts:427-500+`):
  - Runs 9 sequential `count` calls with no `Promise.all` or `groupBy`.
  - Loads all subscriptions to compute MRR in JS, summing `plan.price` across currencies (ZAR, USD, GBP, INR) with no FX normalisation.

**5. Every authenticated request**
- In `JwtStrategy.validate` (`auth/jwt.strategy.ts:31-140`):
  - 2 Redis GETs (jti and user blocklist).
  - 1 `user.findUnique`.
  - For STAFF, an additional `staff.findFirst` with services.
  - A fire-and-forget session touch.
- `TenantContextMiddleware` adds another Redis or DB hit for subdomain requests whose result is unused (1.4).
- That is about 3–5 I/O operations of auth overhead before the handler runs.
- **A hardcoded fallback JWT secret** is used if `JWT_SECRET` is missing (`jwt.strategy.ts:26-27`).

---

## 4. API Contract & Frontend Ergonomics Audit

### 4.1 DTO consistency and validation

- **197 `@Body()` parameters.** Only **44** are typed as `*Dto` classes. **153 (78%)** are inline object types, `any` or `Record` (multi-line grep):
  - `super-admin.controller.ts`: 23.
  - `visit.controller.ts`: 13.
  - `whatsapp.controller.ts`: 12.
  - `tenant-payments.controller.ts`: 11.
  - `auth.controller.ts`: 11.
  - `public-visit.controller.ts`: 10.
- For those 153, `ValidationPipe({whitelist, forbidNonWhitelisted})` (`main.ts:111-113`) does **nothing**: no type checks, no stripping, and unknown keys pass through (see the `skipOtp` exploit in 2.7).
- **Query params are untyped strings,** parsed by hand (`visit.controller.ts:37-71` then `visit.service.ts:718-726`). There is no `ParseIntPipe` and no upper bound on `limit`.
- **Business logic lives in controllers.** `public-visit.controller.ts` (745 lines) and `communication.controller.ts` (687 lines) each have 17 direct `this.prisma.*` calls, including idempotency, payment linking and pending-payment abandonment logic. `auth.controller.ts` is 1,026 lines.
- **Response DTOs: none.** Endpoints return raw Prisma entities with whatever `include` the service chose, so the frontend's shapes are dictated by persistence. Examples:
  - `findOne` attaches ad-hoc `steps` and `notificationLogs` properties (`visit.service.ts:789-797`).
  - `findMultiplePublic` appends `position` and `estimatedWaitTime`.

### 4.2 Pagination, filtering, envelopes, versioning

- **Pagination has three styles:**
  - Offset `page`/`limit` returning `{data, meta}` (`visit.service.ts:754-762`).
  - `limit`/`offset` (`tenant-payments.service.ts:1487-1500`).
  - Cursor with `nextCursor` (`customer.service.ts:23-44`).
  - **Everything else returns bare arrays** with no bound, for example `/queue`, `/service`, `/location`, `/users`, the inbox (`take: 100` hardcoded) and analytics reviews.
- **Error envelope:** `AllExceptionsFilter` (`all-exceptions.filter.ts:51-56`) returns `{statusCode, timestamp, path, message}`.
  - There is **no machine-readable `code`**, so the frontend must string-match messages such as `'QUEUE_FULL'`, `` `QUEUE_BLOCKED:${reason}` `` and `'OTP is required'` (`visit.service.ts:1265`, `:1275`, `:1286`, `:1508`).
  - For non-HTTP errors **the raw `exception.message` is returned with a 500** (`:44-46`), leaking Prisma internals. 29 `throw new Error(...)` sites produce 500s for user errors, for example `staffWalkIn` "No open queue found" (`visit.service.ts:141-143`).
  - Prisma P2002 and P2025 are not mapped to 409 or 404.
- **Versioning:** none. There is no `setGlobalPrefix`, no `enableVersioning`, and routes live at the root (`main.ts`). A frontend redesign cannot run old and new contracts side by side.
- **`shared/` types are not used by the backend.**
  - Zero imports of the shared package in `backend/src`, despite the dependency in `package.json`.
  - They have already drifted: `Role` lacks `STAFF` and lists `MANAGER` twice (`shared/types.ts:15`); `VisitState` lacks `PENDING_PAYMENT` (`:51-65`, versus `schema.prisma` enum `VisitState`).
  - The frontend imports shared types in only 3 files and still has **471 `AnyFixMe`**.

### 4.3 Over-fetching, verified in `frontend/src/hooks/usePlan.ts`

- **`usePlan()` issues 6 queries on mount** (`usePlan.ts:77-112`): `/billing/subscriptions/current`, `/queue`, `/visits`, `/location`, `/service` and `/users`. It is used in 16 components.
- **`/visits` with no scope** runs `findAll` with default limit 100 and the **9-relation include** (`visit.service.ts:735-750`). It downloads up to 100 full visits, including clinical notes and prescriptions, to compute a count the backend already returns as `liveUsage.tokensToday` (`subscription.service.ts:57-75`).
- **Counts are computed client-side**: queues, locations, services and members are counted in the browser, with frozen-quota filters and limit-key aliasing (`maxStaff` vs `maxMembers`, `maxTokens` vs `dailyTicketCap` vs `maxVisits`, `usePlan.ts:136-178`). The backend has `GET /billing/workspace/usage` (`billing.controller.ts:66`) but the hook ignores it.
- **Limit semantics are duplicated** on both sides (`subscription.service.ts:103-118` vs `usePlan.ts:136-184`).

### 4.4 Missing aggregate / BFF endpoints

1. **`GET /me/bootstrap`**: user, tenant, plan, limits, usage, feature flags and locations in one call. This replaces `usePlan`'s 6 queries plus `/tenant/me`.
2. **`GET /service-desk/board?locationId&date`**: a slim projection of today's visits (no clinical notes or payments), grouped by queue, with a version or sequence number so socket deltas can be applied.
3. **`GET /services/:id/availability?from&to`**: per-date capacity plus slots, so the month calendar needs one request.
4. **`GET /inbox`**: location filtering in SQL (join on `Customer.phone` normalised and indexed) instead of loading the tenant's history.
5. **`GET /analytics/summary`** backed by a daily rollup table, with `/analytics/reviews` paginated separately.

### 4.5 WebSocket event shape

- **Event names:** `type.toLowerCase()` of outbox types (`outbox-processor.service.ts:180-210`), so `visit_created`, `visit_called` and so on. Payloads are the raw outbox JSON (`{visitId, queueId, tenantId, displayId?, reason?}`). There is no schema, no version and no sequence number.
- **Parallel event path:** other emitters bypass the outbox and emit directly: `whatsapp.service.ts` (18 sites), `messages.service.ts` (4), `tenant-payments.service.ts` (4), `queue.service.ts` (2), `block-off.service.ts` (2) and `appointment.service.ts` (1). They mix casing, for example `NEW_INBOX_MESSAGE` vs `queue_status_changed`.
- **Same event, three times:** every visit event is sent to the queue room, the visit room *and* the tenant room. A desk subscribed to both tenant and queue rooms receives duplicates.
- **Contract drift:** the frontend subscribes to 5 event names nobody emits (1.4).
- **Security:** no auth on joins and `sanitizePayload` unused (2.7 #3).

---

## 5. Backend Over-Engineering vs Under-Engineering

| Over-engineered (complexity without payoff) | Under-engineered (missing where it matters) |
|---|---|
| A PII-vault Prisma extension (`prisma.service.ts:56-162`) used by about 4 services. It covers 2 models, is bypassed by about 23 raw customer sites, and leaves clinical notes unencrypted. | No per-tenant DB isolation primitive. Scoping is hand-written per query, with 9 confirmed gaps (2.7). |
| `log-routing.ts` multi-file log router with a 27-entry context-to-file map (`config/log-routing.ts:10-38`). | No log redaction or rotation. Passwords and OTPs go to disk (`app.module.ts:74-83`). |
| Copilot "HYBRID_BM25_PGVECTOR" retrieval label over a `$queryRawUnsafe` keyword search, with dead embedding columns (`analytics.tools.ts:242-268`, `schema.prisma:1600-1617`). | No index for the booking hot path (`Visit.serviceId`), and no unique on customer contact (`schema.prisma:513`, `:771-779`). |
| Super-admin runtime kill switches (`super-admin.service.ts:18-38`) that nothing enforces. | No distributed lock on 19 of 29 crons. Redis eviction is set to `allkeys-lru` under BullMQ (`docker-compose.prod.yml:54`). |
| `QueueGateway.sanitizePayload` recursive PII scrubber (`queue.gateway.ts:34-52`), never called. | No socket authentication (`queue.gateway.ts:67-85`). |
| Infinite-loop and circular-flow guards in the SEF engine (`visit-step.service.ts:1221-1244`). | Step completion and next-step evaluation are not atomic (`:1125` vs `:1137`). |
| A "Zero-Latency Event Streaming" Redis wake-up channel for the outbox (`visit.service.ts:1851-1854`, `outbox-processor.service.ts:66-92`) on top of a 1 s poll. | SSE filter compares the wrong identifier, so per-visit pushes never fire (`public-visit.controller.ts:84-93`). |
| Three payment-sweep implementations with Stripe/Paystack reconciliation in one of them (`tasks.service.ts:253+`). | The unreconciled 5-minute sweep wins the race (`visit.cron.ts:634-697`). There is an unauthenticated "complete payment" endpoint (`tenant-payments.controller.ts:226-245`). |
| `generateNextToken` per-location, per-prefix, per-local-day Redis sequences (`visit.service.ts:56-70`). | Tokens issued inside a DB transaction are not rolled back. Counters are evictable under LRU. |
| Analytics' 1,095-line bespoke in-memory chart engine (`analytics.service.ts`). | No rollup tables, no caching, no pagination of reviews. |
| An SMS module with a provider-shaped interface (`sms/sms.service.ts`). | It returns `success: true` for messages never sent. |

---

## 6. Prioritized Backend Refactor & Optimization Plan

Effort: **S** ≤ 2 days, **M** ≤ 1 week, **L** 2–3 weeks, **XL** more than a month (one senior engineer).

### 6.A MUST precede the frontend upgrade or redesign

These either change the request or response contract the new UI will be built on, or will invalidate UI work if done later.

| # | Item | Why it blocks the frontend | Effort |
|---|---|---|---|
| F1 | **Close contract-level security holes.**<br>• Remove the public `complete` and `getPayment` endpoints, or require a signed checkout token.<br>• Scope `by-phone`/`lookup` to tenant plus OTP.<br>• Authenticate socket handshakes (JWT, or visit `accessToken` for customer rooms) and enforce room membership.<br>• Drop the string form of `subscribeToVisit`.<br>• Make `skipOtp` server-only.<br>• Validate the tenant of every booking.<br>• Make `PATCH /visits` use a narrow DTO.<br>• Add a tenant filter to `skipVisit`/`markNoShow`. | Each fix changes request shapes, auth flows or socket handshakes the new UI must implement. | M |
| F2 | **API contract layer.**<br>• Class DTOs for all 153 untyped bodies.<br>• Query DTOs with bounded `limit`.<br>• Response DTOs/serialisers. Stop returning raw Prisma includes, and stop sending clinical notes or prescriptions on list endpoints.<br>• Unified error envelope `{code, message, details}` with Prisma error mapping.<br>• One pagination standard (cursor for lists).<br>• `/v1` prefix. | The redesign should code against stable, typed shapes, not persistence models. | L |
| F3 | **Generate `shared/` types from the API**, via OpenAPI from Nest Swagger plus codegen, or Zod schemas shared both ways. Delete the hand-maintained `shared/types.ts`. | Removes the 471 `AnyFixMe` root cause and enum drift. | M |
| F4 | **Real-time contract v1.**<br>• Typed event catalogue with stable names.<br>• Per-entity delta payloads with `seq`.<br>• Route all emits through the outbox.<br>• Emit to one room per audience.<br>• Fix the SSE filter (put `accessToken` in the payload or filter by `visitId`, and scope broadcasts by `queueId`).<br>• Remove dead event names. | The service desk and tracker redesign depend on incremental updates instead of refetch-everything. | M |
| F5 | **Remove writes from GET paths** (`autoSweepStaleVisits` in `findAll`, `autoSweepAbandonedPayments` in `listPayments`). Move them into a single locked job. | GET latency and idempotency are prerequisites for any client cache strategy (React Query staleness, prefetch). | S |
| F6 | **BFF endpoints:** `/me/bootstrap`, `/service-desk/board`, `/services/:id/availability`, inbox with SQL filtering (4.4). | The new UI should be designed around these, not around 6-query hooks. | M |
| F7 | **Single visit state machine**: one `VisitLifecycleService` with an explicit transition table. Every caller goes through it (controllers, crons, chatbot, payments, SEF), and side effects are emitted only via the outbox. | UI states and buttons must map 1:1 to server transitions. Today 14 files write state directly. | L |

### 6.B Can run in parallel with the frontend work

| # | Item | Effort |
|---|---|---|
| P1 | **Consolidate crons.**<br>• One owner per process (no-show, reminders, SLA, expiry, CSAT, payment sweep).<br>• Migrate to BullMQ repeatable jobs, which run once cluster-wide, or wrap all of them in a fenced lock that fails closed.<br>• Fix the `SENT_24H`/`24h` token mismatch.<br>• Fix the `queue_status_changed` type.<br>• Make step-delay `>=` with a sent flag. | M |
| P2 | **Redis hygiene.**<br>• One connection factory with password/TLS/URL support.<br>• Reuse the clients in the email, orchestrator and gateway services.<br>• `noeviction` on the BullMQ instance; split the cache onto a separate DB or instance if LRU is wanted.<br>• `removeOnFail` limits. | S |
| P3 | **Indexes and constraints.**<br>• `Visit(serviceId, scheduledTime)`.<br>• `Visit(queueId, currentState, createdAt)`.<br>• `Visit(tenantId, displayId)`.<br>• `Customer(tenantId, phoneE164)` unique plus `(tenantId, email)`.<br>• Partial `OutboxEvent(status, createdAt) WHERE status='PENDING'`.<br>• `Tenant(whatsappInstanceId)` unique.<br>• Normalise phone to E.164 at write time and drop the `contains` lookups. | S–M |
| P4 | **Booking transaction rewrite.**<br>• Validate slots inside the transaction, using `tx`.<br>• Lock per `(serviceId, slotStart)` with an advisory lock or an exclusion constraint instead of a whole-Service `FOR UPDATE`.<br>• Move `checkLimit` out (pre-check plus counter) and stop calling `getSubscription` per booking.<br>• Issue the display token after commit.<br>• Unify the overlap algorithm with `getAvailableSlots`, including Appointments, BlockOff and staff schedules. | M |
| P5 | **Analytics.** Daily rollup table (per tenant, location, service, day) maintained by the outbox or a nightly job, SQL `GROUP BY` for charts, paginated reviews, Redis cache keyed by tenant/range. Fix super-admin MRR currency mixing. | L |
| P6 | **Build and toolchain.**<br>• `declaration: false`.<br>• `include: ["src"]`.<br>• `@googleapis/calendar`.<br>• SWC builder plus separate `tsc --noEmit`.<br>• Annotate service return types.<br>• Lint only staged files in lint-staged and drop `--fix` from CI.<br>• Make backend tests blocking in CI.<br>• Run `prisma migrate deploy` (not `db push`) in CI.<br>• Bring `content_tsv` into the schema via `Unsupported`. | M |
| P7 | **Observability.**<br>• pino `redact` for body, password, otp, token, authorization.<br>• Stop logging bodies at info.<br>• Worker-thread transport or stdout plus external rotation.<br>• Initialise Sentry before app import with sampling of 0.1 or less.<br>• Map exceptions to Sentry.<br>• Log 4xx to stdout only.<br>• Make `AuditLog` writes opt-in via `@Audit()`. | S |
| P8 | **Schema safety.**<br>• Replace `Cascade` on Visit←Service/Location/Customer and VisitStep←FlowStepTemplate with `Restrict` plus soft delete.<br>• Make tenant deletion a staged job with export.<br>• Version flows instead of deleting them. | M |
| P9 | **Decompose god services** (after F7):<br>• VisitService → `VisitIntake`, `VisitQuery`, `VisitLifecycle`, `PublicVisit`, `ClinicalRecords`.<br>• WhatsappService → `EvolutionInstanceManager`, `InboundWebhookRouter`, `OutboundSender` (one provider abstraction), `Chatbot` (DI-managed).<br>• Move copilot super-admin stats into super-admin.<br>• Replace cross-module calls with domain events to remove the `forwardRef` web. | XL |
| P10 | **PII strategy.** Either remove the partial encryption extension or apply it uniformly (all Customer, Visit, ClinicalNote and Prescription paths, with a deterministic hash column for lookup). Stop copying name and phone into `Visit.metadata`. | L |
| P11 | **Dead code removal.**<br>• Wire up or delete `InvitationModule` and `UsageModule`.<br>• Delete the SMS stub, or make it return `success:false` and remove it from the fallback chains.<br>• Delete `CacheModule`, the unused tenant middleware, kill switches (or persist and enforce them), dead embedding columns, and the 27 root scripts (move needed ones into `scripts/`). | S |
| P12 | **Tests.** Contract tests for F2 DTOs. Unit tests for the state machine (F7), slot generation, `checkLimit`, the outbox and payment webhooks. An e2e harness using production `ValidationPipe` settings and Testcontainers. | L |

---

## 7. Calibrated Backend Engineering Score: **3.5 / 10**

**Why not 5–6 ("works, with velocity debt")?** The defects are not just debt; several are structural correctness and isolation failures on core flows:

- **Payments and tenant isolation:**
  - Payment completion is unauthenticated.
  - Cross-tenant phone lookup returns bearer tokens.
  - Socket rooms are unauthenticated and broadcast the WhatsApp pairing QR.
  - An OTP bypass via unvalidated body keys.
  - Tenant rewrite via `PATCH`.
- **Business processes are implemented 2–4 times and contradict each other**: double reminders, unreconciled payment cancellation, SLA events dropped as "unknown type".
- **The platform cannot be safely run on more than one instance**: 19 unlocked crons, and BullMQ on an LRU-evicting Redis.
- **The GET paths that the UI polls most perform writes and fat reads,** and the customer tracker's push channel is broken.

**Why not 2 ("broken")?** The system clearly runs single-instance in production and gets the hard parts conceptually right in places:

- A transactional outbox with atomic claim.
- A distributed-lock helper (applied to 10 jobs).
- Booking idempotency keys.
- A pessimistic lock on booking.
- Timezone-aware day boundaries in the newer code.
- A parameterised SQL KPI rollup.
- A Redis socket adapter.
- Global validation configured correctly, even if bypassed.

These are the building blocks of a 6–7 system, but they are applied inconsistently.

**Velocity signal:** about 96 commits since 2026-11-01, near-zero enforced tests, a build that needs 4 GB, and roughly 1,100 `any`s. Change is fast but unguarded, and every new feature has added another parallel path rather than extending one.

---

## Audit Coverage

**Read in full or in substantial chunks:**
- `backend/src/app.module.ts` (all)
- `backend/src/main.ts` (all)
- `backend/src/prisma/prisma.service.ts`, `prisma.module.ts` (all)
- `backend/src/redis/redis.service.ts`, `redis.module.ts`, `redis-io.adapter.ts` (all)
- `backend/src/common/filters/all-exceptions.filter.ts` (all), `common/pipes/validation.pipes.ts` (1–30)
- `backend/src/visit/visit.service.ts`: 1–1238, 1416–1870, 2835–2925, method index for the rest
- `backend/src/visit/visit.cron.ts` (all 842 lines)
- `backend/src/visit/public-visit.controller.ts`: 1–116, 290–460
- `backend/src/visit/visit.controller.ts`: 1–100
- `backend/src/visit/dto/create-visit.dto.ts`, `update-visit.dto.ts`
- `backend/src/service/service.service.ts`: 927–1237, 616–744 (scan), 680–700
- `backend/src/analytics/analytics.service.ts`: 1–400, 1050–1183, loop scan of 400–1110; `analytics.controller.ts` (all)
- `backend/src/visit-step/visit-step.service.ts`: 1120–1320, scan of 1320–1570
- `backend/src/tasks/tasks.service.ts`: 1–120, 200–300, cron headers; `tasks/outbox-processor.service.ts` (all); `tasks/tasks.module.ts` (20–40)
- `backend/src/queue/queue.gateway.ts` (all); `queue/queue.service.ts` (method index, 255–300, 595–606); `queue/queue.controller.ts` (150–183)
- `backend/src/whatsapp/whatsapp.service.ts`: 1–130, 130–265 (scan), 1319–1400; `whatsapp/whatsapp.chatbot.ts` 1–120; `whatsapp/whatsapp-gateway.service.ts` 35–75
- `backend/src/tenant-payments/tenant-payments.service.ts`: 700–800, 1409–1510; `tenant-payments.controller.ts`: 205–250, 310–330
- `backend/src/subscription/subscription.service.ts`: 20–120
- `backend/src/messages/messages.service.ts`: 105–245
- `backend/src/super-admin/super-admin.service.ts`: 18–42, 247–251, 427–520
- `backend/src/copilot/copilot.service.ts`: 667–760 plus loop scan; `copilot/tools/analytics.tools.ts`: 39–44, 220–300
- `backend/src/auth/jwt.strategy.ts`: 1–140
- `backend/src/tenant/middlewares/tenant-context/tenant-context.middleware.ts` (all); `tenant/tenant.service.ts` 58–75
- `backend/src/audit/audit.interceptor.ts`: 1–120
- `backend/src/appointment/appointment-reminder.cron.ts` (all)
- `backend/src/notifications/notification-orchestrator.service.ts` 85–105; `notifications/whatsapp.processor.ts`; `communication/communication.processor.ts`
- `backend/src/email/multi-tenant-email.service.ts` 55–75
- `backend/src/sms/*` (all); `usage/usage.module.ts`; `health/health.module.ts`, `health.controller.ts`, `keep-alive.service.ts` (1–60)
- `backend/src/invitation/invitation.controller.ts` (route decorators)
- `backend/src/customer/customer.service.ts` 20–60
- `backend/src/location/location.service.ts` 470–490
- `backend/src/config/log-routing.ts` (all)
- `backend/prisma/schema.prisma`: models Tenant (JSON fields), Customer, Visit, VisitStep, OutboxEvent, TenantKnowledgeChunk, FlowStepTemplate (relations), Service, Appointment, Message, BookingPayment, NotificationLog, Queue, Subscription, AuditLog (indexes/JSON/cascades); enums Role, VisitState
- `backend/prisma/migrations/20261123000000_add_copilot_communications_pwa/migration.sql` (grep lines 83, 179); migrations directory listing
- `backend/package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `eslint.config.mjs`, `prisma.config.ts`, `ecosystem.config.js`, `docker-compose.prod.yml`, `Dockerfile` (grep)
- `backend/test/*` (sizes, `jest-e2e.json`, `visit.e2e-spec.ts` 1–40)
- `docker-compose.production.yml` (25–40, grep), root `package.json`, `.husky/pre-commit`, `.github/workflows/ci.yml` and `test.yml` (grep)
- `shared/index.ts`, `shared/types.ts` (1–80), `shared/package.json`
- `frontend/src/hooks/usePlan.ts` (all); `frontend/src/pages/dashboard/service-desk.tsx` (grep of fetch, socket and invalidate lines only)

**Measured via read-only commands:** line counts, method counts, `forwardRef` counts, `@Cron` inventory, Redis client and BullMQ queue/processor inventory, `@Body` typing breakdown, `findMany`-without-`take` and await-in-loop heuristics, `any`/eslint-disable counts, schema index, JSON and cascade counts, Prisma client `.d.ts` size, `googleapis` size, socket event emitter and listener cross-reference, git commit counts.

## UNVERIFIED

- **`tsc` OOM root cause.** Inferred from config and type-size evidence; not reproduced.
- **ESLint warning and error totals.** Estimated, not run.
- **Exact Redis connection count at runtime**, including BullMQ connection sharing in `@nestjs/bullmq` 11 and whether `cache-manager-redis-store` 3 connects under `cache-manager` 7.
- **Which deployment manifest is live.** `backend/docker-compose.prod.yml` (512 MB, LRU Redis) vs root `docker-compose.production.yml`, plus PM2. Replica count in production is also unknown.
- **Body-parser ordering**, and therefore whether 15 MB or Nest's default limit is effective.
- **Sentry auto-instrumentation** being inactive due to init order, and Sentry not receiving filtered exceptions.
- **Pool starvation** under concurrent `joinMultiple`. Inferred from connection usage inside interactive transactions; not load-tested.
- **Ciphertext/plaintext mixing in `Customer`.** Inferred from code paths; production data not inspected.
- **Transaction abort behaviour** of `.catch(() => {})` inside interactive transactions (Postgres semantics inferred).
- **Prisma 7.8 support** for the `prisma-client-js` generator and the recommended split-output generator.
- **Parts not read:**
  - `whatsapp.service.ts` 265–1319 and 1400–3330 (beyond greps).
  - `whatsapp.chatbot.ts` 120–2152.
  - `tenant-payments.service.ts` 1–700, 800–1409, 1510–2207 (webhook signature handling included).
  - `visit.service.ts` 1870–2835 and 2925–3581.
  - `visit-step.service.ts` 1–1120 and 1570–1828.
  - `users.service.ts`, `auth.controller.ts`, `auth.service.ts`.
  - `communication.service.ts`, `visit-notification.service.ts` (beyond method index and cited lines), `multi-tenant-email.service.ts` (beyond 55–75).
  - `subscription.cron.ts`, `super-admin.controller.ts`, `billing/*`, `payments/*` (Ozow provider), `webhooks/*`, `integrations/google/google.service.ts` (beyond imports).
  - `industry-templates.ts`, `service-flow/*`, `onboarding/*`, `copilot/drafts/*`.
  - All 11 unit spec bodies, and all e2e bodies except the first 40 lines of `visit.e2e-spec.ts`.
- **WebSocket exception and interceptor behaviour.** Whether `AllExceptionsFilter`/`AuditInterceptor` (HTTP-context code) execute and crash in the gateway context.
