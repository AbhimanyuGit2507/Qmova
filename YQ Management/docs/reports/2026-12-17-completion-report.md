# Qmova completion report, 2026-12-17

## Update: open items fixed

After this report was first written, the 39 open and partly fixed items were worked on and merged into local `main` (not pushed).

**Not fixed, on purpose**
- Marketing pages still call `/auth/me`; with an HttpOnly cookie there is no other way to know a visitor is signed in.
- Ticket display numbers can still skip after a failed booking; gapless numbers need a schema change.
- `PATCH /service` still ignores `paymentMode` from the DTO; payment policy lives on the journey.
- Ticket numbers still repeat across branches (cards show the branch).
- Online bookings still create no `Appointment` row; Schedule now counts them as Booked.
- `/staff-desk/<token>` login is not built; the "Share Desk Link" wording was removed.
- Subdomain check still produces a browser-level 404 while the name is free.
- Frontend lint still has errors in untouched files; 9 in touched files are disabled with a reason.

**Behaviour changes to check while testing**
- New journeys collect payment at check-out by default.
- Healthcare onboarding no longer adds the 10-stage journey by itself.
- Healthcare TV shows masked names unless the owner chose otherwise.
- The public service list now includes waiting counts per queue.

## Verification after the fixes

| Check | Result |
|---|---|
| Backend type check, build | pass |
| Backend unit tests | 960 passed, 1 skipped |
| Concurrency suite | 7 of 7 |
| Frontend type check, build | pass |
| Frontend unit tests | 119 Playwright unit, 62 `node:test` |
| Browser check of these fixes | **not run** |
| Frontend end-to-end suite | **not run** |

**Incident:** while testing, a helper agent ran the Playwright suite without the unit config. Its setup called `prisma db push --accept-data-loss` against `localhost:5432/yq_test`. It exited with an error; the database was not inspected. The dev database (port 5455) and production were not targeted. The setup now uses `prisma migrate deploy` and no longer pre-fills the Prisma AI consent variable.

The sections "Verdict", "Fix these first" and Appendix A from the first version described the state before these fixes. Appendix A is kept below as the original item list.

## Completed work

### Wave 6A: launch blockers (all P0 and related security issues)
- Booking writes stay inside one transaction; 50 concurrent bookings are tested on a real database.
- "Start service" no longer deadlocks.
- A taken slot returns 409 `SLOT_TAKEN`; the booking wizard no longer retries by itself.
- Server-side rendering forwards the client IP; the backend trusts only private hops.
- Every visit and queue by-ID route checks branch ownership.
- Customer and team lists respect role and branch.
- Accepting an invite no longer creates a business; the user's name is stored on email sign-up.
- Slot times render correctly in New Appointment; repeated 404 and 401 calls removed; `/t/<sub>` paths kept.

### Wave 7: remaining P1 and P2
- Dashboard times are shown and saved in the branch timezone.
- Payment is collected at check-out by default; a free journey can stay free.
- Self check-in cannot revive a closed booking or arrive on the wrong day.
- Walk-ins are kept off appointment-only services; the kiosk source is recorded; Called state survives a refresh.
- Journey edge labels are kept; duplicate customers and false "Add Customer" walk-ins stopped.
- Customer matching is limited to the caller's branches.
- Public phone numbers are validated; the country comes from the branch timezone.
- False WhatsApp claims removed; neutral placeholders; several offerings in onboarding.
- One TV wait estimate; brand-coloured text is readable.
- Branch labels on board cards, mobile board opens on Waiting, `/docs` section pages work, internal docs unpublished.
- CI runs the concurrency suite.

### After Wave 7
- Super-admin "Push Blueprint" keeps the owner's payment timing.
- The check-in code is not reported as sent when it cannot be queued.
- TV ticker contrast fixed (not viewed in a browser).
- Calendar shows 8 AM to 6 PM for a branch with no opening hours (not rechecked in a browser).
- CI builds `shared` for the backend job (local only).

### Earlier work
The customer UI plan (Waves 1 to 4) is marked complete in `docs/CUSTOMER_UI_AUDIT_AND_UPGRADE_PLAN.md`. It was not re-audited for this report. The commit list is in Appendix B.

