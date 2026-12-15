# Qmova: end-to-end product evaluation (localhost)

**Date:** 2026-12-15
**Branch:** `wave-5` (based on `wave-4`)
**Stack:** `./start-local.sh` (Postgres, Redis, Evolution, NestJS on :3000, Next.js on :3001)

**Method.** Three parallel audits drove a headless Chromium browser at 1440×900 and 390×844, each with its own test business:

- **6-step end-to-end check:** Audit Clinic E2E.
- **Owner/admin, settings and permissions:** Audit Salon Admin, with branches North and South, an invited MANAGER and an invited STAFF member.
- **Customer flows and stress:** Audit Restaurant Customer, with a yellow brand colour `#FDE047`.

Every bug below was reproduced in the running app. The main claims were then confirmed in source: `visit.controller.ts` has no branch check, the DB pool has `max: 20`, the booking effect re-fires, `usePlan.ts:84` uses the wrong path, and the invoice tax default is `IN 18%`.

**Detailed evidence** (coverage tables, repro steps, file:line) is in this folder:

- [`e2e-6step.md`](./e2e-6step.md)
- [`tenant-admin.md`](./tenant-admin.md)
- [`customer-stress.md`](./customer-stress.md)

Screenshots were saved to `/tmp/claude-1000/s/584708433108/scratchpad/audit/*/shots/`. That location is temporary.

**Not tested** (forbidden or not connected locally):

- Online card payments: Stripe and Paystack keys are **live**.
- WhatsApp sending: no Evolution instance is connected.
- Real email delivery: SES rejects `@example.com`.
- Google reviews and calendar.
- Saving SSO settings.
- Copilot.

---

## 1. Verdict

**Overall: 5.5 / 10. Feature-rich and visually solid, but not yet safe for real multi-branch businesses or busy days.**

Qmova's scope is broader than most SMB queue products. It covers queue, appointments, multi-stage journeys, TV with neural voice, kiosk, white-label portal, analytics, staff desks and super admin. The happy paths mostly work, and the UI is clean and consistent.

Four kinds of problem hold it back:

1. **Concurrency.** About 20 simultaneous bookings take booking down for every tenant. "Start service" can deadlock on itself.
2. **Branch isolation.** A branch-scoped manager can open, edit and start visits in another branch by ID. Staff can read every customer's phone number.
3. **Timezones.** Times show in the viewer's timezone instead of the branch's on the pass, TV, schedule and desk.
4. **Front-desk friction.** Appointment check-in is hidden, the payment gate blocks My-Desk, and wrong locale defaults (India tax, +91, Asia/Calcutta) apply to South African businesses.

The work needed is mostly targeted bug fixing, not redesign.

---

## 2. Six-step end-to-end check

| # | Step | Result | Evidence / main issue |
|---|---|---|---|
| 1 | Sign-up (`/register?plan=growth`), OTP, onboarding wizard, dashboard | ✅ Works | Plan badge shown; `signupPlan=growth` stored; billing shows "Your pick". Wizard allows only **one** offering. Defaults come from the browser (+91, Asia/Calcutta). |
| 2 | Customer booking: walk-in and appointment, OTP, pay at counter, pass | ✅ Works | Q001 and Q002 issued on mobile. Pass shows the **wrong time** (3:00 PM booked, shown 6:30 PM). |
| 3 | Service Desk: check-in, call, start, complete with cash payment | ⚠️ Partly | No check-in button on the desk; check-in only via Scan QR. Check-in jumps to IN_SERVICE then shows a 409 toast. Call next has no visible effect on the desk. |
| 4 | Live tracker updates without reload | ⚠️ Partly | Updates arrive in 1–2 s; 5 trackers open at once all updated. No "Called" state for the customer. A ~22 s lag after Start (unknown outbox event types). |
| 5 | TV and kiosk | ✅ Works (with bugs) | TV calls the ticket in ~1.5 s with voice; privacy modes work. Kiosk issues tickets even for appointment-only services and labels them `WALK_IN`. |
| 6 | Super admin | ✅ Works | All pages load. Tenant 360 page shows "0 staff · 0 users" even with an owner. |

---

## 3. Ratings

