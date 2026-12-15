# Wave 6A: Launch Blockers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close every P0 from the 2026-12-15 audit, plus the security P1s in the same bug classes, in four reviewable commits on branch `wave-6`.

**Architecture:** Four bug classes, one commit each:
- **6A.1 database safety.** Every query inside a transaction runs on `tx`. Follow-on work runs after commit. Transactions have explicit time bounds. Pool and lock errors become clean 503s.
- **6A.2 booking flow.** A taken slot returns 409. The wizard never retries by itself. The real client IP reaches the rate limiter.
- **6A.3 branch isolation.** Every by-ID route checks branch ownership. Customer and team reads are scoped. An invite never creates a business.
- **6A.4 noise and routing.** Fixes for slot-object rendering, a wrong API path, 401 spam, and the `/t/<sub>` redirect.

**Tech Stack:** NestJS 11, Prisma 7 with `@prisma/adapter-pg` (pg `Pool`), PostgreSQL 16, Redis, Next.js 16 Pages Router, Jest (backend), Playwright unit runner (frontend `tests/unit/*.spec.ts`).

**Spec:** the source documents are:
- `docs/qmova-e2e-audit-2026-12-15/QMOVA_PRODUCT_EVALUATION.md`
- `docs/qmova-e2e-audit-2026-12-15/customer-stress.md`
- `docs/qmova-e2e-audit-2026-12-15/tenant-admin.md`
- `docs/qmova-e2e-audit-2026-12-15/e2e-6step.md`
- The senior engineer's Wave 6A brief, as amended in "Validation of the brief" below.

## Global Constraints