## Known limitations and follow-ups outside the audit table
- Online bookings still create no `Appointment` row.
- Desk-token login is not built.
- Ticket numbers repeat across branches.
- Payment timing has four different defaults; existing flows that collect at check-in are unchanged.
- One-hour error possible during a device daylight-saving gap; Schedule opens on the device's today.
- A later WhatsApp delivery failure is not reported to the check-in user.
- A US branch adds +1 to an unprefixed foreign number; a public caller can claim the `KIOSK` source.
- The first-run tour card can cover the Save button.

## Never tested
Online card payments, real WhatsApp sending, real email delivery, Google reviews and calendar, saving SSO settings, Copilot.

## Test locally

**Warning:** `backend/.env` contains 4 live payment keys. Do not test card payments until you replace them with test keys. A real card would be charged.

```bash
cd "/home/abhimanyu/Projects/YQ/YQ Management"
./start-local.sh
```

The script stops whatever is using its ports, applies migrations to the local database and starts the app at http://localhost:3001 (API on 3000).

Suggested pass:
1. Sign up, onboard with two offerings.
2. Book an appointment as a customer with email OTP and pay at counter; compare the time on the pass, Schedule and TV.
3. Walk in at the kiosk; call, start, complete with cash on the desk.
4. Repeat call and complete on My-Desk.
5. As a manager limited to one branch, confirm the other branch is not visible.
6. Change the device timezone and check times stay in branch time.

## Before production
1. Rotate the production SSH password. It is in git history.
2. Push `main` and confirm CI is green.
3. When the VPS is back, delete the root-owned `backend/shared` and `frontend/shared` copies.
4. Back up the database, because the deploy applies migrations.

## Appendix A: every audit item (static check by a read-only agent)

Static check of the current code on main. No tests or servers were run, so "FIXED" means the code path is corrected, not that it was reproduced. Paths: `be/` = backend/src, `fe/` = frontend/src. "(e)" = found only in the evidence files.

**Most important**
- Early check-in is still possible from the customer tracker. `POST /public-visit/:token/confirm` (the endpoint in the B11 repro) has no date guard: `be/visit/visit-public.service.ts:653-735`.
- The scanner always reads payment method "NONE". It reads `paymentMethod`, but the field is `method`: `be/visit/visit-query.service.ts:637-641`, `backend/prisma/schema.prisma` BookingPayment.
- The tracker bill still shows the old pending amount after an ORDER: `fe/pages/customer/status/[id].tsx:1601`.

**P0**

| ID / issue | Status | Evidence / what remains |
|---|---|---|
| P0-1 concurrent bookings 500 | FIXED | Writes use `tx` with BOOKING_TX (`be/visit/visit-intake.service.ts:313-420,863-998`); pool 30 (`be/prisma/prisma.service.ts:28`); test `backend/test/concurrency.e2e-spec.ts:69,93` |
| P0-2 wizard loop, 400 for taken slot | FIXED | Auto-trigger arms once (`booking/[[...slug]].tsx:818-840`); 409 (`visit-intake.service.ts:802`) |
| P0-3 Start service deadlock | FIXED | Step activation runs after commit (`be/visit/visit-lifecycle.service.ts:113-177`) |
| P0-4 branch bypass on visit by ID | FIXED | `assertVisitInScope` on the by-id routes (`be/visit/visit.controller.ts:79-369`) |
| P0-5 portal "Unavailable" (SSR rate limit) | FIXED | `fe/lib/ssr-fetch.ts:11-40`, `booking/[[...slug]].tsx:46-52` |
| P0-6 "Invalid Date" slots | FIXED | `fe/components/modals/CreateAppointmentModal.tsx:542-554` |

**P1**