| Dimension | Score | Why |
|---|---:|---|
| **Setup / onboarding** | 7 | Short wizard that keeps the chosen plan and installs industry templates. Allows only one offering; defaults ignore the business country; the healthcare template adds a 10-stage journey to a 30-minute consult. |
| **Ease of use (tenant)** | 5.5 | Live Board and walk-ins are fast (1-click stage advance). Appointment check-in takes about 12 actions through the scanner. A paid walk-in takes about 8 actions. The offering editor has about 40 controls. |
| **Visual clarity** | 7 | Consistent design system, light and dark modes, clean public site. Clutter: false "WhatsApp not connected" toasts, cramped mobile Kanban, tracker showing "0 of 3" and "1 of 2" at once. |
| **Business abstraction** | 6.5 | The model (business → branch → service → journey → visit) is strong and general. Leaks: clinical placeholders in a salon, a patch-test stage in Haircut, tax and phone locale not tied to the business country. |
| **Feature relevance** | 8 | Covers what SMB service businesses need (walk-in plus booking, TV calling, kiosk, white-label, staff desks, payments, analytics), more than most competitors. Some features are deeper than SMBs need (64-toggle comms matrix, 10-stage default journeys). |
| **Customer workflow** | 6 | 4-screen booking, OTP and counter pay, reschedule, cancel, `.ics` and Google Calendar export, lookup and self check-in all work. Wrong-timezone times on passes and TV; endless loop when a slot is taken; no phone validation; early check-in allowed. |
| **Tenant workflow** | 5 | Desk, payments, invoices, analytics, CSV and customer merge work. Check-in is hidden; Call next shows no state; online bookings missing from Schedule; "Invalid Date" for every slot in New Appointment; My-Desk cannot finish paid visits. |
| **Staff (My-Desk)** | 5 | Widgets save correctly (notes, prescription, history). The card stays "Called" after Start until reload; no way to record payment (402 dead end); preset assignment broken (`userId` vs `staffId`); the desk link goes to /login. |
| **Settings** | 7 | Well grouped; every saved change kept after reload. Channels and Customer Experience pages are dense; locale defaults are wrong. |
| **Permissions / security** | 3 | Page gating and list scoping work, and journey/visit-step routes are scoped since wave-5. But visit-by-ID routes skip the branch check; staff can list all users and customers; accepting an invite creates an orphan tenant; spoofed `X-Forwarded-For` bypasses the rate limit unless only Caddy exposes the backend. |
| **Real-time** | 7 | Socket and SSE updates in about 1 s across 5 trackers and the TV. Missing Called state; occasional 22 s lag. |
| **Performance / scale** | 2 | 300 concurrent reads: p50 382 ms, p95 463 ms, all 200. **20 concurrent bookings all fail with 500** (DB pool of 20 exhausted inside the booking transaction). One shared SSR rate-limit bucket makes every booking portal show "Unavailable". |
| **White-label** | 6 | CTA text readable on yellow; dark mode fine; no "Qmova" leaks on tenant pages. Brand-coloured text on white is about 1.3:1. |
| **Public website** | 7 | One design system and consistent pricing (R699 / R1,399 / R2,499 / R4,999). `/docs/*` section pages 404; no currency switch (ZAR only). |
| **Error recovery** | 3 | Infinite booking loop (100 joins and 564 OTP requests in 4 s); ORDER stage 409; start-service 500 leaving half-written state; payment 402 shown only as a toast on My-Desk. |

---

## 4. Bugs by priority

### P0: fix before real customers

