# customer-stress — Qmova customer-facing flows + stress audit

Tenant created for this audit: **Audit Restaurant Customer** (subdomain `audit-restaurant-customer`, tenant `39e2bbc9-4772-4e49-b219-b94a2af3294a`). Owner: `audit.custstress@example.com`. The tenant is Food / Dine-in, has 1 location (Africa/Johannesburg) and these services:
- Walk-in Dining: created by onboarding, with the 10-step food blueprint that includes an ORDER stage.
- Table Reservation: appointment, capacity 1, R50, counter pay. Has intake fields (Party size required, Occasion dropdown) and a journey FORM, then ORDER, then SERVICE, then CHECK_OUT.
- Takeaway Counter: walk-in.

Brand colour is set to `#FDE047` through Settings, Customer Experience. Self-serve and geofence (250 m) were enabled through the API for the check-in tests.
Scripts, outputs and screenshots are in `/tmp/claude-1000/s/584708433108/scratchpad/audit/customer/` (screenshots are in `shots/`).

## 1. Coverage

| Page / flow | Result | Evidence |
|---|---|---|
| Register, signup OTP, 3-step onboarding | Works | Workspace created in about 6 clicks. The subdomain check logs a red 404 console error on every keystroke (`GET /tenant/public/<sub>` 404). |
| Settings: brand colour #FDE047 | Works | `branding = {"enabled":true,"primaryColor":"#FDE047"}` |
| Public site: 24 routes at 1440 and 390 | Works | All return 200 with no horizontal overflow. Every public page logs 2 × 401 (`/auth/me`, `/audit/log`). `/support` gets a 404 on `/noise.png`. |
| Internal link crawl (76 links from `/`, `/pricing`, `/features`, `/docs`, `/for/*`, footer) | Partly | `/docs/product`, `/docs/api`, `/docs/trust`, `/docs/legal`, `/docs/compliance`, `/docs/help`, `/docs/release-notes` and `/docs/internal` all 404. `/for/education`, `/for/restaurants` and `/for/retail` now return 200 (the earlier audit item is fixed). |
| `/pricing` and the pricing section on `/` | Partly | Plan CTAs keep `?plan=basic\|growth\|plus`. There is **no currency switcher**: only ZAR shows (R699, R1,399, R2,499, R4,999), even with a browser in Asia/Calcutta. |
| Booking: single walk-in (390) | Works | Phone only, 6 taps from service to ticket, Q001 issued. |
| Booking: scheduled appointment plus intake form plus email OTP plus counter pay | Works | Required "Party size" blocks with native validation. A wrong OTP shows "Invalid or expired OTP". The right OTP (read from Redis) books Q002. |
| Booking: multi-service cart (appointment + walk-in) | Partly | The review shows both services correctly. Confirm went into an **infinite loop** when the slot was gone (see bug B1). |
| Booking: invalid phone | Broken | `123` is accepted and becomes `+123` on the review step. The server also accepted `+276000001000` (12 digits) and the kiosk stored `600000070`. |
| Booking: empty required fields | Works | Native "Please fill out this field". |
| Booking: slot taken between pick and confirm | **Broken** | Infinite request loop, page stuck on "Confirming your booking…" (B1). |
| `/t/<sub>/booking/status` (passes) | Partly | Shows QR and Live status. Times are in **device** timezone (B6). Low-contrast brand text. |
| `/customer/status/<token>` tracker | Partly | Check-in works, geofence works, running-late works. Progress widgets contradict each other (B8). |
| Reschedule modal | Works | Branch timezone, moved Q083 to 17 Dec 11:00. |
| Cancel | Works (with copy bug) | "2 of 2 stages fulfilled before closure 100%" on a cancelled visit with 0 completed stages. |
| `.ics` and Google Calendar | Works | White-labelled PRODID, correct UTC DTSTART, VALARM -30m. |
| `/public/ticket/<token>` | Works | Raw `Visit.id` gets 403 with a "link outdated" message (good). The cookie banner (z-90) covers the bottom actions until it is dismissed. |
| FORM stage `/form/<token>/<stepId>` | Works | id≠name handled, `{"allergy":"Peanuts","seat":"Patio"}` saved. Note that the stage formConfig must be `{fields:[…]}`. A bare array is accepted by the API but renders "No additional questions". |
| ORDER stage on the tracker | **Broken** | Returns 409 to the customer, the bill total is wrong and tax is 18% (B3, B4). |
| Self check-in `/t/<sub>/checkin` | Partly | It redirected to the Qmova marketing home while self-serve was off (B9). With self-serve on, OTP works (code read from `CheckInOtp`), but there is **no check-in button** for an appointment when `requireManualCheckIn=false` (B10). The UI claims the code was "Sent via WhatsApp" when WhatsApp is not connected. |
| Geofence denial (tracker) | Works | "You appear to be 1261386m away … move within 250m". Denied permission shows "Location permission is required…". |
| `/customer/lookup` | Works | A lone `+` is blocked on the client. A valid number gets the generic anti-enumeration message plus troubleshooting tips. |
| Kiosk `/kiosk/<tenantId>` (1440) | Partly | Ticket Q106 issued. Queue names show internal labels ("Walk-in Dining's queue"). It claims "Confirmation was also sent via WhatsApp" (WhatsApp is not connected). A number without a prefix is stored as-is. |
| TV `/tv/<tenantId>` in FULL_NAME, MASKED_NAME and TICKET_ONLY | Works | FULL_NAME shows names. MASKED_NAME shows `A***t O.`. TICKET_ONLY shows no names. Slot times use the device timezone, and the ticker is yellow on cream. |
| White-label contrast on #FDE047 | Partly | CTAs use dark text, so they are fine. Brand-coloured **text** fails badly: "Reschedule" 1.32:1, status "Scheduled"/"Waiting" 1.26:1, ticket number, "Total: R0.00", "Open Full Ticket Tracker". |
| Dark mode | Works | Booking, tracker and passes are readable. |
| Live sync, 5 tabs (3 tracker + 2 passes) | Works | IN SERVICE seen after 772 ms on the trackers and 1025 ms on the passes. COMPLETED seen after 539 ms and 793 ms. |
| Load, 300 concurrent GETs | Partly | See section 5. |
| Race, 20 parallel bookings for the same slot | **Broken** | All 20 return 500 after 5.1 s (B2). |