| ID / issue | Status | Evidence / what remains |
|---|---|---|
| Branch timezone display and save | PARTLY | Main surfaces use `lib/branch-time`; device time remains at `status/[id].tsx:925,1578`, `my-desk/widgets/ScheduleWidget.tsx:9`, `ScannerInterface.tsx:1374`, `settings/QueueBlockOffs.tsx:143` |
| No check-in button on desk | FIXED | `visit-sheet/helpers.ts:470-472`, `live-board/BoardCard.tsx:53` |
| Check-in skips Waiting, no checkInTime | FIXED | `visit-lifecycle.service.ts:50-60` |
| Payment blocks check-in on healthcare template | FIXED | New templates use CHECKOUT (`be/visit/payment-gate.ts:17-26`); manual flow default is still CHECKIN (`service-flow.service.ts:143`), existing flows unchanged |
| `requiresPayment` true with mode NONE / shows "Free" (e) | PARTLY | Still derived from price alone (`be/service/service.service.ts:195`) |
| Call next shows no state | PARTLY | Shown in sheet (`VisitSheet.tsx:347`), tracker (`status/[id].tsx:429,773`), My-Desk; desk card and list have no Called badge (`live-board/BoardCard.tsx`) |
| Self check-in has no button | FIXED | `_tenant/[subdomain]/checkin/index.tsx:601-613` |
| Early check-in allowed | PARTLY | Guarded at desk (`visit-lifecycle.service.ts:47`) and self check-in (`public-checkin.service.ts:397`); NOT in tracker confirm (`visit-public.service.ts:653-735`) |
| Online bookings missing from Schedule | PARTLY | Visits are listed (`appointments/index.tsx:197-199`), but no Appointment row; "Booked" counts appointments only and online bookings count as walk-ins (`:360-362`) |
| India tax on ZA invoices | FIXED | `be/invoice/tax-engine.ts:113-118`, `invoice.service.ts:111` |
| Tax settings form defaults to IN/GST 18% (e) | OPEN | `fe/components/settings/tax.tsx:35-56`; saving would persist it |
| ORDER submit 409 | FIXED | `be/visit-step/visit-step.service.ts:617` (`toUserId`); test C5 |
| Order items missing from tracker total (e) | PARTLY | Invoice gets the items (`invoice.service.ts:230`); total prefers pending `latestPayment.amount` (`status/[id].tsx:1601`) |
| Unknown outbox types, 22 s lag | FIXED | `be/tasks/outbox-types.ts:20-40` |
| Kiosk: walk-in-off services, source KIOSK | FIXED | `queue.service.ts:294`, `visit-intake.service.ts:280,368` |
| `/t/<sub>/checkin` goes to marketing home | FIXED | `checkin/index.tsx:35-39` |
| My-Desk stale "Called" after Start | FIXED | `CurrentTicketWidget.tsx:84-95` |
| My-Desk 402 dead end | FIXED | `CurrentTicketWidget.tsx:103,242-248` |
| Preset key userId vs staffId | FIXED | `pages/dashboard/my-desk.tsx:45-46` |
| Staff View Builder lists staff twice (e) | OPEN | Compares Staff id with User ids (`settings/StaffViewBuilder.tsx:734-737`) |
| `/staff-desk/<token>` goes to /login | OPEN | Still a redirect stub (`pages/staff-desk/[token].tsx`); UI still says "Share Desk Link" (`StaffViewBuilder.tsx:1053`) |
| Staff read all users and customers | FIXED | `users.service.ts:24-44`, `customer.controller.ts:55-175` |
| Invite creates orphan tenant | FIXED | `auth.service.ts:473-520` |
| Name not stored, "Unnamed" / "AU" | PARTLY | Email signup stores it (`auth.service.ts:446`) plus backfill; Google SSO does not (`:235-249`); avatar uses email (`AdminLayout.tsx:696`) |
| Stale PlanGate after onboarding | FIXED | `pages/onboarding/index.tsx:361,380` |
| Edge label/condition dropped | FIXED | `offering/VisitFlowTab.tsx:145-155` |
| Recurring series duplicates customer | FIXED | `customer.service.ts:49-68` |
| Start modal stays open | FIXED | `modals/StartServiceModal.tsx:87` |
| "Add Customer" queues a walk-in | FIXED | `customers/index.tsx:1516` AddCustomerDialog |
| No phone validation, wrong country | FIXED | Public paths (`be/common/phone-input.ts`, `visit-intake.service.ts:317,493`); unlisted timezones keep the number as typed |
| Contradicting tracker progress / "Proceed to Service Desk" while ordering | FIXED | `lib/stage-progress.ts`, `LiveStageTracker.tsx:226` |
| `PATCH /tenant/me` returns 500 (e) | OPEN | `id !== tenantId` throws plain Error (`be/tenant/tenant.controller.ts:90-92`) |