| ID | Bug | Where |
|---|---|---|
| P0-1 | **About 20 concurrent bookings, on any tenant, all fail with 500 after 5.1 s.** The pool of 20 connections is exhausted because queries inside the booking `$transaction` run on the root client instead of `tx`. The raw Prisma error reaches the public client. | `visit-intake.service.ts:410`, `prisma.service.ts:28` |
| P0-2 | **Booking wizard loops forever when a slot is taken.** The effect re-fires after each error; the backend returns 400 instead of 409 for a taken slot, so the 409 recovery never runs. Locks the customer out via rate limiting. | `booking/[[...slug]].tsx:816-823`, `visit-intake.service.ts:730-743` |
| P0-3 | **"Start service" deadlocks (500 after 5.1 s) on the default Walk-in Dining service.** The row is locked inside a transaction and then written outside it. Leaves `serviceStart` set and customers seeing "IN SERVICE". | `visit-lifecycle.service.ts:101-148` |
| P0-4 | **Branch scope bypass on visit-by-ID routes.** A manager scoped to North gets 200/201 on a South visit for `GET`/`PATCH /visits/:id`, `/start` and `/announce`; `/checkin` and `/resend-notification` are also unguarded. | `visit.controller.ts:79-120` |
| P0-5 | **Booking portal shows "Unavailable" for every tenant once the frontend server hits the rate limit** (100 requests/min per route). SSR does not forward the client IP. | SSR fetch of `/tenant/public/:sub` |
| P0-6 | **Schedule › New Appointment shows "Invalid Date" for every slot.** Slots are objects; the modal treats them as strings. | `CreateAppointmentModal.tsx:536-551` |

### P1: wrong behaviour in core flows

**Timezones**

- Times show in the viewer's timezone, not the branch's: customer pass, passes page, check-in list, TV, Schedule (render and save), desk card and visit sheet. The 3:00 PM booking showed as 6:30 PM in one place and 7:00 PM in another. Custom times and Block time are saved 3.5 h early.

**Check-in and calling**

- No check-in button on the Service Desk; check-in exists only in the scanner.
- Check-in skips Waiting, jumps to IN_SERVICE and leaves `checkInTime` empty.
- The healthcare template's payment-at-check-in blocks check-in. Service settings contradict each other: `paymentMode=NONE`, `requiresPayment=true`, and the editor shows "Free" next to R150.
- Call next shows no state on the desk card or the customer tracker.
- Self check-in page lists the booking but has no check-in button.
- Early check-in is allowed: a booking for tomorrow was checked in today and appeared on today's TV.

**Data and invoicing**

- Online appointments create no `Appointment` row, so Schedule shows "0 Booked".
- Invoices default to India tax (IN 18%, exclusive) for ZA tenants, so totals disagree with the booking.
- A customer submitting an ORDER stage gets 409: `operatorId='CUSTOMER'` violates the FK, so the next stage never starts (`visit-step.service.ts:614`).
- Outbox event types `COMPLETED`, `ACTIVATED` and `PAYMENT_RECORDED` are not handled, which is the likely cause of the ~22 s tracker lag.

**Kiosk and check-in redirect**

- Kiosk ignores walk-in-off services and records `source=WALK_IN` instead of `KIOSK`.
- `/t/<sub>/checkin` with self-serve off redirects to the Qmova marketing home: the `/t/` prefix is dropped at `checkin/index.tsx:34`.

**My-Desk**

- The card stays "Called" after Start until reload.
- Completing a paid visit returns 402 with no way to record payment.
- Preset assignment is keyed by `userId` but read by `staffId` (`my-desk.tsx:43`).
- `/staff-desk/<token>` redirects to /login.

**Permissions and team**

- Staff can read `/users` (all team emails) and `/customers` (all phone numbers) across branches.
- Accepting an invite creates an orphan "My Company" tenant (`auth.service.ts:402`).
- The user's name is never stored in `User.name`, so people show as "Unnamed" and avatars show "AU".

**Dashboard and editors**

- A PlanGate modal from a cached null subscription appears after onboarding. Its "Start Free Trial" button returns 400.
- Journey builder silently drops edge label and condition on linear flows (`VisitFlowTab.tsx:144-160`).
- A recurring appointment series creates a duplicate customer.
- The Start Service modal stays open after a successful manual start.
- Customers › "Add Customer" opens the walk-in queue modal.
- No phone validation (`+123` accepted); phone fields default to the browser's country.
- Tracker contradicts itself ("0 of 3" and "1 of 2" complete). ORDER stage start says "Proceed to the Service Desk".

### P2: noise and polish