## 2. Bugs

### P0

**B1. The booking wizard loops forever when confirm fails with 400; it requested OTP 564 times in about 4 s.**
- Repro: pick Table Reservation at 22 Dec 14:30, fill in contact details and reach Review. In the background, book the same slot through the API, then press Confirm Booking.
- Result: the page is stuck on "Confirming your booking…" with no error. The browser sent **100 × `POST /public-visit/join-multiple` (400 "The selected time slot is outside of operational hours or invalid for service Table Reservation")** and **564 × `POST /token/request-otp` (464 of them 429)**. The customer's IP is then throttled.
- Cause: the `useEffect` at `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx:816-823` re-fires `triggerJoinSequence()` whenever `step===5 && !otpSent && !loading`. The error path sets `loading=false` and leaves step 5, so it fires again. Earlier, a normal booking also sent a duplicate `request-otp`.
- Contributing backend cause: `visit-intake.service.ts:730-743` returns 400 (not 409) for a taken slot, because `getAvailableSlots` is checked before `claimSlot`. The wizard's 409 recovery (`[[...slug]].tsx:932-960`) therefore never runs.

**B2. Twenty concurrent bookings, on any slot or even walk-ins, all fail with 500 after 5 s, because the DB pool deadlocks.**
- 20 parallel `join-multiple` requests for the same slot (capacity 1): `{"500":20}`, wall 5103 ms. Error: "Transaction API error … timeout for this transaction was 5000 ms". Repeated twice.
- 19 in parallel: `{"201":1,"409":18}`, which is correct, so `claimSlot` itself works. 10 → 1+9, 5 → 1+4, 2 → 1+1.
- 20 parallel bookings on **different** slots: `{"500":20}`. 25: `{"500":25}`. **20 parallel walk-ins** (Takeaway, no slot lock): `{"500":20}`. 15 walk-ins: all 201 in 160 ms.
- Cause: the pool has `max: 20` (`backend/src/prisma/prisma.service.ts:28`). Inside `this.prisma.$transaction` (`visit-intake.service.ts:410`), queries go through the root client, not `tx`: `serviceService.getAvailableSlots` (:730), `isServiceOpen` (:758), `subscriptionService.checkLimit` (:778), `generateNextToken` (:623) and `visitStepService.instantiateStepsForVisit` (:830). With 20 open transactions every connection is held, so those queries can never get one. The pool is process-wide, so a 20-person QR rush **across all tenants** takes down booking. The raw Prisma error text is also returned to the public client.

**B3. "Start service" on the default Walk-in Dining service always takes 5.1 s and returns 500.**
- Repro: create a walk-in for Walk-in Dining (food blueprint flow), then call `POST /visits/:id/start` as owner. Result: 500 after 5097 ms (reproduced on Q001 and Q107). On a service with a simpler flow (Takeaway, Q106) it returns 201 in 95 ms.
- Cause: in `visit-lifecycle.service.ts:101-148`, `startService` locks the Visit row in `tx`, then `visitStepService.activateFirstPendingStep` / `instantiateStepsForVisit` write the same row through the root client. That self-deadlocks until the tx timeout, then the outbox insert fails (`tx.outboxEvent.create`, line 148). Writes are left partial: `serviceStart` is set and sockets already said "IN SERVICE".
- Impact: the service-desk "Start" fails for a business's first, onboarding-created service.