**P2**

| ID / issue | Status | Evidence / what remains |
|---|---|---|
| `/visit?limit=200` 404 | FIXED | `hooks/usePlan.ts:84` |
| 401 noise `/auth/me`, `/audit/log` | PARTLY | Customer paths skip it (`lib/public-paths.ts`); marketing pages still call `/auth/me` |
| "Failed to start free trial" every onboarding | OPEN | `be/auth/auth.controller.ts:866-912` still starts a second trial |
| False WhatsApp claims, receipt pre-ticked | FIXED | `tenant.service.ts:247-248`, `kiosk/[tenantId].tsx:264`, `RecordPaymentModal.tsx:121` |
| TV average wait contradicts list | FIXED | `lib/tv-wait.ts`, `tv/[tenantId].tsx:522,1047` |
| Ticket numbers collide across branches | PARTLY | Cards show the branch (`BoardCard.tsx:102-128`); numbers still repeat |
| Appointment click 404 | FIXED | `VisitSheet.tsx:147-155` |
| Template re-publishes paused flow | FIXED | `service-flow.service.ts:863-896` |
| Super admin 0 staff/users/visits | FIXED | `super-admin/tenants/[id].tsx:253`, `super-admin.service.ts:699` |
| `/docs/*` sections 404, internal docs public | FIXED | `fe/lib/docs.ts:50,176-181` |
| Brand-colour text contrast | FIXED | `--brand-ink` (`lib/brand-theme.ts:223`) |
| Mobile Kanban hides Waiting | PARTLY | Swipe-snap columns (`BoardColumns.tsx:48-54`); still horizontal |
| Scanner "(NONE)" after cash (e) | OPEN | `visit-query.service.ts:637-641` wrong field name |
| Cancelled sheet shows Est. wait / finish (e) | OPEN | No closed check (`visit-sheet/OverviewTab.tsx:149-158`, `helpers.ts:144`) |
| "Served by" on unserved visits (e) | FIXED | String no longer in `fe/components` |
| Cancelled booking "2 of 2 stages fulfilled" (e) | OPEN | SKIPPED counted as done (`lib/stage-progress.ts`, `status/[id].tsx:1440`) |
| Cookie banner covers ticket actions (e) | OPEN | `CookieConsent.tsx:129` z-[90] when no sticky footer |
| Tap targets under 44 px (e) | OPEN | Inline "Pick Time Slot" (`SlotAndDetailsStep.tsx:413-420`); check-in phone input unsized |
| "No wait · Open now" vs TV queue (e) | OPEN | `ServiceStep.tsx:161-171` needs `waitingCount`, which the backend never sends |
| Kiosk shows "X's queue" (e) | OPEN | `service.service.ts:233,675` |
| Geofence distance in raw metres (e) | OPEN | `visit-public.service.ts:712`, `public-checkin.service.ts:351` |
| `/support` 404 `/noise.png` (e) | OPEN | `pages/support/index.tsx:131`, file absent |
| Subdomain check logs 404 per keystroke (e) | OPEN | `pages/onboarding/index.tsx:204` |
| Display IDs skip on failed bookings (e) | OPEN | Redis increment inside tx (`visit-intake.service.ts:917`) |
| `paymentMode` rejected by `PATCH /service` (e) | OPEN | No DTO field found under `be/service` |
| FORM stage accepts bare array, renders empty (e) | OPEN | `formConfig?: any` (`service-flow/dto/create-step.dto.ts:212`) |
| Form stage saves with 0 questions; condition is free text (e) | OPEN | No guard found; `journeys/EdgeInspector.tsx:77-88` |
| TV shows full names by default for healthcare (e) | OPEN | `tenant.service.ts:400-401` |
| Plan copy "Under 100 tickets/day" (e) | FIXED | String gone |
| Onboarding icons duplicated (e) | OPEN | `onboarding/StepBusiness.tsx:19,24,25` |
| Share step says "join your queue" with walk-in off (e) | OPEN | `onboarding/StepShare.tsx:69-70` |
| Walk-in pause is one click, no confirm (e) | OPEN | `service-desk.tsx:270,417` |
| Toast covers sheet footer (e) | OPEN | Still bottom-right (`AppProviders.tsx:127`), not reproduced |
| Manager default pages include dead `queues` (e) | OPEN | `modals/InviteMemberModal.tsx:94-97` |
| New location timezone from browser (e) | OPEN | `lib/location-draft.ts:53` |
| Phone country defaults in walk-in/appointment modals (e) | FIXED | `CreateVisitModal.tsx:492`, `CreateAppointmentModal.tsx:366` |
| Invite placeholders clinical (e) | FIXED | Only in unmounted `ProviderModal.tsx:222` |
| Onboarding name not prefilled (e) | FIXED | `pages/onboarding/index.tsx:124` |
| Spoofed X-Forwarded-For (e) | FIXED | `be/config/trust-proxy.ts`; prod compose publishes only 80/443 |
| Raw Prisma errors to public | FIXED | `common/filters/all-exceptions.filter.ts:68-94` |

