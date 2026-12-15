# e2e-6step — Qmova end-to-end run (2026-12-15, ~12:40–13:05 UTC)

Tenant created: **Audit Clinic E2E** (`63a22095-d443-49a0-b447-3419a3f7d58f`, subdomain `audit-clinic-e2e`), owner `audit.e2e.owner@example.com` / `AuditPass123!`.
Tickets: Q001 web walk-in (Wendy), Q002 web appointment 15:00 SAST (Andy), Q003 kiosk phone, Q004 kiosk email, Q005 kiosk on appointment-only service.
Evidence: screenshots `/tmp/claude-1000/s/584708433108/scratchpad/audit/e2e/shots/`, browser events `/tmp/claude-1000/s/584708433108/scratchpad/audit/e2e/events.log`, live-tracker change log `/tmp/claude-1000/s/584708433108/scratchpad/audit/e2e/watch.log`.
Note: headless browser timezone was Asia/Calcutta (IST, +05:30); branch timezone Africa/Johannesburg (+02:00). This exposed several timezone bugs.

## 1. Coverage

| Step / page | Result | Evidence |
|---|---|---|
| `/register?plan=growth` plan badge | Works | "Growth plan · starts with a 14-day free trial" (01-register.png) |
| Signup email OTP | Works | Redis `otp:signup:*` → verify → `/onboarding?plan=growth` |
| Onboarding step 1 (business, ZA phone, TZ, Healthcare → GP) | Works | 01e/01f; subtype picker appears after industry |
| Onboarding step 2 (first offering 30 min, R150, bookable, walk-in off) | Partly | Only ONE offering possible in wizard; 2nd service had to be created in Offerings (01g) |
| Onboarding step 3 share (link, QR, AI stages optional) | Works | 01i-step3.png |
| Welcome modal (3 steps) + Plan modal + 3-step tour | Works | 01k-modal0..3, 01m-tour1..3 |
| DB `personalSettings.signupPlan` | Works | `"signupPlan": "growth"` |
| Billing → Upgrade Plan → Growth "Your pick" | Works | 01o-planpicker.png |
| Offerings → Create Service (walk-in, 10 min, R50) | Works | `/dashboard/offerings/new` → saved |
| Customer booking walk-in (390×844) | Works | 4 steps + email OTP → `/t/audit-clinic-e2e/booking/status`, Q001 |
| Customer booking appointment (slot 15:00) | Works (TZ bug on pass) | Q002, OTP, pass shows 6:30 PM (02k-passes.png) |
| Counter payment prompt in booking | n/a | Review shows "Pay at Counter"; BookingPayment `PENDING_COUNTER/CASH` created automatically |
| Service Desk sees both visits | Works | 03a-desk.png |
| Check-in appointment | Partly | Only via Scan QR → manual "Q002"; blocked until payment; check-in skips straight to IN_SERVICE + error toast (03i) |
| Record CASH payment (sheet + payment gate) | Works | `BookingPayment SUCCEEDED/CASH` for both visits |
| Call Next → Start → Complete (walk-in) | Partly | Call works (TV + TTS), but no visible "Called" state on desk or tracker |
| 10-stage appointment journey to COMPLETED | Works | 8 "Next:" clicks + Complete; steps 1–10 DONE (6 SKIPPED, deferred) |
| Live tracker (no reload) | Partly | see §4 timings; review stars prompt shown on completion (04-A-064.png) |
| TV `/tv/<tenantId>` | Works | NOW CALLING Q003 after desk Call next (05k-tv-called.png); audio pill dismisses; `/tts/announce` 200 |
| Kiosk phone mode via touch keypad | Works | Q003 (05e) |
| Kiosk email mode | Works | Q004 (05g); service/queue picker visible in email mode |
| Schedule page shows online appointment | Broken | "0 Booked · 5 Walk-ins"; Appointment table has 0 rows for tenant |
| Super admin: overview, tenants, 360 (4 tabs), pricing, 4 analytics pages, growth, system | Works | 06-*.png; only errors: 401 `/auth/me`, `/audit/log` on login page |
| Service Desk at 390×844 | Partly | Kanban scrolls horizontally, cards cut off (03u-desk-mobile.png) |

## 2. Bugs