- `usePlan.ts:84` calls `/visit?limit=200` (404 on every dashboard page; should be `/visits`).
- Customer pages call `/auth/me` and `/audit/log`, logging about 150 × 401.
- "Failed to start free trial" is logged on every onboarding.
- False WhatsApp messages: "sent via WhatsApp" on kiosk and check-in OTP, a red "not connected" toast on every visit sheet, receipt checkbox ticked by default.
- TV average wait (41 min) contradicts its own list (8 and 16 min).
- Ticket numbers collide across branches (Q001 in both).
- Clicking an appointment calls `GET /visits/<appointmentId>` and gets 404.
- Applying a template re-publishes a paused flow.
- Super admin shows 0 staff/users per tenant and 0 visits per flow.
- `/docs/*` sections 404; brand-coloured text contrast about 1.3:1; mobile Kanban hides the Waiting column.

---

## 5. What already works well

**Customer**

- Booking happy path with email OTP and pay at counter.
- Reschedule and cancel.
- `.ics` and Google Calendar export.
- Lookup with an anti-enumeration response.
- Geofence denial messages.
- Raw `Visit.id` rejected (403) on public endpoints.
- Kiosk keypad, in both phone and email modes.

**Real-time**

- About 1 s socket/SSE updates to 5 trackers at once.
- TV call with neural voice in about 1.5 s.
- All three TV privacy modes.

**Tenant**

- Walk-ins, 1-click stage advance, the 402 payment gate with cash recording, and invoices.
- Analytics with CSV export, payments filters, customer merge, setup guide, display picker.
- Journey builder: all 8 stage types save.
- Every settings section kept its saved change after reload.

**Permissions**

- Page gating per role works.
- List scoping works.
- Journey and visit-step routes return 403 across branches (wave-5).
- Billing, payments and refunds are closed to staff.

**Platform**

- Migrations replay cleanly.
- 771 backend tests, 85 frontend tests and the production build pass.
- Read throughput is healthy: p95 463 ms at 300 concurrent requests.

---

## 6. Recommended fix order

1. **Concurrency and data safety (P0-1, P0-3, P0-2):**
   - Move every query in the booking and start transactions onto `tx`.
   - Return 409 for a taken slot.
   - Stop the wizard's auto re-fire after an error.
   - Raise `DB_POOL_MAX` and map Prisma errors to clean messages.
   - Add a load test of 50 concurrent bookings to CI.
2. **Branch isolation (P0-4, staff reads):**
   - Add a visit-ownership branch check, the same pattern as `VisitStepService.assertVisitInScope`, to every `visits/:id*` route.
   - Scope `/customers` and `/users` for MANAGER and STAFF.
   - Stop invite acceptance from creating a tenant.
3. **Timezones:**
   - One `formatInBranchTz(date, location.timezone)` helper used by passes, TV, Schedule, the desk and the check-in list.
   - Parse custom times in branch time.
4. **Front desk:**
   - A check-in button on the desk card and visit sheet that goes to WAITING.
   - A visible Called state.
   - Record payment on My-Desk.
   - Fix the `staffId` preset key, and either build the desk-token login or remove the link.
5. **Locale from tenant country:**
   - Phone prefix, timezone, tax (ZA 15% inclusive) and currency set from the onboarding country.
   - Industry-neutral placeholders.
   - Allow several offerings in onboarding.
6. **Rate limiting:**
   - Forward the client IP from SSR.
   - Trust `X-Forwarded-For` only from Caddy.
   - Make sure the backend port is not publicly exposed.
7. **P2 cleanup:** the `/visit` → `/visits` path, unnecessary 401 calls, false WhatsApp copy, the TV wait formula, per-branch ticket prefixes, and the super-admin counts.

---

## 7. Test data left in the local database

- **Businesses created:** Audit Clinic E2E, Audit Salon Admin (granted the Plus plan through super admin to allow 2 branches), and Audit Restaurant Customer (about 39 visits, geofence enforced, TV set to ticket-only).
- **Orphan business:** "My Company" (`79a90635-5c57-4895-af52-0353d27251ae`), created by the invite-acceptance bug.
- **Super-admin user:** `audit.superadmin@example.com`, attached to the existing super admin's business.
- **Changed visit:** South visit "Sam" left IN_SERVICE by the branch-bypass probe.

No pre-existing tenants were modified, and no application source was changed by the audit.