**Ratings-table weaknesses and fix order (section 3 / 6), where not covered above**

| Item | Status | Evidence / what remains |
|---|---|---|
| Onboarding allows one offering | FIXED | `onboarding/index.tsx` + `extra-offerings` |
| 10-stage healthcare default journey | OPEN | `seedFlow: true` (`pages/onboarding/index.tsx:292`) |
| Currency switcher (ZAR only) | PARTLY | Switcher exists (`landing/PricingSection.tsx:65`); plan data decides what shows |
| 50-booking load test in CI | FIXED | `concurrency.e2e-spec.ts:69,93`; job in `.github/workflows/ci.yml:76` (not run here) |

**Not verified (not counted):** offering editor ~40 controls, dense Channels and Experience pages, stacked first-run modals and "1 of 2" with 3 dots, 7-stage Haircut patch test and stage label mismatch (no "patch test" string found), canvas node overlap, month-view clipping, weekday-only food hours, support phone +91, name asked three times, PNG download, long mobile tracker.

**Totals (table rows)**

| Group | FIXED | PARTLY | OPEN | Total |
|---|---:|---:|---:|---:|
| P0 | 6 | 0 | 0 | 6 |
| P1 | 24 | 7 | 4 | 35 |
| P2 | 15 | 3 | 23 | 41 |
| Weaknesses / fix order | 2 | 1 | 1 | 4 |
| All | 47 | 11 | 28 | 86 |

## Appendix B: commits since 2026-12-01