- Branch `wave-6` from `wave-5`. No `git push`, no `scripts/deploy.sh`, no production server or infrastructure commands.
- Never `prisma db push`. Schema or data changes go through `npx prisma migrate dev --name <name>`, and the SQL is committed.
- Never `--no-verify`. Fix any pre-existing lint blocker in a separate commit.
- Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01WmQocr49wsBLmNas8GUMfX
  ```
- Test data uses `@example.com` addresses only. Never complete a Stripe or Paystack payment: the local keys are live.
- Do not run `./start-local.sh`; the machine is short on memory. The only containers to start are `docker start yq_postgres yq_redis`, for the concurrency spec. Stop them when the wave ends.
- The concurrency spec uses a throwaway database `yq_concurrency_test`. It never touches the dev database `yq_queue`.
- After `npm run build` in `frontend`, restore `public/sw.js` and `public/sw.js.map` with `git checkout`.
- Do not run prettier on whole files.

## Validation of the brief (what changed and why)

| Brief item | Verdict | Evidence in code / correction |
|---|---|---|
| 6A.1.1 pass `tx` everywhere | **Valid, incomplete** | There are three different faults. **Pool starvation:** helpers on the root client run inside the booking transaction: `visit-intake.service.ts` 623 `generateNextToken`, 730 `getAvailableSlots`, 767 `assertWalkInBeforeClose`, 778 and 284/974 `checkLimit`. **Self-deadlock:** `visit-lifecycle.service.ts` 142 (`startService`) and 558 (`advanceTurn`) call `activateFirstPendingStep`, which writes the visit row that the transaction has locked, on the root client. Passing `tx` there is wrong: `activateStep` sends notifications and opens its own `$transaction` through `logEvent`, so activation must run **after commit**. **Missing bounds:** Prisma's defaults (maxWait 2 s, timeout 5 s) make 50 concurrent bookings fail even with `tx` threaded through. Transactions need explicit bounds, a `lock_timeout`, and a shorter locked section. |
| 6A.1.2 map Prisma errors | **Mostly done already** | `common/filters/all-exceptions.filter.ts` already maps P2002, P2003, P2025 and P2034 to 409, and hides 5xx text in production. The real gap is pool and transaction timeouts (P2024, P2028, "Transaction already closed"): these should return 503 with Retry-After, not 500. |
| 6A.1.3 `DB_POOL_MAX` 30 | **Valid, with a budget** | `rolling-deploy` recreates replicas in place, so at most 2 run at once. Evolution shares the same Postgres through its own Prisma pool (about 2×vCPU+1). The budget is 2×30 + about 9 + backup and migration (about 3) + 3 reserved ≈ 75, under the default `max_connections` of 100. Add `connectionTimeoutMillis` so requests fail fast instead of hanging. Pool size is headroom, not the fix. |
| 6A.1.4 ORDER FK | **Valid, plus one** | Line 614 lets the `'CUSTOMER'` value into `Visit.operatorId`, which is a foreign key. Line 598 also writes `'CUSTOMER'` into `VisitStep.assignedStaffId`. That column has no foreign key, so the bad data is stored silently. |
| 6A.1.5 outbox types | **Valid, too narrow** | `logEvent` (`visit-step.service.ts:1698-1730`) writes every raw `StepEventType` as an outbox type: 13 values, none of them handled. Handle the whole enum and `PAYMENT_RECORDED`, and add a static test so a new type can never be dropped silently again. The ~22 s lag is most likely the 5 s start deadlock plus the dropped broadcasts; re-measure after the fix. |
| 6A.1.6 50-booking test | **Valid, needs real DB design** | Jest unit mocks cannot show pool behaviour. Use a real-Postgres e2e spec with the pool forced to 5 so that any nested connection grab fails deterministically. Add a static check that no transaction body uses the root client. |
| 6A.2.1 409 for taken slot | **Valid, with nuance** | The 400 comes from the pre-check `availableSlots.some(s => s.time === requested && s.available)` (737-743), which treats "not a slot", "past" and "full" the same. Split them: not a slot gives 400, past gives 400, blocked or full gives 409 `SLOT_TAKEN`. `claimSlot` stays the authority under the lock and uses the same code. |
| 6A.2.2 wizard loop | **Valid** | The effect on `[step, otpSent, loading]` (816-823) fires again every time `loading` goes false while on step 5. Fix: fire once per entry to step 5, and give a manual "Try again" after any error. |
| 6A.2.3 SSR IP + trust proxy | **Valid, reframed** | Production publishes only Caddy on 80/443, so the XFF spoof the audit found is reachable only locally. The real production bug is that server-side rendering calls the backend directly, so every visitor shares the frontend container's single rate-limit bucket. Fix: forward the client IP from SSR, and set `trust proxy` to `loopback, linklocal, uniquelocal` instead of `1` so that public addresses can never inject an IP. Per-tenant buckets are not needed once the tracker is the client IP. |
| 6A.3.1 visit-by-ID scope | **Valid, broader** | `visit.controller.ts` has **20** `:id` handlers and `POST validate`, all with no branch check. `queue.controller.ts` has **7** `:id` routes with no scope (call-next, pause and others), the same bug class. Both are covered here. |
| 6A.3.2 `/users`, `/customers` | **Valid, cannot be a blanket 403** | `usePlan.ts:103` calls `GET /users` for every role. My-Desk's `CustomerHistoryWidget` (STAFF) reads `/customer/:id` and `/customer/:id/visits`. The fix narrows what is returned and which fields are included; it does not block the routes. |
| 6A.3.3 invite orphan | **Valid, root cause differs** | `verifySignup` calls `registerUser`, which always creates "My Company" (`auth.service.ts:402-409`). The user is moved later. In addition, `/join` calls `POST /workspace/join`, which **does not exist** (it 404s every time). |
| 6A.4.1-3 | **Valid** | Confirmed: `CreateAppointmentModal.tsx:536` maps `slot: string`; `usePlan.ts:84` uses `/visit`; `AuthContext.tsx:40` calls `/auth/me` on every route; `TrackingProvider.tsx:28` posts `/audit/log` unconditionally. |
| 6A.4.4 checkin `/t/` | **Valid, wrong diagnosis** | Line 34 already checks `resolvedUrl.startsWith('/t/')`. That check never matches, because middleware has already rewritten the URL to `/_tenant/<sub>/checkin`. Middleware must pass the portal base to SSR in a header. |

Deferred to 6B, because they are not P0 and are in other bug classes: timezones, invoice tax default (IN 18%), check-in button, Called state, My-Desk payments, Redis-backed throttler storage across replicas.

## Review Focus

1. **Multi-service cart with one appointment taken.** The whole cart must roll back with 409 and leave no partial visits. Test C6, Task 6.
2. **`Idempotency-Key` reused after a 409.** It must return 409 again: never another customer's success, never a 5xx. Test C7, Task 6.
3. **OTP consumed only after commit.** A booking that fails must leave the customer's OTP usable for the retry. Test in Task 2.
4. **Customers seen across branches.** A customer with visits in both branches is visible to both managers, but each sees only their own branch's visits. A customer with no visits stays visible tenant-wide. Tests in Task 10.
5. **Client-supplied spoof headers.** An incoming `x-qmova-portal-base` is stripped by middleware. XFF from a public address is ignored by the backend. Tests in Tasks 8 and 15.

---

### Task 0: Branch and docs

**Files:** commit the existing untracked `docs/qmova-e2e-audit-2026-12-15/` and this plan.

- [ ] **Step 1:** `git switch -c wave-6 wave-5`. Expected: `Switched to a new branch 'wave-6'`.
- [ ] **Step 2:** `git add docs/qmova-e2e-audit-2026-12-15 docs/superpowers/plans/2026-12-15-wave-6a-launch-blockers.md && git commit -m "docs(audit): add the 2026-12-15 end-to-end audit and the Wave 6A plan"` (with trailers).

---

## Commit 6A.1: transaction and concurrency safety

### Task 1: Real-database concurrency harness (failing first)

**Files:**
- Create: `backend/test/support/concurrency-fixtures.ts`
- Create: `backend/test/concurrency.e2e-spec.ts`
- Modify: `backend/package.json` (script `"test:concurrency": "jest --config ./test/jest-e2e.json --runInBand concurrency"`)

**Interfaces:**
- Produces `seedConcurrencyTenant(prisma: PrismaService): Promise<ConcurrencyFixture>`, where `ConcurrencyFixture = { tenantId; locationId; apptServiceId; slotIso; walkInQueueId; walkInServiceId; flowServiceId; flowQueueId; orderFlowServiceId; ownerToken }`.
  - Location timezone is `Africa/Johannesburg`, open 00:00-23:59 every day.
  - `apptServiceId` has `concurrentSlots: 1`, 30 minutes, `paymentMode: 'FREE'`.
  - The flow services have a 2-stage flow: SERVICE then SERVICE.
  - `orderFlowServiceId` has an ORDER stage followed by a SERVICE stage.
  - Booking OTP is off for the tenant (`customerExperience.otp.requiredOnBooking = false`). If join-multiple still demands OTP, pre-set the same Redis verified key that `POST /token/verify-otp` writes.
  - `ownerToken` is signed with `JwtService` for a seeded OWNER `conc.owner@example.com`.
- Produces `fireConcurrently(n: number, make: (i: number) => supertest.Test): Promise<{ status: number; body: any; ms: number }[]>`. Every request carries `X-Forwarded-For: 203.0.113.<i>` so the throttler never interferes.
- Request bodies use the shape `PublicVisitController.joinMultiple` accepts (`backend/src/visit/public-visit.controller.ts:761`).

- [ ] **Step 1: Write the scenarios.**
  - The spec sets `DATABASE_URL = process.env.CONCURRENCY_DATABASE_URL` and `DB_POOL_MAX = '5'` **before** importing `AppModule`.
  - If `CONCURRENCY_DATABASE_URL` is unset, it runs `describe.skip`.

  | Test | Requests | Assertions |
  |---|---|---|
  | **C1** `50 bookings for one slot never return 5xx` | 50× `POST /public-visit/join-multiple` for `slotIso` | exactly one 201; zero responses ≥500; one `Visit` row at `slotIso` |
  | **C2** `50 walk-ins all get unique tickets` | 50 walk-ins on `walkInQueueId` | 50× 201; 50 distinct `displayId`; zero ≥500 |
  | **C3** `20 concurrent starts on distinct flow visits` | `POST /visits/:id/start` on 20 seeded WAITING visits | all 201; each `ms < 3000`; each visit `IN_SERVICE` with exactly one `ACTIVE` step |
  | **C4** `10 concurrent starts on one visit` | `POST /visits/:id/start` ×10, same visit | one 201; nine 409 |
  | **C5** `customer ORDER submission activates the next stage` | public ORDER submit (route at `visit-step.service.ts:1849`'s controller) | 201; next step `ACTIVE`; `visit.operatorId` unchanged; ORDER step `assignedStaffId` null |

- [ ] **Step 2: Prepare the database.**
  ```bash
  docker start yq_postgres yq_redis
  docker exec yq_postgres createdb -U postgres yq_concurrency_test
  cd backend && DATABASE_URL=<backend/.env DATABASE_URL with db name yq_concurrency_test> npx prisma migrate deploy
  ```
  Expected: "All migrations have been successfully applied."
- [ ] **Step 3: Run it.** `CONCURRENCY_DATABASE_URL=<same url> npm run test:concurrency`. Expected: C1 and C2 show ≥500 responses; C3 shows ~5000 ms and a 500; C5 returns 409. These failures prove the harness catches the bugs.

### Task 2: Root-client-free transactions in booking intake

**Files:**
- Create: `backend/src/common/tx-options.ts`
- Create: `backend/src/common/__tests__/transaction-discipline.spec.ts`
- Modify: `backend/src/visit/visit-intake.service.ts` (transactions at 274, 410, 965)
- Modify: `backend/src/subscription/subscription.service.ts` (`checkLimit`)
- Modify: `backend/src/booking/slot-capacity.ts` (`claimSlot`)
- Modify: `backend/src/visit-step/visit-step.service.ts` (transaction at 1257: line 1321, `resolveAllocation`, `calculateSmartWaitTime`)

**Interfaces:**
- `export type Db = Prisma.TransactionClient | PrismaService` (in `common/tx-options.ts`).
- `export const BOOKING_TX = { maxWait: 10_000, timeout: 20_000 } as const`.
- `checkLimit(tenantId, metric, increment?, db: Db = this.prisma)`. Keep the existing parameters; only add `db` last.
- `generateNextToken(..., db: Db)` and `assertWalkInBeforeClose(..., db: Db)` take `db` as their last parameter.
- `claimSlot` runs `SET LOCAL lock_timeout = '8s'` before its `FOR UPDATE`. It maps Postgres error `55P03` to `ServiceUnavailableException({ code: 'BOOKING_BUSY', message: 'Booking is busy right now. Please try again.' })`.

- [ ] **Step 1: Write the failing static test.**
  - Use the TypeScript compiler API.
  - Scan `visit/*.service.ts`, `visit/public-visit.controller.ts`, `visit-step/visit-step.service.ts`, `appointment/appointment.service.ts` and `public-checkin/public-checkin.service.ts`.
  - For each inline `$transaction(async (tx) => …)` body, assert that:
    - (a) there is no `this.prisma.` access;
    - (b) every call to `generateNextToken | getAvailableSlots | checkLimit | assertWalkInBeforeClose | resolveAllocation | calculateSmartWaitTime | activateFirstPendingStep | activateStep | advanceStep` passes the transaction parameter. The `activate*` and `advance*` calls must not appear inside a transaction body at all.
  - Test name: `transaction bodies never use the root Prisma client`.
- [ ] **Step 2: Write the OTP-after-commit unit test** in `visit/__tests__/visit-intake.otp-commit.spec.ts`. Mock `prisma.$transaction` to reject.
  - Assert the OTP keys are **not** deleted (`redis.del` was not called with `otp:booking:*`) when the transaction rejects.
  - Assert they **are** deleted after it resolves.
- [ ] **Step 3: Run both.** `npx jest src/common/__tests__/transaction-discipline.spec.ts src/visit/__tests__/visit-intake.otp-commit.spec.ts`. Expected: FAIL. The output lists violations at intake 623, 730, 767 and 778 and visit-step 1321.
- [ ] **Step 4: Implement.**
  - In `joinMultiple`, move work **before** the transaction: service and location loads, `isServiceOpen`, the schedule check (Task 6 changes its rule), the `checkLimit` read and the OTP and idempotency verification (reads only).
  - **Inside** the transaction keep only: `claimSlot`, `generateNextToken(…, tx)`, `assertWalkInBeforeClose(…, tx)`, the inserts and `instantiateStepsForVisit(…, tx)`.
  - Delete the OTP keys **after** commit.
  - Pass `BOOKING_TX` to all three intake transactions.
  - In `visit-step.service.ts` near 1321, use `tx.serviceFlow`, and thread `db` into the two helpers.
- [ ] **Step 5: Re-run Step 3 and the concurrency spec.** Expected:
  - The OTP test passes.
  - The static test passes, except for the `activateFirstPendingStep` violations at `visit-lifecycle.service.ts` 142 and 558; Task 3 removes those.
  - C1 and C2 return zero responses ≥500.

### Task 3: Start-service and call-next activate after commit

**Files:**
- Modify: `backend/src/visit/visit-lifecycle.service.ts` (101-148 `startService`, 511-560 `advanceTurn`)
- Test: `backend/src/visit/__tests__/visit-lifecycle.activation.spec.ts`

**Interfaces:**
- Add a private method `activateAfterCommit(tenantId: string, visitId: string, operatorId?: string): Promise<void>`. It calls `visitStepService.activateFirstPendingStep`, catches any error, and logs it with `visitId`. It never throws.
- `startService` and `advanceTurn` call it after `$transaction` resolves. They then return a fresh `visit.findUniqueOrThrow` so `currentStepId` is included.

- [ ] **Step 1: Write the failing tests.**
  - `startService activates the first step only after the transaction commits`: record the call order; `activateFirstPendingStep` comes after `$transaction` resolves, and its arguments do not include the tx mock.
  - `startService still resolves when step activation throws`.
  - The same two tests for `advanceTurn`.
- [ ] **Step 2:** `npx jest src/visit/__tests__/visit-lifecycle.activation.spec.ts`. Expected: FAIL (the call happens inside the transaction).
- [ ] **Step 3: Implement** as in Interfaces.
- [ ] **Step 4:** Re-run it, plus `npm run test:concurrency`. Expected: PASS; C3 all under 3000 ms; C4 one 201 and nine 409.

### Task 4: Actor sentinels never reach staff columns

**Files:**
- Modify: `backend/src/visit-step/visit-step.service.ts` (598, 614)
- Test: `backend/src/visit-step/__tests__/actor-id.spec.ts`

**Interfaces:** `export function toUserId(actorId?: string | null): string | null` returns null for `'SYSTEM'`, `'CUSTOMER'`, `''`, null and undefined, and otherwise returns the input. Use it in `activateStep` for `assignedStaffId` and `operatorId` (`operatorId` is only set when the result is non-null).

- [ ] **Step 1: Failing test.**
  - `toUserId maps sentinels to null`: assert `toUserId('CUSTOMER') === null`, `toUserId('SYSTEM') === null`, `toUserId('u1') === 'u1'`.
  - `activateStep with CUSTOMER writes no operatorId`, using a prisma mock.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run it and `npm run test:concurrency`. Expected: PASS, and C5 returns 201.

### Task 5: Outbox coverage, 503 mapping and pool budget, then commit 6A.1

**Files:**
- Modify: `backend/src/tasks/outbox-processor.service.ts` (175-189 list, 289 fallback)
- Modify: `backend/src/common/filters/all-exceptions.filter.ts`
- Modify: `backend/src/prisma/prisma.service.ts:26-30`
- Modify: `backend/.env.example`
- Modify: `docker-compose.production.yml` (`x-backend` environment)
- Test: `backend/src/tasks/__tests__/outbox-types.spec.ts`
- Test: `backend/src/common/filters/__tests__/all-exceptions.filter.spec.ts` (create it, or extend it if it exists)

**Interfaces:**
- `export const VISIT_EVENT_TYPES: ReadonlySet<string>` is the current 12 types ∪ `Object.values(StepEventType)` ∪ `'PAYMENT_RECORDED'`.
- `export const HANDLED_OUTBOX_TYPES: ReadonlySet<string>` is `VISIT_EVENT_TYPES` ∪ every other type the processor branches on.
- Filter: codes `P2024` and `P2028`, or message `/Transaction already closed|Unable to start a transaction|timeout exceeded when trying to connect/i`, produce 503, header `Retry-After: 2`, body message `The service is busy. Please try again in a moment.`
- Pool:
  - `max: DB_POOL_MAX ?? 30`
  - `connectionTimeoutMillis: DB_POOL_ACQUIRE_TIMEOUT_MS ?? 10_000`
  - `idleTimeoutMillis: 30_000`
- In compose, `DB_POOL_MAX=${DB_POOL_MAX:-30}`, with a comment showing the connection-budget arithmetic from the validation table.

- [ ] **Step 1: Failing tests.**
  - `every outbox type written in src is handled`: scan `src/**/*.ts` (excluding specs) for `outboxEvent.create`/`createMany` literal `type: '…'`. Assert each is in `HANDLED_OUTBOX_TYPES`, and that every `StepEventType` value is in `VISIT_EVENT_TYPES`.
  - `pool timeout maps to 503 with Retry-After`.
  - `transaction closed maps to 503`.
  - `P2002 still maps to 409`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Full gate for this commit, all expected green:
  - `npm run typecheck`
  - `npm test`
  - `npm run test:concurrency` (C1-C5)
  - `npx eslint` on the touched files
- [ ] **Step 5: Commit** `fix(db): keep visit transactions on one connection and bound them` with the trailers. The body lists P0-1, P0-3, the ORDER FK and the outbox types.

---

## Commit 6A.2: slot collision, wizard loop, SSR client IP

### Task 6: Taken slot returns 409 `SLOT_TAKEN`

**Files:**
- Modify: `backend/src/visit/visit-intake.service.ts:724-748`
- Modify: `backend/src/booking/slot-capacity.ts:138,163`
- Test: extend `backend/test/concurrency.e2e-spec.ts`

**Interfaces:** These rules run before the transaction:
- requested time < now → `BadRequestException('That time has already passed. Please pick another time.')`
- no slot with `time === requested` → keep the existing 400 text
- slot found but `!available` → `ConflictException({ code: 'SLOT_TAKEN', message: 'That time was just booked by someone else. Please pick another time.' })`

Both `ConflictException`s in `claimSlot` carry `code: 'SLOT_TAKEN'`, so the client sees one consistent signal.

- [ ] **Step 1: Tighten C1 and add C6 and C7.**
  - C1: the other 49 responses are `409` with `body.code === 'SLOT_TAKEN'`.
  - **C6** `cart with one taken appointment rolls back entirely`: walk-in plus taken appointment returns 409 and zero new visits for that phone.
  - **C7** `Idempotency-Key reused after 409 returns 409 again`: no new visit, status ≠ 2xx and ≠ 5xx.
- [ ] **Step 2:** `npm run test:concurrency`. Expected: C1, C6 and C7 FAIL (400s).
- [ ] **Step 3:** Implement. If the idempotency layer caches error responses, cache only 2xx.
- [ ] **Step 4:** Re-run. Expected: PASS.

### Task 7: The booking wizard never retries by itself

**Files:**
- Create: `frontend/src/lib/booking-auto-trigger.ts`
- Modify: `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx:745-823`, and the step-5 error UI
- Test: `frontend/tests/unit/booking-auto-trigger.spec.ts`

**Interfaces:** `export function shouldAutoTriggerJoin(s: { step: number; armed: boolean; otpSent: boolean; loading: boolean }): boolean` returns `step === 5 && armed && !otpSent && !loading`.

In the page:
- `autoTriggerArmedRef` becomes true whenever `step` changes **to** 5.
- It becomes false the moment the trigger fires.
- An error leaves it false.
- A `Button` labelled "Try again" under the step-5 error calls `triggerJoinSequence()`.

- [ ] **Step 1: Failing tests.**
  - `fires once on entering step 5`
  - `does not fire again after an error or a loading flip`
  - `re-arms after leaving and re-entering step 5`
- [ ] **Step 2:** `cd frontend && npx playwright test -c playwright.unit.config.ts booking-auto-trigger` (use the config `npm run test:unit` uses). Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the helper and wire it in.
- [ ] **Step 4:** Re-run. Expected: PASS.

### Task 8: SSR forwards the client IP; the backend trusts only private hops

**Files:**
- Create: `backend/src/config/trust-proxy.ts`
- Modify: `backend/src/main.ts:35`
- Modify: `backend/.env.example` (`TRUST_PROXY`)
- Create: `frontend/src/lib/ssr-fetch.ts`
- Modify: every `getServerSideProps` backend `fetch` (`booking/[[...slug]].tsx:17`, `checkin/index.tsx:30`, `book/[tenantId]/index.tsx`, plus any others found by `grep -rn "getBackendUrl()" frontend/src/pages`)
- Test: `backend/src/config/__tests__/trust-proxy.spec.ts`
- Test: `frontend/tests/unit/ssr-fetch.spec.ts`

**Interfaces:**
- `export function resolveTrustProxy(env?: NodeJS.ProcessEnv): string | number`:
  - default `'loopback, linklocal, uniquelocal'`;
  - a numeric `TRUST_PROXY` becomes a number;
  - any other `TRUST_PROXY` value is returned verbatim.
- `export function clientIpFromRequest(req: IncomingMessage): string | null` returns:
  - the rightmost XFF entry that passes `net.isIP`;
  - else `req.socket.remoteAddress`;
  - with the `::ffff:` prefix stripped;
  - or null if neither is valid.
- `export function ssrFetch(req: IncomingMessage, path: string, init?: RequestInit): Promise<Response>` fetches `${getBackendUrl()}${path}` and sets `X-Forwarded-For` when an IP is known.

- [ ] **Step 1: Failing tests.**
  - Backend, with `proxy-addr`'s `compile(resolveTrustProxy({}))`:
    - `trusts docker hops`: `172.18.0.5` → true
    - `ignores public hops`: `8.8.8.8` → false
    - `TRUST_PROXY=1 parses to 1`
  - Frontend:
    - `uses rightmost valid XFF`: `'1.1.1.1, 9.9.9.9'` → `'9.9.9.9'`
    - `falls back to socket and strips ::ffff:`
    - `rejects garbage`: `'nope'` → falls back to socket
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** Implement, and switch the SSR fetches to `ssrFetch`.
- [ ] **Step 4:** Re-run both suites, `npm run test:concurrency`, and the backend and frontend typechecks. Expected: green.
- [ ] **Step 5: Commit** `fix(booking): return 409 for a taken slot, stop the wizard loop, rate-limit by real client IP` with the trailers.

---

## Commit 6A.3: branch isolation, read scoping, invites

### Task 9: Every visit and queue by-ID route checks branch ownership

**Files:**
- Modify: `backend/src/visit/visit-query.service.ts` (add the assert)
- Modify: `backend/src/visit/visit.service.ts` (expose it)
- Modify: `backend/src/visit/visit.controller.ts` (all `:id` handlers, `validate`, `transfer`)
- Modify: `backend/src/queue/queue.service.ts`
- Modify: `backend/src/queue/queue.controller.ts` (7 `:id` routes)
- Test: `backend/src/visit/__tests__/visit-branch-scope.spec.ts`
- Test: `backend/src/queue/__tests__/queue-branch-scope.spec.ts`

**Interfaces:**
- `assertVisitInScope(user: BranchScopedUser, tenantId: string, visitId: string): Promise<void>` on `VisitQueryService`, with the same logic as `VisitStepService.assertVisitInScope` (`visit-step.service.ts:39-50`). `VisitService` re-exports it.
- `QueueService.assertQueueInScope(user, tenantId, queueId): Promise<void>`.
- In `transfer`, also assert the target queue.
- In `validate`, assert the resolved visit's location before returning it.

- [ ] **Step 1: Failing table-driven tests.**
  - Enumerate every `VisitController` (and `QueueController`) prototype method whose Nest `PATH_METADATA` contains `:id`. Any new route is then covered automatically.
  - For each, a North-scoped MANAGER calling with a South record id gets `ForbiddenException`, and the underlying service method is **not** called.
  - An ALL_BRANCHES manager and an OWNER pass through.
  - Separate cases for `validate` and `transfer` with a South target queue.
- [ ] **Step 2:** `npx jest src/visit/__tests__/visit-branch-scope.spec.ts src/queue/__tests__/queue-branch-scope.spec.ts`. Expected: FAIL for all 20 visit handlers and all 7 queue routes.
- [ ] **Step 3:** Implement. The assert is the first awaited line of each handler.
- [ ] **Step 4:** Re-run. Expected: PASS.

### Task 10: Customer and team reads respect role and branch

**Files:**
- Modify: `backend/src/customer/customer.service.ts`
- Modify: `backend/src/customer/customer.controller.ts` (list, `duplicates`, `:id`, `:id/visits`, `:id/timeline`, PATCH `:id`, `:id/merge`)
- Modify: `backend/src/users/users.service.ts`
- Modify: `backend/src/users/users.controller.ts:29` (`GET /users`)
- Test: `backend/src/customer/__tests__/customer-read-scope.spec.ts`
- Test: `backend/src/users/__tests__/users-read-scope.spec.ts`

**Interfaces:**
- `CustomerService.scopeWhere(user): Prisma.CustomerWhereInput`. For an unrestricted user it returns `{}`. Otherwise it returns:
  ```
  { OR: [ { visits: { some: { locationId: { in: ids } } } },
          { appointments: { some: { locationId: { in: ids } } } },
          { AND: [ { visits: { none: {} } }, { appointments: { none: {} } } ] } ] }
  ```
- `CustomerService.assertCustomerInScope(user, tenantId, customerId): Promise<void>` throws 403.
- `:id/visits` filters visits to allowed locations. `by-phone` (exact match) is unchanged.
- `UsersService.findAllForViewer(viewer)`:
  - OWNER, ADMIN and SUPER_ADMIN get all users, with full fields.
  - A MANAGER gets full fields for in-scope members (an ALL_BRANCHES manager sees everyone; otherwise members whose membership is ALL_BRANCHES or whose `locationIds` overlap).
  - STAFF get `{ id, name, role }` for in-scope members only.

- [ ] **Step 1: Failing tests.**
  - `north manager cannot read a south-only customer`
  - `customer with visits in both branches is visible to both, visits filtered per branch`
  - `customer with no visits stays visible`
  - `staff list omits email and phone`
  - `branch manager sees only overlapping members`
  - `owner sees everyone`
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Then `grep -rn "fetchApi('/users')" frontend/src` and confirm that no STAFF-visible consumer reads `email` (`usePlan` only counts).
- [ ] **Step 4:** Re-run. Expected: PASS.

### Task 11: Invites never create a business; `User.name` is stored

**Files:**
- Modify: `backend/src/auth/auth.service.ts` (`registerUser` 402, `joinWithInvite` 464)
- Modify: `backend/src/auth/auth.controller.ts` (register 'pending_signup' write, `verifySignup` 263-283, personal-settings `fullName`)
- Modify: `backend/src/auth/dto/auth.dto.ts` (`RegisterBodyDto.inviteCode?`)
- Create: `backend/prisma/migrations/<ts>_backfill_user_name/migration.sql`
- Modify: `frontend/src/pages/register.tsx` (send `inviteCode` from the query or `localStorage.qmova_invite_code`)
- Modify: `frontend/src/pages/join.tsx:55` (`/workspace/join` → `/auth/join-with-invite` with the `InviteCodeDto` body)
- Test: `backend/src/auth/__tests__/invite-signup.spec.ts`

**Interfaces:**
- `AuthService.registerInvitedUser(email, password, fullName: string | undefined, inviteCode: string): Promise<User>`. In one transaction:
  - validate the invite (unused, under `maxUses`, not expired);
  - if `invitation.email` is set and differs (case-insensitive) → `BadRequestException({ code: 'INVITE_EMAIL_MISMATCH' })`;
  - create the user in `invitation.tenantId` with the role and scopes, via a shared `applyInvitation(tx, userId, invitation)` that `joinWithInvite` also uses;
  - increment `usedCount`.
- `verifySignup` calls `registerInvitedUser` when the pending signup has an `inviteCode`, and `registerUser` otherwise.
- `AuthService.deletePristineTenant(tx, tenantId, exceptUserId): Promise<boolean>`. It runs inside `joinWithInvite` after the move. It deletes only when **all** of these hold:
  - name is `'My Company'`;
  - subdomain starts with `'tenant-'`;
  - there are no other users;
  - there are 0 locations, services, visits and customers;
  - there are no `BookingPayment` or `Transaction` rows.

  If the delete fails, it logs and returns false, and the join still succeeds.
- `registerUser` writes `name: fullName`. The personal-settings `fullName` update also sets `User.name`.
- Migration SQL (idempotent, non-destructive):
  ```sql
  UPDATE "User" SET name = NULLIF(trim("personalSettings"->>'fullName'), '')
  WHERE name IS NULL AND "personalSettings" ? 'fullName';
  ```
  Create it with `npx prisma migrate dev --create-only --name backfill_user_name`, paste the SQL, then run `npx prisma migrate dev`.

- [ ] **Step 1: Failing tests.**
  - `signup with a valid invite creates no tenant`: `prisma.tenant.create` not called.
  - `signup with invite for another email is rejected and creates nothing`
  - `joining deletes a pristine auto-created tenant`
  - `joining keeps a tenant that has locations`
  - `registerUser stores User.name`
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement, including the migration and the frontend changes.
- [ ] **Step 4:** Re-run, then `npx prisma migrate status`. Expected: PASS, and "Database schema is up to date!"

### Task 12: Gate and commit 6A.3

- [ ] **Step 1:** `npm run typecheck && npm test`, eslint on the touched backend files, and frontend `npx tsc --noEmit` plus eslint on `register.tsx` and `join.tsx`. Expected: green.
- [ ] **Step 2: Commit** `fix(rbac): branch-scope visit and queue by-id routes, scope customer and team reads, stop invite orphan tenants` with the trailers.

---

## Commit 6A.4: slot rendering, noise, portal base path

### Task 13: Slot objects render as times

**Files:**
- Create: `frontend/src/lib/slots.ts`
- Modify: `frontend/src/components/modals/CreateAppointmentModal.tsx:536-551` and the state that holds `availableSlots`
- Modify: `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx:949-959` (reuse the helper)
- Test: `frontend/tests/unit/slots.spec.ts`

**Interfaces:**
- `export type SlotOption = { time: string; label: string; available: boolean }`.
- `export function normalizeSlots(raw: unknown[]): SlotOption[]`:
  - a string becomes `{ time, available: true }`;
  - an object `{ time, available, displayTime? }` is kept;
  - an invalid date is dropped;
  - `label` is `displayTime`, else `toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })`. Timezone correctness is wave 6B.
- The modal lists only `available` slots, with `key` and `value` = `time`.

- [ ] **Step 1: Failing tests.**
  - `object slots map to their time`
  - `string slots still work`
  - `invalid dates are dropped`
  - `unavailable slots are marked`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.

### Task 14: Stop 404 and 401 noise

**Files:**
- Modify: `frontend/src/hooks/usePlan.ts:84` (`/visit?limit=200` → `/visits?limit=200`; confirm the response shape matches what `usePlan` reads)
- Create: `frontend/src/lib/public-paths.ts`
- Modify: `frontend/src/components/AuthContext.tsx:40`
- Modify: `frontend/src/components/TrackingProvider.tsx:28`
- Test: `frontend/tests/unit/public-paths.spec.ts`

**Interfaces:**
- `export function isPublicCustomerPath(pathname: string): boolean` is true for these prefixes: `/_tenant`, `/customer`, `/public`, `/book`, `/booking`, `/checkin`, `/form`, `/kiosk`, `/tv`, `/pay`.
- `AuthContext` skips `/auth/me` when it is true and resolves as logged out.
- `TrackingProvider` posts `/audit/log` only when `user` is set.

- [ ] **Step 1: Failing tests.**
  - `customer routes are public`
  - `dashboard and login are not`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.

### Task 15: SSR knows the `/t/<sub>` base path

**Files:**
- Modify: `frontend/src/middleware.ts` (every tenant `NextResponse.rewrite`: 72, 172, 181, 193, 209, 335, 340)
- Modify: `frontend/src/lib/portal-routes.ts`
- Modify: `frontend/src/pages/_tenant/[subdomain]/checkin/index.tsx:33-36`, and any other `getServerSideProps` using the `resolvedUrl.startsWith('/t/')` heuristic (`grep -rn "startsWith('/t/')" frontend/src/pages`)
- Test: `frontend/tests/unit/portal-base.spec.ts`

**Interfaces:**
- `export function withPortalBaseHeader(incoming: Headers, base: string | null): Headers`. It returns a copy that always deletes any incoming `x-qmova-portal-base`, then sets `base` when it is non-null.
- `export function portalBaseFromHeaders(h: IncomingHttpHeaders): string`. It returns the header only if it matches `/^\/t\/[a-z0-9-]+$/`, else `''`.
- Middleware passes `NextResponse.rewrite(url, { request: { headers: withPortalBaseHeader(req.headers, base) } })`, with `base = '/t/<sub>'` in path mode and `''` in host mode. Check the API in `node_modules/next/dist/docs/` first. On non-rewrite responses, middleware strips the header the same way.

- [ ] **Step 1: Failing tests.**
  - `client-supplied header is stripped`
  - `path mode sets /t/<sub>`
  - `invalid header value yields ''`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The checkin redirect becomes `${portalBaseFromHeaders(context.req.headers)}/booking`.
- [ ] **Step 4:** Run. Expected: PASS.

### Task 16: Full verification gate, commit 6A.4, report

- [ ] **Step 1: Backend.** `npm run typecheck`, `npm test`, and `CONCURRENCY_DATABASE_URL=… npm run test:concurrency`. Expected: all green. Record the counts.
- [ ] **Step 2: Frontend.**
  - `npx tsc --noEmit`
  - eslint on every touched file
  - `npm run test:unit`, plus the `node:test` suite if `test:unit` does not run it
  - `npm run build`
  - then `git checkout -- public/sw.js public/sw.js.map`

  Expected: green.
- [ ] **Step 3: Commit** `fix(ui): render appointment slots, stop dashboard 404/401 noise, keep /t/<sub> on check-in redirect` with the trailers.
- [ ] **Step 4: Clean up.**
  ```bash
  docker exec yq_postgres dropdb -U postgres yq_concurrency_test
  docker stop yq_postgres yq_redis
  ```
- [ ] **Step 5: Report.** Print `git log --oneline wave-5..wave-6`, the test counts per suite, and the C1-C7 timings. Then stop for review before 6B.