**B4. The tenant booking portal shows "Unavailable – Unable to load." whenever the frontend server's IP is rate-limited.**
- `getServerSideProps` fetches `/tenant/public/:sub` from the Next server without forwarding the client IP (`booking/[[...slug]].tsx:46-52`, `checkin/index.tsx:30`). The global throttler is 100 requests per 60 s per IP per route (`app.module.ts:116-121`).
- So every SSR portal hit, for all tenants, shares one bucket. Reproduced: after 100 calls to `/tenant/public/<sub>`, `/t/<sub>/booking` rendered "Unavailable / Unable to load." and `/checkin` returns `notFound`. Evidence: `shots/EVIDENCE-portal-unavailable-when-throttled.png`.
- In production that is about 100 portal views per minute platform-wide.

### P1

- **B5. A customer ORDER submission returns 409 and leaves the visit half-advanced.** `POST /public-visit/<token>/submit-order/<stepId>` → 409 "This record is still used elsewhere and cannot be removed." Postgres reports `Visit_operatorId_fkey … Key (operatorId)=(CUSTOMER)`. The step is saved as DONE and the invoice is generated, but the next step is not activated. Cause: `visit-step.service.ts:614` excludes only `'SYSTEM'` from `operatorId`, while `submitOrder` passes `'CUSTOMER'` (:1849).
- **B6. A new ZA tenant gets Indian GST invoices.** `invoice.service.ts:109-113` defaults `taxConfig` to `{country:'IN', defaultTaxRatePercent:18, taxInclusive:false}`. INV-2026-0001: subtotal 22900, tax 4122 (18% exclusive), total 27022. Booking review showed "VAT (15% Incl.) R6.52 / R50.00".
- **B6a. The tracker bill contradicts itself.** After the order it shows "Base Services ZAR 229.00, VAT ZAR 41.22, **Total Due at Counter ZAR 50.00**", so the ordered items are missing from the total.
- **B7. Timezone mismatch.** The booking wizard, the tracker and the reschedule modal use branch time (15:30). `/booking/status` passes, the `/checkin` booking list, the TV slot chips and "Closed at" all use the **device** timezone. The same booking shows as "7:00 PM" on an IST device. Visitors with a phone in another zone see the wrong time.
- **B8. The tracker's progress widgets contradict each other.** "SERVICE PROGRESS (0 OF 3 COMPLETE)" with "Dietary Form UPCOMING" sits next to "Your Journey Itinerary 1 of 2 stages completed, Dietary Form Done". The ORDER stage activating flips the visit to IN_SERVICE, and the hero says "Currently in service – Proceed to the Service Desk" while the guest is pre-ordering starters.
- **B9. `/t/<sub>/checkin` with self-serve off redirects to `/booking` on the root domain, which lands on the Qmova marketing home.** At `checkin/index.tsx:34`, `context.resolvedUrl` is the rewritten `/_tenant/...` path, so the `/t/` prefix check fails.
- **B10. Self check-in lists an appointment but gives no way to check in** when `service.requireManualCheckIn=false` (`checkin/index.tsx:595`). The tracker for the same visit offers "I've Arrived • Check In". The two surfaces disagree.
- **B11. Customers can check in days early.** `POST /public-visit/<token>/confirm` set a booking for tomorrow 11:30 to CHECKED_IN today (Q086). It then shows on today's TV "in 1217m" and takes a live queue position. There is no time-window guard.
- **B12. No phone validation, on the client or the server.** `+123`, `600000070` (no country code) and a 12-digit +27 number were all accepted and stored. All phone inputs default to the **browser's** country (India flag for a ZA tenant) rather than the tenant's country.
- **B13. False delivery claims.** Check-in OTP says "Sent via WhatsApp to +276••••0002" and the kiosk says "Confirmation was also sent via WhatsApp", but WhatsApp is not connected.
- **B14. `hooks/usePlan.ts:84` calls `GET /visit?limit=200`, which 404s** (the route is `/visits`). Plan usage counts therefore fall back to `[]`.
- **B15. `PATCH /tenant/me` → 500** (it should be 400 or 404).