**P1-1 Desk "Check In" skips the Waiting state and fires a conflicting Start.** Repro: Service Desk → Scan QR → Token ID `Q002` → Lookup → "Check In / Clear Attendance". Result: stage 1 DONE, stage 2 ACTIVE, visit `IN_SERVICE` with `checkInTime` NULL. The UI then calls `POST /visits/<id>/start` → 409 "Cannot start serving a visit that is in service.", shown as a red error toast (03i-checkedin.png). The customer never sees Checked-in/Waiting.

**P1-2 No check-in action on the Service Desk itself.** The VisitSheet footer has only Record payment / Edit / Announce / Start, plus a More menu with No-show and Cancel. Check-in exists only in `components/ScannerInterface.tsx:670,712`. A receptionist has to open Scan QR and type the ticket ID.

**P1-3 Check-in is blocked until payment when the flow `paymentTiming=CHECKIN`.** The onboarding-created healthcare flow defaults to this, so the scanner shows "PAYMENT REQUIRED BEFORE SERVICE … Go to Service Desk — Record Payment". Data is also inconsistent: `Service.paymentMode=NONE` and `requiresPayment=t`, and the offering editor shows "Free" selected while the price is R150.

**P1-4 "Call next" has no visible effect except on the TV.** The card stays in Waiting with no Called badge (03k-called.png). Walk-in tracker W stayed "UP NEXT (#1 IN LINE)" after the call at ~12:51:30 (watch.log). Call next also opens a queue picker first because every service has its own queue, and the picker names are truncated ("Doctor Consultation's que…").

**P1-5 Times use the browser timezone, not the branch timezone, on several surfaces.** The appointment was booked for 15:00 Africa/Johannesburg; the booking slot page correctly shows "Africa/Johannesburg". The customer `booking/status` pass shows "6:30 PM", and so do the Service Desk card ("06:30 PM"), the VisitSheet stage times and the TV clock. `/customer/status/<token>` correctly shows 3:00 PM. Customers and staff in another timezone see the wrong time.

**P1-6 Online appointments are not in the Schedule.** The public booking created a Visit with `appointmentId` NULL and zero `Appointment` rows. `/dashboard/appointments` shows "0 Booked · 5 Walk-ins" and an empty 3 PM slot (03t-schedule.png).

**P1-7 The kiosk issues walk-in tickets for an appointment-only service.** "Doctor Consultation" has walk-in off (`communicationConfig.walkInEnabled=false`), yet the kiosk lists "Doctor Consultation's queue" and issued Q005. Kiosk visits are also stored with `source=WALK_IN` instead of `KIOSK`.

**P1-8 The tracker update after Start lagged about 22 s.** Start was clicked ~12:52:28; tracker W showed "CURRENTLY IN SERVICE" at 12:52:50. Check-in (12:50:19→12:50:20) and Complete (12:52:51→12:52:52) were near-instant. A likely related backend warning: outbox types written by `visit-step.service.ts:~1719` (`type: eventType`, i.e. StepEventType `COMPLETED`/`ACTIVATED`) and `:1941` (`PAYMENT_RECORDED`) are not handled in `tasks/outbox-processor.service.ts:289`. Log: `WARN: Unknown outbox event type: COMPLETED` ×14, `ACTIVATED` ×2, `PAYMENT_RECORDED` ×2.