- `d97cba40` 2026-12-01 feat(omnichannel): wire AWS SES/SMTP email, PWA Web Push, presence suppression, and UI upgrades
- `7beb0d3b` 2026-12-05 feat: harden security, domain rules, modularize services, and upgrade UI
- `0a031022` 2026-12-05 feat: onboarding v2, offering editor, calendar v2, CRM v2, SSO, payments rails, booking rules, Google two-way sync, multi-instance deploy, settings regroup
- `c46bc0dd` 2026-12-05 refactor: domain events replace forwardRef web; mount branch rollup; calendar test fix
- `30a88bb7` 2026-12-09 feat: super-admin rework, dashboard UX & search upgrades, schedule snap, and prod deploy config
- `ee3e7ae5` 2026-12-09 ci: generate prisma client before frontend typecheck
- `63a1ed9d` 2026-12-09 ci: use npm run build (--webpack) for Next.js frontend build
- `b3699223` 2026-12-09 ci(deploy): use current repository owner for GHCR backend image push
- `f1fc9384` 2026-12-09 ci(deploy): build and roll backend images locally on VPS runner without GHCR push
- `f6ceb790` 2026-12-09 fix(frontend): exclude tests/ from Next.js tsconfig typecheck
- `31f51aae` 2026-12-09 fix(plans,billing,super-admin): unify canonical plan features, quotas, overrides, and feature guards
- `b7cb820e` 2026-12-09 feat: customer journey, PWA, geolocation, free neural multi-lingual TTS, and unified TV display
- `445dfa84` 2026-12-09 feat: pure white-label customer portal and custom booking domain setup
- `5fcd3353` 2026-12-09 fix(deploy): use portable sed pattern for @yq/shared and add frontend .dockerignore
- `4cd99ac7` 2026-12-09 fix(docker): compile @yq/shared to CommonJS JS for backend runtime
- `83ee55cb` 2026-12-11 feat: upgrade landing page, optimize WebP assets, and fix deploy.sh shared dependency rewrite
- `971e9c6d` 2026-12-11 fix(deploy): use POSIX sed in deploy.sh without host node
- `6fe84878` 2026-12-11 fix(docker): point @yq/shared main to index.js in backend runner
- `9b4c2144` 2026-12-14 feat(customer-portal): upgrade Waves 1-4 UX, harden public visit security, fix @yq/shared boot & reschedule dots
- `1b767776` 2026-12-15 chore(backend): fix pre-existing eslint errors
- `5b3a4c37` 2026-12-15 fix(security): Wave 1 RBAC, public-token and silent-bug fixes
- `250d846d` 2026-12-15 docs: add CLAUDE.md agent guide (commands, architecture, audit refs)
- `c514dc5f` 2026-12-15 fix(security): bind counter-payment OTP to the matched identifier
- `5268597b` 2026-12-15 chore: ignore local agent config and audit artifacts; add project skills
- `85381384` 2026-12-15 chore(frontend): checkpoint landing page baseline
- `f4a346b5` 2026-12-15 fix(security): match OTP owner phones by exact ZA-normalized E.164
- `c95af8f2` 2026-12-15 feat(customer): read-only SSE stream key instead of ?tokens=
- `3a42ef87` 2026-12-15 fix(security): never echo access tokens through key-based SSE
- `687a6d84` 2026-12-15 feat(customer): running-late, convert-to-booking and I've Arrived controls
- `6c8e29c4` 2026-12-15 feat(customer): touch-size variants and 44px controls on customer pages
- `34c9b009` 2026-12-15 fix(security): convert/reschedule only to slots the service offers
- `e5a52006` 2026-12-15 refactor(booking): 4-screen funnel, provider-aware dates, ConfirmStep
- `b7ba6f4a` 2026-12-15 fix(customer): dead /pay/:stepId links and raw visit.id QR/pass fallbacks
- `78096099` 2026-12-15 fix(security): enforce roles and DTOs on service, location, SLA routes
- `f570ffbe` 2026-12-15 fix(security): check SLA policy tenant on service create
- `c0becf29` 2026-12-15 chore(lint): clear pre-existing react-hooks errors in touched shell files
- `50dac5fe` 2026-12-15 feat(nav): 7-item sidebar, Displays & QR, legacy redirects
- `1d0d8aee` 2026-12-15 feat(settings): searchable Branch / Workspace hub
- `bb7cc9fd` 2026-12-15 feat(messages): simple Customer Messages list
- `2562a652` 2026-12-15 refactor(settings): split WhatsApp AI Desk and Email
- `2e3aa38b` 2026-12-15 fix(security): stop returning password hash and tenant secrets
- `de372b28` 2026-12-15 feat(rules): Smart Rules per branch
- `4def365a` 2026-12-15 feat(api): atomic stage save and service assignments
- `5ad9e5b4` 2026-12-15 feat(offerings): 4-tab Offering Studio with one Save bar
- `e552b83d` 2026-12-15 refactor(offerings): retire old journey and offering screens
- `296cb29e` 2026-12-15 feat(drawer): one 4-tab visit and customer drawer
- `53d47c74` 2026-12-15 feat(desk): adaptive Live Board and 3-field express walk-in
- `38677fb1` 2026-12-15 chore(lint): clear lint errors in Customers and Inbox pages
- `9307eb38` 2026-12-15 feat(drawer): open the same drawer from Schedule, Inbox and Customers
- `9c97e41e` 2026-12-15 feat(offerings): Pause/Publish the visit flow; browser alerts under Customer messages
- `ef883c93` 2026-12-15 fix(drawer): wrap the entitlement row on narrow screens
- `9d394042` 2026-12-15 feat(site): one light design system for the public website
- `12df26ae` 2026-12-15 feat(pricing): one plan catalog for /, /pricing and the backend; add missing industry pages
- `3e164e30` 2026-12-15 feat(flow): new stages no longer require a QR scan to start
- `2df06c7a` 2026-12-15 fix(site): polish after the browser check
- `ad1a6071` 2026-12-15 fix(prisma): repair the migration chain so migrate dev and deploy both replay cleanly
- `cf46e520` 2026-12-15 feat(signup): keep the plan picked on /pricing through sign-up and onboarding
- `9bcf830a` 2026-12-15 feat(rbac): branch-scope journey and visit-step routes
- `fbc5607a` 2026-12-15 fix(rbac): scope the ids inside journey request bodies, not only the path
- `273a7b8b` 2026-12-15 fix(deploy): restart the backend replicas on crash or reboot; untrack prod SSH creds
- `e5f0ab98` 2026-12-15 fix(pricing): align the shared plan catalog with the live plan prices
- `d9d693a3` 2026-12-15 docs(audit): add the 2026-12-15 end-to-end audit and the Wave 6A plan
- `f2200515` 2026-12-15 fix(db): keep visit transactions on one connection and bound them
- `3992151e` 2026-12-15 fix(booking): return 409 for a taken slot, stop the wizard loop, rate-limit by real client IP
- `5a53c3a8` 2026-12-15 fix(rbac): branch-scope visit and queue by-id routes, scope customer and team reads, stop invite orphan tenants
- `66568c3c` 2026-12-15 fix(ui): render appointment slots, stop dashboard 404/401 noise, keep /t/<sub> on check-in redirect
- `26f20778` 2026-12-15 feat(6b): share throttler counters via Redis, show the Called state, price invoices by currency, show branch time to customers
- `ec25ad6d` 2026-12-15 fix(my-desk): let staff record payment when completing a ticket is blocked as unpaid
- `923b227c` 2026-12-15 fix(desk): one-click check-in for booked visits, reject early check-in, show online bookings on schedule
- `e75a0098` 2026-12-15 fix(tracker): show Now Serving on the pass when the desk has called a waiting visit
- `cec22694` 2026-12-17 docs(plan): add the Wave 7 plan for the remaining P1 and P2 findings
- `d9d929ff` 2026-12-17 feat(time): add branch wall-clock helpers
- `b7049440` 2026-12-17 fix(time): show and save dashboard times in the branch timezone
- `8738ef2c` 2026-12-17 fix(time): never hand an invalid timezone to Intl
- `1ad3244d` 2026-12-17 fix(payments): collect at check-out by default and let a free flow stay free
- `e5820086` 2026-12-17 fix(checkin): self check-in cannot revive a closed booking or arrive early
- `61504832` 2026-12-17 fix(desk): keep walk-ins off appointment-only services and Called state after refresh
- `5f42959e` 2026-12-17 fix(dashboard): keep edge labels, stop duplicate customers and false plan gate, correct counts
- `e2f358f4` 2026-12-17 fix(customer): only reuse a matching customer within the caller's branches
- `cc0e8477` 2026-12-17 fix(phone): validate public numbers and default the country from the business currency
- `e8ed0629` 2026-12-17 fix(locale): stop false WhatsApp claims, neutral placeholders, several offerings at onboarding
- `0e2056e6` 2026-12-17 fix(tv): one wait estimate for header and list; readable brand-coloured text
- `1c7861e8` 2026-12-17 fix(ui): branch labels, mobile board, docs section pages; run the concurrency suite in CI
- `7eb6ef3e` 2026-12-17 ci: match the production Postgres version in the concurrency job
- `aea99946` 2026-12-17 test(concurrency): listen once so parallel requests are not reset
- `c3f95104` 2026-12-17 fix(offerings): do not open the connector editor on lines with no stage behind them
- `1bb00fd0` 2026-12-17 fix: keep WhatsApp booking check-in, branch-zone phone codes, all-branch day view
- `4ac4da14` 2026-12-17 fix: honest check-in code errors, non-blocking blueprint push, readable TV ticker
- `2196c6d2` 2026-12-17 fix(calendar): keep a full day in view when a branch has no opening hours
- `b927f01c` 2026-12-17 ci: build the shared package before the backend job