### P2
- Brand-colour text on white fails WCAG: "Reschedule" 1.32:1, "Scheduled"/"Waiting" 1.26:1, ticket number, "Total: R0.00", the "Open Full Ticket Tracker" link, and the TV ticker. CTAs correctly switch to dark text.
- At 390 px the cookie banner (`z-[90]`) covers the bottom actions of `/public/ticket` (".ics" could not be clicked until it was dismissed).
- Tap targets under 44 px: the inline "Pick Time Slot" link is 84×16. On `/checkin` the phone input is 276×24 and the country select is 34×24. The step pills are 36 px high.
- "Powered by Qmova" and the Qmova TV logo show on the trial tenant. This may be intended because whiteLabeling is plan-gated. The kiosk shows auto-generated queue names.
- The geofence error shows "1261386m"; it should be formatted as km.
- `/docs/*` section index pages 404, and `/docs/internal/documentation-style-guide` is public.
- Pricing copy contradicts itself: Basic says "Under 100 tickets/day" but also "Up to 1,000 bookings and walk-ins a day".
- `/support` 404s on `/noise.png`. Every public page logs 2 × 401 in the console.
- The default food-blueprint hours (Mon–Fri 09:00–17:00, closed weekends) are odd for a restaurant.
- `paymentMode` cannot be set through `PATCH /service` ("property paymentMode should not exist") even though `service.service.ts:194` reads it.
- The service cards say "No wait · Open now" while the TV showed 5 in line, "~160 mins".
- Display IDs skip numbers (Q086→Q091→Q103), because failed transactions still consume the Redis sequence.

## 3. UX notes
- Walk-in takes 6 taps from the portal to a ticket. An appointment takes about 9 taps plus OTP. The flow is clear, with the branch timezone shown on the picker.
- The tracker is very long on mobile: about 2,100 px, with 3 overlapping status areas (hero, "Service progress", "Journey itinerary") and 2 live pills ("Live · 6s ago" twice).
- The FORM/ORDER pre-arrival stages stay "UPCOMING" until check-in, so a guest cannot pre-order from home.
- The full calendar is the default on mobile and the 14-day strip is hidden behind a toggle. The slot grid shows about 32 chips at once.
- The X-Forwarded-For header is trusted (`trust proxy 1`): 300 requests with a spoofed XFF all returned 200. That is safe only if the backend port is never reachable except through Caddy.

## 4. Ratings
- **Customer booking ease: 6/10.** The happy path is quick and clear. The slot-taken path hangs forever.
- **Mobile ergonomics: 6/10.** It uses 48 px CTAs, 16 px inputs and a sticky footer. Some small tap targets remain, the cookie banner covers actions, and the tracker is very long.
- **Trust / wait psychology on the tracker: 4/10.** Live updates arrive within 1 s. But the progress widgets contradict each other, it says "Proceed to service desk" during pre-ordering, it shows device-timezone times, and it makes false "sent via WhatsApp" claims.
- **White-label quality: 6/10.** CTA contrast is computed correctly, and dark mode and the `.ics` are white-labelled. Brand-coloured text drops to about 1.3:1 on a light brand.
- **Error recovery: 3/10.** There is an infinite loop on slot loss, an ORDER 409, start-service 500s, and raw Prisma errors returned to customers.
- **Performance under load: 2/10.** GET p50 is about 380 ms for 300 concurrent requests, but 20 concurrent bookings fail completely, and SSR shares one throttle bucket.
- **Public website / marketing clarity: 7/10.** It is consistent and has no broken `/for/*` pages. There is no currency switch, the docs section pages 404, and some copy contradicts itself.

## 5. Load numbers (local, single IP)
- 300 mixed GETs at once (`/public/plans`, `/tenant/public/<sub>`, the service list, slots and available-dates): **all 200, p50 382 ms, p95 463 ms, max 472 ms**. The next burst returned 200×200 and 100×429. Bursts after that were all 429.
- 300 at a single endpoint: 100 × 200 then 200 × 429 for each one. p50 / p95 (including the fast 429s):
  - plans 299 / 374 ms
  - tenant 211 / 284 ms
  - services 475 / 616 ms
  - slots 244 / 414 ms
  - available-dates 207 / 258 ms
- The limit is **100 requests per 60 s per IP per route** (`x-ratelimit-limit: 100`), and `join-multiple` uses the same global limit.

## 6. Not tested / caveats
- No card or online payment, by rule. The payment step was only reachable as Pay at Counter, because the tenant has no Stripe or Paystack account.
- The WhatsApp OTP path could not be tested because WhatsApp is not connected. Phone-only bookings skip OTP entirely in that state (by design: `request-otp` returns `bypassOtp: "No active OTP channel configured"`).
- The booking-status PNG "Download" did not produce a download in headless Chromium.
- Other auditors were using the same backend at the same time. The B2 and B3 timings reproduced several times, at 5.1 s each time.
- Data this audit left behind:
  - About 45 test visits on the Audit tenant.
  - Q002 and Q107 in odd states.
  - `customerExperience.geolocation.enforceCheckinRadius=true` and `tvPrivacyMode=TICKET_ONLY` are still set.