**P2 issues**
- `GET /visit?limit=200` returns 404 on every dashboard page (`frontend/src/hooks/usePlan.ts:84`; the route is `/visits`). 19× in the backend log.
- Customer pages (tracker, pass, login) call `/auth/me` and `POST /audit/log` and get 401 each time, about 150× in the log (`components/AuthContext.tsx:40`, `components/TrackingProvider.tsx:28`).
- `ERROR: Failed to start free trial for tenant 63a22095… on onboarding completion` (`backend/src/auth/auth.controller.ts:899`). The trial was already started at tenant creation, so this error is logged on every onboarding.
- Onboarding "Your name" is not prefilled from signup. Phone country and timezone default to the browser's (IN/Asia/Calcutta). Booking-portal phone also defaults to +91 for a ZA tenant. The phone is saved as `"+27 600000001"` (with a space).
- The share step says customers can "book … or join your queue" even though walk-in was turned off.
- The healthcare GP pack attached a 10-stage journey (insurance, diagnostics, a deferred 24 h "Await Results", pharmacy) to a simple 30-min consultation. Completing it took 8 extra clicks.
- An error-styled red toast "WhatsApp is not connected…" appears every time a VisitSheet opens. The record-payment "Send receipt on WhatsApp" box is checked by default. The kiosk says "Confirmation was also sent via WhatsApp" although WhatsApp is not connected.
- The scanner shows "ZAR 150.00 (NONE)" after a CASH payment was recorded.
- TV "ESTIMATED WAIT ~41.2 mins" contradicts its own list (#2 ~8.2m, #3 ~16.4m) for 10-min services. The TV shows full names by default for a healthcare tenant (FULL_NAME privacy mode).
- Super admin 360: "0 staff · 0 users" although the owner exists; "Time on Platform 1d" for a tenant created today; "Booking Flows … 0 visits" on both flows although 5 visits exist.
- Plan copy: Basic says "Under 100 tickets/day" but lists "1,000 tickets/day".
- Onboarding industry icons: Events uses a fork/knife icon, and Automotive and Logistics share the truck icon.
- Dev only: a webpack HMR full reload replaced the open trackers with raw `__NEXT_DATA__` JSON for about 5 s, then "Booking Portal … Powered by Qmova" during the reload (watch.log 12:53:13). This is likely dev-server only.

## 3. UX notes
- Clicks per task. Walk-in Call→Start→Complete takes 4 clicks (Call next, pick queue, Start, Complete). With the payment gate it takes 7: add Record Payment Now, Cash and Confirm; Confirm auto-completes, which is good. Appointment check-in takes 8 or more: Scan QR, type ticket, Lookup, blocked; close; open card, Record payment, Cash, Confirm; Scan QR, type, Lookup, Check In. Then 9 clicks to finish 10 stages.
- Customer booking: 4 screens plus OTP, clean at 390 px with ≥44 px targets. Slot chips are grouped Morning/Afternoon with past slots disabled. Email OTP was used automatically because WhatsApp is not connected.
- Onboarding is fast (about 2 min) but creates only one offering. Adding the walk-in service needed Offerings → Create Service, which was slow to compile on first click in dev.
- The modal stack after onboarding (Welcome 3 steps, Plan modal, then a 3-step tour) is 7+ clicks before first use.
- The Service Desk Kanban on mobile needs horizontal scrolling. The empty Booked column takes the whole first screen.

## 4. Real-time timeline (tracker pages open without reload, watch.log)
- 12:50:19 desk check-in → tracker A "CURRENTLY IN SERVICE" at 12:50:20 (skipped Waiting, see P1-1).
- ~12:51:30 Call next (Q001) → tracker W unchanged; TV announced.
- 12:52:28 Start → tracker W "IN SERVICE" at 12:52:50 (P1-8).
- 12:52:51 Complete (after cash) → W "Fulfilled ✓" plus "RATE YOUR EXPERIENCE" stars at 12:52:52.
- ~12:53:55 appointment complete → A "Fulfilled ✓ 10 of 10 stages", stars plus receipt PDF link.
- TV: Call next → "NOW CALLING Q003" within ~1.5 s, TTS 200.

## 5. Ratings
- Setup/onboarding: **7/10**. Smooth signup→OTP→3-step wizard and the plan carries through. Held back by one offering only, an oversized auto-template, and browser-based defaults.
- Tenant daily workflow: **5/10**. Walk-in flow fine, but appointment check-in is hidden in the scanner, blocked by payment, jumps to In Service with an error toast, and the Schedule misses online bookings.
- Customer workflow: **7.5/10**. A clear 4-step booking, OTP, pass and live tracker with a review prompt. Wrong time on the pass and a +91 default phone.
- Real-time reliability: **6/10**. Most transitions within 1–2 s and TV/TTS solid. The Called state is not shown and Start lagged about 22 s.
- Visual clarity: **7/10**. Consistent, clean UI. Error-red WhatsApp toasts, cramped mobile Kanban, a contradictory TV ETA.
- Overall end-to-end readiness: **6/10**. The whole story completes, but the receptionist's appointment path and timezone handling need fixes before real clinics use it.

## Not tested / limits
- WhatsApp channel (not connected); online payment (forbidden); email delivery (SES rejects `@example.com`, logged as ERROR).
- Smart Google Review (no Place ID): the web stars prompt was seen, but no ReviewRequest was created.
- My-Desk, multi-location, Copilot.
- Onboarding at 390 px.
- The backend log also contains other auditors' traffic; only lines tied to my tenant, visits or flows are attributed above.
