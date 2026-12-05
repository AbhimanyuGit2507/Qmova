# 06 — Market Research & Competitive Strategy Audit (Qmova)

**Persona:** B2B SaaS Strategy Director & Competitive Intelligence Lead
**Scope:** Market, positioning and packaging only. Every claim about Qmova cites code I opened. All paths are relative to the project root. Anything I did not open is marked `UNVERIFIED`.
**Date of audit:** 2026-12-04
**Method:** Clean-slate code read (no prior audit, plan, roadmap or `docs/` material was opened), plus web verification of competitor pricing and capabilities.

---

## 0. Executive verdict (one paragraph)

Qmova has a better engine than its marketing, and a better marketing story than its packaging. The engine (one visit pipeline that takes both walk-ins and checked-in appointments, multi-step journeys with waiting periods and collection steps, and a cost-aware WhatsApp + Web Push cascade) is a credible wedge against Waitwhile, Qminder and WaitWell in WhatsApp-first markets (ZA, IN). But today the go-to-market layer leaks credibility everywhere a buyer looks closely. It has a "HIPAA & POPIA compliant" claim that its own Trust Center denies. It ships an SMS "fallback" that is a stub yet logs messages as `SENT` with a cost. It shows two different ZAR price lists depending on whether the backend is up. It markets premium features that have no code behind them. It has no INR or GBP billing. Its refund policy contradicts its own pricing FAQ. And it has a 5% default take-rate on tenant payments that the pricing page never discloses. **Score: 5/10.** That means viable and genuinely differentiated in workflow, but leaky enough that a diligent mid-market or enterprise buyer will walk.

---

## 1. Competitive Matrix (workflow by workflow)

Legend for competitor facts: `[public source, retrieved 2026-12, domain]` or `[analyst estimate]`.

### 1.1 Setup speed (time to first live booking link)

**Qmova (traced from code).** Onboarding is a single 1,957-line page (`frontend/src/pages/onboarding/index.tsx`). The steps are:

1. Step 0: create a workspace or join a team (`:1421-1444`).
2. Step 1: profile. This covers full name, company/workspace name with a live subdomain check, phone with country-code picker, and timezone (`:1445-1502`; country list built at `:47`).
3. Step 2: locations and services. It includes an **"AI Fast-Track Setup"** box: "Describe your business or menu in plain English" (`:1503-1530`). It is backed by `backend/src/ai-setup/ai-setup.service.ts:68-133` (`generateServiceFlow`, `callGemini`, `callGroq`) and by copilot onboarding blueprints in `backend/src/copilot/tools/onboarding.tools.ts:95-184`.
4. Step 3: plan choice, with a `PlanMeter` driven by `GET /onboarding/check-plan-fit` (`frontend/.../onboarding/index.tsx:1612-1640`; `backend/src/onboarding/onboarding.controller.ts:34-36`, `onboarding.service.ts:127` `recommendedPlanId`). A trial checkbox is required.
5. Step 5: provisioning (`:1691-1725`).
6. Step 6: Google, skippable (`:1742-1787`).
7. Step 7: WhatsApp QR pairing, skippable (`:1795-1864`). This is the "Linked Devices" QR, i.e. the Evolution/Baileys path.
8. Step 8: "You're all set!" (`:1871-1890`).

Steps 0–5 involve **five decision screens before go-live**, with no card required. That is realistic for about 5–10 minutes if the AI fast-track works, not "under 3 minutes".

**Miss:** the completion screen (`:1871-1890`) shows counts and a "Go to Dashboard" button, but **not the booking link or QR**. The link lives elsewhere (`frontend/src/components/queue/SharePanel.tsx`, `pages/dashboard/setup-guide.tsx`; contents `UNVERIFIED`). Calendly and Cal.com put the link front-and-centre at the end of signup `[analyst estimate]`.

**Marketing claim:** "live in under 3 minutes" (`frontend/src/pages/index.tsx:36`, `:150`, `:604`; `pages/pricing/index.tsx:59`, `:196`; `pages/for/[vertical].tsx:22`). Plausible only for the AI fast-track happy path. I would not say it in a live demo without a stopwatch.

| Competitor | Setup speed |
|---|---|
| Waitwhile | Self-serve with a Free plan (1 location, 50 visits) `[public source, retrieved 2026-12, help.waitwhile.com]`; minutes to a live waitlist link `[analyst estimate]` |
| Qminder | Free trial, self-serve; iPad kiosk pairing via app `[public source, retrieved 2026-12, qminder.com]`; enterprise is sales-led `[analyst estimate]` |
| WaitWell | Starter about $29/mo, no free trial listed `[public source, retrieved 2026-12, capterra.com]`; onboarding often assisted `[analyst estimate]` |
| Fresha | Self-serve, salon-specific wizard; fast for beauty, irrelevant outside it `[analyst estimate]` |
| Square Appointments | Free plan for 1 location `[public source, retrieved 2026-12, square.com]`; fast if already on Square; **not available in ZA/IN** (help page lists US, CA, AU, UK, ES) `[public source, retrieved 2026-12, squareup.com]` |
| Cal.com / Calendly | Fastest in class: link in about 2 minutes; no walk-in concept `[analyst estimate]` |

**Verdict:** Qmova's AI blueprinting is a genuine edge for multi-step businesses. For a simple booking link it is slower than Calendly, Cal.com and Waitwhile.

### 1.2 Unified walk-in + appointment front desk

**Qmova.** This is the strongest workflow in the code.

- `VisitService.checkInAppointment` (`backend/src/visit/visit.service.ts:1932-2078`) turns an appointment into a visit in the **same queue pipeline** as walk-ins. It allocates a display token (`generateNextToken`), enforces daily and trial caps inside a transaction (`:1987-2000`), and stamps `priority: 10`, `source: 'APPOINTMENT'` (block starting `:2000`).
- The `Visit` model carries `source` (default `WALK_IN`), `priority`, `appointmentId`, `currentStepId` and `flowStatus` (`backend/prisma/schema.prisma:714-767`).
- The front desk merges both. `frontend/src/pages/dashboard/service-desk.tsx:645` detects appointments, `:1176-1200` sorts appointments by `scheduledTime` and walk-ins by `arrivalTime`, and an "Upcoming pool" holds today's not-yet-arrived bookings. `:1006-1047` adds a pending-approval queue for appointment requests.
- Kiosk (`frontend/src/pages/kiosk/[tenantId].tsx:103-190`, join via `/public-visit/queue/:id/join`) and TV display (`pages/tv/[tenantId].tsx`, 1,049 lines) complete the set.

**Caveat:** `service-desk.tsx` is **4,782 lines**. That signals UI density that will hurt a 15-minute demo (see 1.6). The homepage line "intelligently slotting walk-in tickets between pre-booked appointments" (`pages/index.tsx:368`) is backed only by priority weighting and a sort. I found no gap-filling or slot-insertion algorithm (`UNVERIFIED` beyond `service-desk.tsx:1176-1200` and `visit.service.ts:2000-2020`).

| Competitor | Unified desk |
|---|---|
| Waitwhile | "LineSync" merges appointments and walk-ins into one queue `[public source, retrieved 2026-12, waitwhile.com]`. **Parity, not a Qmova win.** |
| Qminder | Walk-in first; appointments supported `[public source, retrieved 2026-12, qminder.com]` |
| WaitWell | Queues "combine appointments and walk-ins" `[public source, retrieved 2026-12, getapp.com]` |
| Fresha / Square | Appointment-first, walk-in as a POS sale; no virtual queue `[analyst estimate]` |
| Cal.com / Calendly | None `[analyst estimate]` |

**Verdict:** table stakes against queue vendors, and a clear win against booking-only tools. Do not position "unified" as unique; Waitwhile owns that word.

### 1.3 Multi-step service journeys (clinics, auto, QSR, government)

**Qmova.** This is the real moat.

- `backend/src/service-flow/industry-templates.ts:1-58` defines `StepTemplateData`. Fields include `WAITING_PERIOD`-style deferrals (`deferredByDays`/`deferredByHours`), `requiresQrScan`, `preventDoubleRedemption`, `entitlementFormula`, `stepPrice`, `concurrentSlots`, `orderItems`/`orderCatalogId` and `outcomeOptions`.
- There are **14 industry blueprints**: healthcare `:59`, F&B `:220`, government `:345`, events `:448`, beauty `:574`, hospitality `:678`, finance `:781`, fitness `:881`, automotive `:970`, logistics `:1069`, education `:1167`, legal `:1268`, retail `:1367`, corporate/HR `:1469`.
- Healthcare runs Medical Aid & Triage Vitals, then Doctor Consultation, then Diagnostic Tests, then a Lab Processing waiting period (`:59-140`).
- Runtime is `backend/src/visit-step/visit-step.service.ts` (1,828 lines; step activation at `:1367-1430` emits `STEP_ACTIVATED`).
- Per-stage notification policy cascades Stage, then Service, then Location, then Tenant (`backend/src/notifications/notification-orchestrator.service.ts:170-177`, `configResolver.resolvePolicy`).
- The frontend mirrors this with 14 industry groups and about 56 sub-industries (`frontend/src/lib/subIndustries.ts:36-588`) and per-vertical terminology (`frontend/src/lib/industryConfig.ts:12-20`, `:195-247`). For example, hospital uses "Patient / Case / Doctor / Clinical Notes".
- There are clinical artefacts too: `Customer` relates to `ClinicalNote`, `Prescription` and `PatientMedicalProfile` (`schema.prisma:492-514`), and `getClinicalNote`/`getPrescription` exist in `visit.service.ts:3496-3541`.

| Competitor | Multi-step journeys |
|---|---|
| Waitwhile | Multi-stage flows and resources exist; positioned for retail, healthcare and government `[analyst estimate]` |
| Qminder | Service lines and transfers between lines; strong in government (TX-RAMP) `[public source, retrieved 2026-12, qminder.com]` |
| WaitWell | Strong in campus and government (Campus tier) `[public source, retrieved 2026-12, getapp.com]` |
| Fresha / Square / Cal.com / Calendly | Single-service booking; no stage machine `[analyst estimate]` |

**Verdict:** Qmova's step model (waiting periods, QR-verified collection, per-stage pricing and messaging) is **richer than what the queue incumbents publicly advertise**. This should be the hero.

### 1.4 Messaging and unit economics

**Qmova.** `NotificationOrchestratorService.dispatch` (`backend/src/notifications/notification-orchestrator.service.ts:160-525`) is a deliberate cost waterfall:

- **Layer 1:** sockets + PWA Web Push, logged at $0.00 (`:183-215`).
- **Layer 2:** email via SES/SMTP at $0.0001 (`:216-399`). The SES region defaults to `af-south-1` (`backend/src/billing/config/billing-config.service.ts:47-49`).
- **Layer 3:** "Surgical WhatsApp" (`:406-495`). It has **presence suppression**, which skips WhatsApp if the customer's tracking tab is live (`isCustomerActiveOnTab`, a Redis heartbeat with 30s TTL at `:104-121`; skip logic at `:415-419`). It also has an **urgent-only mode** (`:421-424`), a **per-visit WhatsApp cap** with default 2 (`:427-438`), a **24h idempotency lock** and a **daily spend cap** with default $10 (`backend/src/whatsapp/whatsapp-gateway.service.ts:33-34`, `:150-195`).
- **Providers:** Meta Cloud API, using the tenant's own token and phone number ID, via `graph.facebook.com/v21.0` (`whatsapp-gateway.service.ts:200-240`, `:460-511`), or self-hosted Evolution (`:245-262`, cost logged as 0).

Market cost reality:

| Market | Meta WhatsApp utility (per message) | SMS (per segment, Twilio) | Ratio |
|---|---|---|---|
| ZA | ~$0.0076–0.0095 `[public source, retrieved 2026-12, sleekflow.io — third-party, unconfirmed against Meta rate card]`; code assumes $0.0095 (`whatsapp-gateway.service.ts:33`) | ~$0.1355 outbound `[public source, retrieved 2026-12, twilio.com]` | **SMS ≈ 14× WhatsApp** |
| US | `UNVERIFIED` (Meta rate card not retrieved) | ~$0.0083 + carrier surcharges `[public source, retrieved 2026-12, dev.to — third-party]` | WhatsApp has low US penetration; SMS is the expectation `[analyst estimate]` |
| GB | `UNVERIFIED` | ~$0.04 `[public source, retrieved 2026-12, dev.to — third-party]` | Mixed `[analyst estimate]` |
| IN | `UNVERIFIED` (comment in code says ₹0.115) | Twilio page ambiguous `[public source, retrieved 2026-12, twilio.com]` | WhatsApp is dominant and SMS is DLT-regulated `[analyst estimate]` |

Meta has also moved to per-message pricing, with category changes scheduled for October 2026 `[public source, retrieved 2026-12, developers.facebook.com / sleekflow.io]`.

**Incumbents:**
- Waitwhile is SMS/email-based and has restructured plans around SMS credits `[public source, retrieved 2026-12, help.waitwhile.com]`. No native WhatsApp found `[public source, retrieved 2026-12, waitwhile.com]`.
- Qminder has no native WhatsApp; it relies on Zapier/viaSocket bridges `[public source, retrieved 2026-12, viasocket.com, zapier.com]`.
- WaitWell Starter includes 100 SMS/mo `[public source, retrieved 2026-12, getapp.com]`.
- Fresha and Square rely on SMS and email `[analyst estimate]`.

**Verdict:** in ZA and IN this is a structural unit-economics win: no SMS bundle to resell, and a waterfall that deliberately avoids paid sends. In the US it is close to irrelevant, because buyers expect SMS. Position the no-SMS stance as a ZA/IN weapon, not a global one.

**Leaks that contradict the "SMS intentionally excluded" stance (flag):**

- `backend/src/sms/sms.service.ts:7-20` is a **stub that returns `success: true`**.
- The orchestrator then logs it as `channel: 'SMS', status: 'SENT', estimatedCostUsd: 0.035` (`notification-orchestrator.service.ts:498-523`). `visit-notification.service.ts:425-441` also routes to it.
- Delivery analytics will therefore report SMS messages that were never sent. That is a **data-integrity and trust defect**, not just copy.
- UI and copy that falsely promise SMS:
  - `components/settings/communications/CommunicationMatrixTab.tsx:135-136` defaults `sms: true` for "2nd Recall Final Warning" with rule "Surgical WhatsApp + SMS Fallback", and has a "Fallback SMS" toggle at `:390-440`.
  - `DeliveryAnalyticsTab.tsx:152` has a "Fallback SMS" filter.
  - `DashboardTour.tsx:26` says "real-time SMS updates".
  - `modals/CancelBookingModal.tsx:150` says "via WhatsApp and/or SMS".
  - `NotificationsModal.tsx:75` says "Automated SMS & WhatsApp".
  - `pages/changelog/index.tsx:41` says "Failover SMS Integration: automatic fallback to Twilio".
  - `pages/book-demo/index.tsx:231` says "WhatsApp & SMS arrival notifications".

### 1.5 Payments and multi-region readiness (ZA, US, IN, GB)

| Dimension | Qmova evidence | Gap |
|---|---|---|
| Platform billing currency | ZA: Ozow, ZAR, **not recurring**. `PaymentsService.detectGeo` returns `recurring: !isSouthAfrica` and falls back to `'ZA'` when no geo header is present (`backend/src/payments/payments.service.ts:47-65`). Everyone else: Stripe, **USD only**, hard-coded `TIER_PRICES_USD` (`backend/src/payments/stripe-subscription.service.ts:19-31`, `:65-77`, `price_data.currency: 'usd'` `:189-196`) | **No GBP, no INR** platform pricing. UK and Indian buyers are billed in USD by card. ZA buyers must manually re-pay Ozow each cycle (renewal reminders only: `subscription.cron.ts:123-182`) |
| Plan registry | `ProviderRegistry` registers **only Ozow** (`backend/src/billing/providers/provider-registry.service.ts:13-21`); Stripe is a separate service | Two billing stacks, one source of truth missing |
| Tenant (end-customer) payments | Stripe Connect **Express** (`tenant-payments.service.ts:77-84`); Paystack subaccounts, **ZAR only** (`:139-177`, `paystack.service.ts:241,314,336,358`); default **5% platform fee** (`:502-509`, `application_fee_amount` `:642`) | No Razorpay/UPI for India. Stripe India is invite-only `[public source, retrieved 2026-12, support.stripe.com]`. Ozow is marketed for end-user payments (`frontend/content/docs/legal/refund-policy.mdx:47`, `components/modals/AcceptPoliciesModal.tsx:125`), but `setActiveProvider` accepts only `'stripe' \| 'paystack'` (`tenant-payments.service.ts:261`) |
| Service currencies | Service editor offers USD/ZAR/EUR/GBP (`frontend/src/components/modals/ServiceModal.tsx:407-410`); Stripe minimums for ZAR/GBP/USD/EUR (`tenant-payments.service.ts:617-623`) | **INR missing** from the service currency picker |
| Tax | `TAX_REGIMES` for IN (CGST/SGST split), ZA VAT 15%, US flat "State Tax" list, GB VAT (`backend/src/invoice/tax-engine.ts:14-27`, `computeTax` `:37-90`); used by `invoice.service.ts:124,207,283` | Good foundation for tenant invoices. No Stripe Tax on platform billing (no `automatic_tax` in the Stripe session `:183-215`). US sales tax is a flat picker, not jurisdictional. IGST (inter-state India) is absent |
| Phone formats | Public booking uses `react-phone-number-input` with IP-detected `defaultCountry` (`components/booking/ContactStep.tsx:62`; `pages/_tenant/[subdomain]/booking/[[...slug]].tsx:126`) | Good |
| Date formats | Email templates hard-code `en-ZA` (`backend/src/email/templates/appointment-confirmation.template.ts:28-42`, `appointment-reminder.template.ts:26-40`, `schedule-delay-alert.template.ts:25-30`); WhatsApp receipt `en-ZA` (`tenant-payments.service.ts:1230`); `PlanGateModal` formats every price with `en-ZA` and only knows `R` or `$` (`components/PlanGateModal.tsx:21-25`) | A US clinic's reminder emails render in ZA format. GBP/INR plan prices would render as `$` |
| i18n | `lib/i18n.ts:1-5`: en/es/fr, about 20 keys, used by **one** page (`pages/_tenant/[subdomain]/status/[tokenId].tsx`) | No Afrikaans/isiZulu (ZA) and no Hindi/Tamil (IN). The TV voice offers en-ZA/en-GB (`settings/operations/LocationInPageEditor.tsx:683-684`) |

Competitors: Square Appointments is unavailable in ZA and IN `[public source, retrieved 2026-12, squareup.com]`. Fresha operates in ZA (Capterra ZA lists from R14.95 per user, possibly stale) `[public source, retrieved 2026-12, capterra.co.za]`. Waitwhile, Qminder, Calendly and Cal.com bill in USD (some EUR) `[analyst estimate]`.

**Verdict:** ZA readiness is real (ZAR, Ozow, Paystack, VAT, en-ZA). US is acceptable for billing but weak for messaging fit. **IN and GB are claimed markets that the code does not support at a buyer-visible level:** no INR/GBP price, no UPI/Razorpay, no Hindi, no DPDP language.

### 1.6 UI polish and first impression in a 15-minute live demo

- **Minutes 0–3 (marketing).** A dark, motion-heavy site with strong "zero hardware" framing (`pages/index.tsx:150-172`). The comparison table lumps Qminder and Waitwhile in with "Legacy Hardware Kiosks" costing "$2,500–$8,000+" (`pages/index.tsx:560-640`). The pricing page says "Legacy systems like Qmatic, Qminder, and Waitwhile charge thousands for custom touchscreen kiosks" (`pages/pricing/index.tsx:571`). Waitwhile is cloud and hardware-free, and Qminder uses commodity iPads `[public source, retrieved 2026-12, qminder.com]`. **A buyer who has trialled either will catch this in the first minute.** That is a credibility hit and a comparative-advertising risk.
- **Minutes 3–8 (onboarding).** The AI fast-track is the wow moment (`onboarding/index.tsx:1512-1530`). The risk is that it depends on Gemini/Groq keys being live (`ai-setup.service.ts:92-133`).
- **Minutes 8–15 (operations).** The service desk is powerful but dense (4,782 LOC). TV with AI voice and the kiosk demo well. WhatsApp QR pairing on a demo phone is impressive, but enterprise buyers will ask "is this the official API?" (see section 3).
- **Social proof:** "Join 500+ businesses" (`pages/index.tsx:721`) and "cutting lobby congestion by 65%" (`:202`); "Reduce patient walk-outs and no-shows by 40%" (`pages/for/[vertical].tsx:40`). Unsubstantiated in code (`UNVERIFIED`); remove until you have references.

### 1.7 Pricing and packaging clarity

- Pricing cards render a **hard-coded feature list per tier name**, not the DB `features` JSON (`pages/pricing/index.tsx:451-549`). This is the root cause of the mismatches below.
- **Two different ZAR price lists** ship:
  - In-component fallback: R799/R1,799/R2,799/R8,999 (`:86-131`), matching the auto-seed (`backend/src/plans/plans.service.ts:77-244`).
  - SSR fallback when `/public/plans` fails: R699/R1,399/R2,499 (`:626-661`).
  - Because the cards use the API set only when 4+ paid plans exist (`:82-86`), **the displayed price depends on backend health.**
- **A third plan set exists:** `backend/prisma/seed-plans.ts:6-66` seeds "Starter / Trial" ($0, USD) and "Standard" ($10, USD, 3 locations). If that seed runs, the auto-seed in `PlansService.listPlans` (`plans.service.ts:29-33`, only when the table is empty) never fires. Onboarding would then offer a $10 "Standard" plan while the pricing page shows the fallback tiers.
- USD prices are hard-coded in two places: `pricing/index.tsx:312-317` and `stripe-subscription.service.ts:21-31`.
  - The Stripe comment says "Annual plans include a 10% discount" (`:20`), but $490 is 10× $49, which is **17%**.
  - The pricing toggle says "Save 17%" (`:262`).
  - The schema default is `annualDiscountPercent Int @default(10)` (`schema.prisma:290`).
- The pricing FAQ says "Changes take effect immediately with automated prorated billing" (`pricing/index.tsx:63`). The code only writes `prorated: dto.prorate ?? true` into metadata and resets the period (`backend/src/subscription/subscription.service.ts:334-349`). **There is no proration math.** The refund policy also says "No Prorated Credits" (`frontend/content/docs/legal/refund-policy.mdx:31`).
- **The 5% platform fee on tenant payments is undisclosed on the pricing page.** I found no fee mention in `pricing/index.tsx` or `components/settings/payments.tsx`. Only generic "commission" language appears in policies (`refund-policy.mdx:52-53`, `TermsModal.tsx:109`).

| Competitor | Pricing model |
|---|---|
| Waitwhile | Per-location: Free (1 location/50 visits), Starter $39/mo ($31 annual, 250 visits per location), Business $69/mo ($55 annual, 500 visits per location) `[public source, retrieved 2026-12, help.waitwhile.com]` |
| Qminder | Sources conflict: older per-location ($499/location/mo) vs newer flat tiers (Starter about $389–429/mo, unlimited locations) `[public source, retrieved 2026-12, qminder.com / capterra.com]` |
| WaitWell | Starter about $29/mo; Enterprise/Campus on request `[public source, retrieved 2026-12, capterra.com]` |
| Fresha | About $19.95/mo solo, $14.95 per bookable member on Team; processing about 2.29%+$0.20 in person and 2.79%+$0.20 online in the US; 20% new-client marketplace fee `[public source, retrieved 2026-12, pabau.com / glossgenius.com — third-party]` |
| Square Appointments | Free (1 location); Plus $49 and Premium $149 per location in the US (older pages $29/$69; UK £29/£69) `[public source, retrieved 2026-12, square.com / squareup.com]` |
| Calendly | Standard $10–12/seat; Teams $16/seat annual `[public source, retrieved 2026-12, calendly.com]` |
| Cal.com | Teams $12/seat; Organizations $28/seat `[public source, retrieved 2026-12, cal.com]` |

**Verdict:**
- Qmova's US list prices ($49/$99/$149/$499) are **above** Waitwhile Starter/Business and WaitWell Starter, roughly at par with Square Plus, and far below Qminder.
- Growth at $99 for **1 location** is hard to defend against Waitwhile Business at $69 per location, unless the journey engine and WhatsApp are the explicit reason.
- Clarity is poor: three plan sources, two ZAR lists, a hidden take-rate and contradictory proration statements.

### 1.8 Summary matrix (scores 0–10, relative fit for Qmova's ICP)

| Workflow | Qmova | Waitwhile | Qminder | WaitWell | Fresha | Square Appts | Cal.com/Calendly |
|---|---|---|---|---|---|---|---|
| Setup to live link | 6 | 8 | 6 | 5 | 8 (beauty only) | 8 (not ZA/IN) | 9 |
| Unified walk-in + appt desk | 8 | 8 | 7 | 7 | 4 | 4 | 1 |
| Multi-step journeys | **9** | 6 | 6 | 6 | 2 | 2 | 1 |
| Messaging unit economics (ZA/IN) | **9** | 4 | 4 | 4 | 4 | n/a | 5 |
| Multi-region payments (ZA/US/IN/GB) | 5 | 6 | 6 | 5 | 7 | 3 | 7 |
| 15-min demo impression | 6 | 8 | 8 | 7 | 8 | 8 | 8 |
| Pricing clarity | 3 | 8 | 5 | 6 | 6 | 8 | 9 |
| Trust/compliance posture | 3 | 8 (SOC 2 II, HIPAA claimed) | 9 (SOC 2 II, HIPAA, TX-RAMP, GDPR) | 6 | 6 | 8 | 8 |

All competitor cells are `[analyst estimate]` informed by the sources above. Qminder: SOC 2 Type II, HIPAA, TX-RAMP and GDPR, per its own pages `[public source, retrieved 2026-12, qminder.com]`. Waitwhile: SOC 2 Type II and HIPAA, per its own homepage `[public source, retrieved 2026-12, waitwhile.com]`.

---

## 2. Where Qmova Genuinely Wins (hero capabilities)

1. **Journey engine: multi-step visits with waiting periods, QR-verified collection and per-stage pricing.**
   - Evidence: `backend/src/service-flow/industry-templates.ts:14-58` (step schema), `:59-1577` (14 blueprints); `backend/src/visit-step/visit-step.service.ts:1367-1430`; `Visit.currentStepId/flowStatus/visitSteps` (`schema.prisma:748-767`).
   - No booking tool (Fresha, Square, Calendly, Cal.com) has this. Queue incumbents do not publicly advertise deferred waiting periods with entitlement redemption `[analyst estimate]`.
   - **Hero line:** "Every visit is a journey, from check-in to collection, on one ticket."

2. **Cost-aware messaging waterfall (Web Push, then email, then capped WhatsApp) with presence suppression.**
   - Evidence: `notification-orchestrator.service.ts:104-121`, `:183-495`; `whatsapp-gateway.service.ts:33-34`, `:150-195`.
   - Skipping a paid WhatsApp message because the customer is watching the live tracking tab is a novel, demoable, ROI-provable feature.
   - In ZA, SMS is roughly 14× the WhatsApp utility rate `[public source, retrieved 2026-12, twilio.com; sleekflow.io]`.
   - **Hero line:** "Notifications that cost cents, not rands. We only pay WhatsApp when your customer isn't already watching."

3. **AI blueprint onboarding: describe your business and get locations, services and journeys built for you.**
   - Evidence: `onboarding/index.tsx:1512-1530`; `ai-setup.service.ts:68-133`; `copilot/tools/onboarding.tools.ts:35-308`.
   - Waitwhile and Qminder require manual service-line setup `[analyst estimate]`.
   - It turns a 14-vertical template library into a 60-second setup, *if reliable*.

4. **ZA-native money stack: ZAR pricing, Ozow, Paystack subaccounts with SA bank verification, and 15% VAT invoices.**
   - Evidence: `payments/providers/ozow.provider.ts`; `tenant-payments.service.ts:113-177`; `invoice/tax-engine.ts:20`.
   - Square is absent in ZA `[public source, retrieved 2026-12, squareup.com]`. Waitwhile and Qminder bill in USD `[analyst estimate]`.
   - Combined with pay-at-step (`stepPrice`), "collect payment at the right stage of the journey" is uniquely local.

Secondary: field-level AES-256-GCM encryption of customer PII and visit notes when a tenant enables strict privacy (`backend/src/prisma/prisma.service.ts:35-43`, `:88-118`; `backend/src/utils/encryption.util.ts:3-30`). This is a sales asset for clinics once the key management is hardened (see section 3).

---

## 3. Where Qmova Loses Deals Today

### 3.1 Deal-breakers (in severity order)

1. **A false compliance claim on a vertical landing page.** `/for/clinics` lists "HIPAA & POPIA compliant WhatsApp ticket updates" (`frontend/src/pages/for/[vertical].tsx:33`). Qmova's own Trust Center says it "does not claim SOC 2, ISO 27001, HIPAA" (`frontend/content/docs/trust/index.mdx:28`, `:604-611`; `legal/security-policy.mdx:83`, `:1025-1031`). The homepage also says "HIPAA-conscious" (`pages/index.tsx:510`). A US clinic's compliance officer will kill the deal on the contradiction alone. There is no BAA anywhere in the code (`UNVERIFIED` beyond grep).

2. **Unofficial WhatsApp transport is the default onboarding path.** The onboarding QR is "Settings → Linked Devices" (`onboarding/index.tsx:1795-1830`), i.e. Evolution/Baileys. The changelog brags "Native WhatsApp Baileys Gateway" (`pages/changelog/index.tsx:33-41`). Web sources consistently describe Baileys-based connections as outside WhatsApp's terms, with ban risk `[public source, retrieved 2026-12, spoki.com, chatfuel.com — vendor-biased]`. For enterprise, healthcare and banking this is disqualifying. Meta Cloud API is implemented (`whatsapp-gateway.service.ts:200-240`, `:460-511`) but is not the default.

3. **SMS fallback is fake but reported as delivered.** See section 1.4. Any tenant that audits delivery logs will find `SENT` SMS rows with costs for messages that never left the server (`sms.service.ts:7-20`; `notification-orchestrator.service.ts:498-523`).

4. **Cross-tenant data exposure (trust killer in any pen test).** `@Roles(Role.SUPER_ADMIN, Role.OWNER) @Get()` on `@Controller('tenant')` (`backend/src/tenant/tenant.controller.ts:24-43`) calls `getAllTenants()`, which returns `prisma.tenant.findMany()` **unscoped** (`tenant.service.ts:319-321`). The `Tenant` row includes `metaCloudToken` (`schema.prisma:44`). Any workspace owner can list every tenant. I did not test this at runtime; there are no other guards on the handler beyond those shown.

5. **No INR/GBP pricing or India payments.** USD-only Stripe (`stripe-subscription.service.ts:189-196`); no Razorpay/UPI; INR missing from the service currency list (`ServiceModal.tsx:407-410`). India and UK are listed target markets with no localised buying path.

6. **Marketed premium features with no code.** "Cross-Branch Analytics", "Full White-Labeling", "Webhooks for CRM", "Review Auditing", "Multi-Zone AI Voice Routing" and "Priority SLA" (`pricing/index.tsx:500-546`; plan JSON `plans.service.ts:142-233`) have **zero** references outside the plan seed and pricing page. My grep across `backend/src` and `frontend/src` covered `crossBranchAnalytics`, `whiteLabeling`, `crmWebhooks`, `reviewAuditing`, `multiZoneVoice` and `prioritySla`.
   - Generic outbound webhooks do exist (`backend/src/webhooks/webhooks.controller.ts:19-43`) but are not plan-gated.
   - "Custom Domain Hosting" maps to **email sender domain only** (`backend/src/email/multi-tenant-email.service.ts:344-347`, `:501-557`). Caddy on-demand TLS is configured for `*.{DOMAIN_BASE}` (`Caddyfile:2-22`). Tenant vanity hosting is `UNVERIFIED`.
   - "Full REST API Access" has no API-key auth for tenants; only an Evolution webhook key guard exists (`backend/src/auth/evolution-api-key.guard.ts`).

7. **Plan gates leak.**
   - Backend feature gating exists essentially only for WhatsApp (`backend/src/whatsapp/whatsapp.controller.ts:44-52`). It blocks only if *all three* flags are explicitly `false`.
   - Basic sets `whatsappChatbot:false, whatsappChat:false` but **does not set `whatsappNotifications`** (`plans.service.ts:89-108`). So `undefined === false` is false and **Basic gets WhatsApp anyway**, while the pricing page sells WhatsApp as a Growth feature.
   - The frontend `PlanFeatures` keys (`whatsappNotifications, advancedAnalytics, appointmentsModule, multiLocation, webhooks`, at `frontend/src/hooks/usePlan.ts:15-27`) do not match the backend keys (`walkInQr, crossBranchAnalytics, crmWebhooks, whiteLabeling…`). Limits *are* enforced server-side (`subscription.service.ts:78-140`, `checkLimit`).

8. **Undisclosed 5% take-rate.** The default `platformFeePercent ?? 5.0` (`tenant-payments.service.ts:502-509`) sits on top of Stripe/Paystack fees and is not shown on pricing. Fresha's online processing is about 2.79%+$0.20 all-in in the US `[public source, retrieved 2026-12, pabau.com — third-party]`. A clinic doing R200k/month online would pay R10k/month to Qmova, more than the Enterprise subscription.

### 3.2 Missing table stakes

- **Two-way calendar sync.** Google Calendar is push-only: `syncAppointmentToCalendar/update/delete` (`backend/src/integrations/google/google.service.ts:122-300`). There is no free/busy read (grep for `freebusy` returned nothing), so staff calendar conflicts are not respected. Calendly and Cal.com treat this as a core feature `[analyst estimate]`.
- **Google Business Profile "Book" link.** This is implemented (`google.service.ts:551-612`, `placeActionType: 'APPOINTMENT'`), which is good. Reserve with Google is `UNVERIFIED`/absent.
- **SSO/SAML and SCIM** for enterprise: not found (`UNVERIFIED`). Cal.com Organizations includes them `[public source, retrieved 2026-12, cal.com]`.
- **Recurring ZA billing:** Ozow is once-off, so manual renewals drive churn (`payments.service.ts:64`).
- **Localisation:** 3 locales on 1 page (`lib/i18n.ts`).

### 3.3 Compliance readiness by regime

| Signal | Evidence | POPIA | GDPR / UK GDPR | DPDP (IN) | HIPAA | SOC 2 |
|---|---|---|---|---|---|---|
| Tenant data export | `GET /tenant/export` (Owner/SuperAdmin), JSON of tenant, users, locations, staff, services, queues, customers, visits (`tenant.controller.ts:46-52`; `tenant.service.ts:434-470`). Omits appointments, payments, invoices, clinical notes (`UNVERIFIED` beyond `:470`). The raw `tenant` row includes tokens | Partial | Partial (Art. 20) | Partial | n/a | n/a |
| User export / self-delete | `GET /users/me/export`, `DELETE /users/me`; an owner delete cascades the whole tenant (`users.controller.ts:96-118`; `users.service.ts:984-1030`) | Yes | Yes | Yes | — | — |
| **End-customer (data subject) erasure** | `customer.controller.ts` exposes only POST/GET (`:22-56`); no `customer.delete` anywhere in `backend/src`. The data-request page tells end-customers to ask the business (`content/docs/legal/data-request.mdx`), but **the business has no tool to erase one person** | **Gap** | **Gap** (Art. 17) | **Gap** | Gap | — |
| Audit log | `audit.service.ts:11-53`, `audit.interceptor.ts`, `GET /audit` (`audit.controller.ts:60-63`) | Yes | Yes | Yes | Partial | Supports CC7 |
| Policy and consent tracking | `policies.service.ts:12-129` (accept versioned policy, cookie preferences) | Yes | Yes | Partial (no consent-manager hook) | — | — |
| Encryption | Opt-in field-level AES-256-GCM; key **falls back to `JWT_SECRET` or a hard-coded default** (`encryption.util.ts:6-12`) | Partial | Partial | Partial | **Insufficient** | Finding |
| Residency | SES default `af-south-1` (`billing-config.service.ts:48`). App hosted on Hostinger, location "Provider infrastructure" (`content/docs/trust/subprocessors.mdx:49`) | Unclear | Unclear | Unclear | — | — |
| DPA / SCCs | DPA MDX references SCCs (`legal/data-processing-addendum.mdx:471-478`); the privacy policy references the EEA/UK (`privacy-policy.mdx:1189-1191`) | Yes | Yes (paper) | **No DPDP mention anywhere** | No BAA | — |

**Trust-page versus code mismatches:**

1. **HIPAA/POPIA "compliant"** (`for/[vertical].tsx:33`) versus "no HIPAA claim" (`trust/index.mdx:28`).
2. **"SOC 2 Type I / Type II and ISO 27001 readiness … continuous monitoring, data encryption, separation of duties"** (`legal/security-policy.mdx:1023`). Encryption is opt-in with a key fallback to `JWT_SECRET` (`encryption.util.ts:6-12`), and an unscoped tenant list is reachable by owners (`tenant.service.ts:319-321`). "Readiness" is not supportable today.
3. **The subprocessor list is incomplete and inaccurate** (`trust/subprocessors.mdx:42-50`):
   - It lists **Brevo** for email, while code uses **AWS SES/SMTP** (`billing-config.service.ts:47-56`; orchestrator Layer 2).
   - It omits **Meta (WhatsApp Cloud API)**, **Google Gemini / Groq / OpenRouter** (AI: `ai/ai.service.ts:29,76`; `copilot/copilot.service.ts:62-87`), **Stripe**, **Paystack** and **Ozow**.
   - Under GDPR and UK GDPR, an inaccurate subprocessor list is a contractual breach risk.
4. **The Trust Center says customers "connect their own WhatsApp environment"** via Evolution (`subprocessors.mdx:55-70`). It is silent that this is an unofficial transport.
5. **The data-request page promises a JSON export containing "all your customers, staff, queues, and visits"** (`legal/data-request.mdx`). That is accurate for those four, but it is the only data-subject path. There is no individual erasure.
6. **Refund policy versus product stance.** "Subscription fees are strictly non-refundable" (`legal/refund-policy.mdx:30`) contradicts the stated operating policy of **case-by-case refunds via support email**. The pricing FAQ promising "prorated billing" (`pricing/index.tsx:63`) contradicts both the "No Prorated Credits" line (`refund-policy.mdx:31`) and the code (`subscription.service.ts:334-349`).
7. **Ozow is listed as an end-user payment gateway** (`refund-policy.mdx:47`; `AcceptPoliciesModal.tsx:125`), but the tenant-payment provider switch supports only Stripe and Paystack (`tenant-payments.service.ts:261`).

### 3.4 Vertical-fit gaps

- **Clinics:** clinical notes and prescriptions exist (`visit.service.ts:3496-3541`), but there is no BAA, no default PHI encryption, an unofficial WhatsApp default and no medical-aid (ZA) claim integration (`UNVERIFIED`/absent). This is "attractive and dangerous".
- **Banks/government:** no SSO, no hyperscaler residency and no certifications. Qminder (TX-RAMP, SOC 2 II) wins by default `[public source, retrieved 2026-12, qminder.com]`.
- **Salons:** Basic at R799 / $49 for 3 staff and 3 services (`plans.service.ts:109-117`) is uncompetitive against Fresha at about $14.95 per member and Square Free `[public source, retrieved 2026-12, pabau.com; square.com]`.
- **QSR:** order catalogs exist in templates (`industry-templates.ts:267-270`), but QSRs buy queueing from their POS `[analyst estimate]`.

---

## 4. Vertical Focus & Packaging Critique

### 4.1 Plan tiers as actually implemented

The brief expects TRIAL / BASIC / GROWTH / PLUS / ENTERPRISE. **These are the plan `type` values only in the runtime auto-seed** (`backend/src/plans/plans.service.ts:34-244`). The DTO enum also allows `STANDARD`, `PREMIUM` and `CUSTOM` (`plans/dto/plan.dto.ts:24-43`). The Prisma seed file contradicts it with "Starter / Trial" and "Standard" (`backend/prisma/seed-plans.ts:6-66`).

| Tier (auto-seed) | ZAR monthly / annual (cents in DB) | USD (hard-coded) | Locations | Services | Staff | Daily tickets | Journey stages | Key features (DB flags) |
|---|---|---|---|---|---|---|---|---|
| TRIAL "Free Trial (14 Days)" | R0 | $0 | 1 | 15 | 10 | 50/day, 700 total | ∞ | Mirrors Growth (`:34-76`) |
| BASIC "Small Business" | R799 / R7,999 (`:82-83`) | $49 / $490 | 1 | 3 | 3 | 1,000 | **3** | Badge on, no branding/TTS/WhatsApp chat (`:89-117`) |
| GROWTH "Busy Venue" | R1,799 / R17,999 | $99 / $990 | **1** | 15 | 10 | 2,500 | ∞ | TTS, WhatsApp chatbot/chat, review auditing, branding (`:124-159`) |
| PLUS "Multi-Branch" | R2,799 / R27,999 | $149 / $1,490 | 3 | 30 | 25 | 10,000 | ∞ | + cross-branch analytics, white-label, CRM webhooks (`:165-201`) |
| ENTERPRISE "Network" | R8,999 / R89,999 | $499 / $4,990 | 10 | 100 | 9,999 | 100,000 | ∞ | + API, custom domain, multi-zone voice, priority SLA (`:207-243`) |

USD prices come from `stripe-subscription.service.ts:21-31` and `pricing/index.tsx:312-317`. The SSR fallback prices are R699 / R1,399 / R2,499 (`pricing/index.tsx:634-656`). GBP and INR: **none**.

**Critique:**

- **The tier axis is wrong.** The jump from Basic to Growth is driven by services (3 → 15) and journey stages (3 → ∞). The value is in journeys and WhatsApp, but the meter is "services", which customers do not perceive as value. Daily ticket caps (1,000 on Basic) never bind for the ICP described ("under 100 tickets/day"), so they are a non-fence.
- **Multi-branch pricing is inverted.** Plus is R933 per location for 3 sites. Enterprise is R900 per location for 10 sites but jumps to R8,999 at site 4. A 4-branch chain pays 3.2× for one more site. Waitwhile prices linearly per location `[public source, retrieved 2026-12, help.waitwhile.com]`.
- **USD is not FX-aligned.** R1,799 is about $97–100 `[analyst estimate, FX ~R18/$]`, which is fine. But a ZA Basic at R799 is about $44, which is expensive for a ZA solo barber versus Fresha `[analyst estimate]`.
- **The 5% take-rate is the hidden real price**, and it is not on the sheet.
- **Four paid tiers plus trial is one too many for an SMB-first funnel**, and the names (Basic/Growth/Plus) are generic.

### 4.2 Industry templates and vertical landing pages

- The backend has **14 blueprints** (`industry-templates.ts`) and the frontend has **14 groups / about 56 sub-industries** (`subIndustries.ts`). But `industryConfig.ts` has only **8 terminology packs** (`general, hospital, salon, bank, visa, fastfood, logistics, catering`, at `:12-20`). For example, automotive, government and education fall back to "general" terminology in the desk UI.
- There are only **4 vertical landing pages**: `clinics, salons, banks, repair-shops` (`pages/for/[vertical].tsx:17-131`). Of those, two (salons, banks) are the verticals where Qmova is weakest competitively. Clinics carries the false HIPAA claim. Repair-shops is the cleanest page and the least exploited.
- Breadth is a liability. "14 verticals" reads as "built for nobody" in a 15-minute demo.

### 4.3 Willingness to pay by market (directional)

| Market | ICP and comparable spend | Fit of current pricing |
|---|---|---|
| ZA | Independent clinics and auto centres typically spend R300–R1,500/mo on practice or booking software `[analyst estimate]`; SMS is expensive (about $0.1355 per segment) `[public source, retrieved 2026-12, twilio.com]` | Growth at R1,799 is OK for multi-doctor practices and auto centres. Basic at R799 is too high for solos |
| US | Waitwhile $39–69 per location, Square $49–149 per location `[public source, retrieved 2026-12]` | $99 for 1 location is high without HIPAA/SOC 2. WhatsApp is not a US buying criterion `[analyst estimate]` |
| IN | Very price-sensitive; WhatsApp-native; UPI expected `[analyst estimate]` | USD-only card billing is a blocker. Needs ₹ pricing about 40–60% below US list `[analyst estimate]` |
| GB | Square UK £29/£69 per location `[public source, retrieved 2026-12, squareup.com]` | No GBP and no UK GDPR-specific DPA addendum surfaced; WhatsApp usage is moderate `[analyst estimate]` |

### 4.4 Which vertical to optimise the default abstraction and UI for (ranked)

1. **Multi-practitioner outpatient clinics (private GP groups, dental, physio, pathology/radiology collection) in ZA, then IN.**
   - *Why:* this is the purest expression of the moat. Reception, then vitals, then doctor, then lab waiting period, then pharmacy/billing is exactly the step engine (`industry-templates.ts:59-140`). The hospital terminology pack already exists (`industryConfig.ts:195-247`), and patients are WhatsApp-native in ZA and IN.
   - *Condition:* only after the compliance fixes in section 3. That means removing the HIPAA claim, defaulting to Meta Cloud API, turning PHI encryption on by default with a KMS key, and adding individual erasure.
   - Make "Patient Flow" the default desk metaphor: stages as columns, the waiting room as the pool.

2. **Automotive service, tyre and fitment centres, including franchise chains (ZA first).**
   - *Why:* drop-off, diagnostic, waiting period and collection map to the template at `industry-templates.ts:970-1068`. The landing page already exists (`for/[vertical].tsx:103-131`). "Is my car ready?" WhatsApp updates are an obvious ROI story with low regulatory burden. Franchise networks fit Plus and Enterprise, and no incumbent here offers WhatsApp natively `[public source, retrieved 2026-12, viasocket.com]`.
   - *Fastest revenue beachhead* while clinic compliance is hardened. Add an automotive terminology pack: Vehicle / Job card / Technician / Bay.

3. **Government and civic service centres plus financial branches (enterprise, 12+ months out).**
   - *Why:* multi-counter routing and TV voice fit. But Qminder's certifications (SOC 2 II, TX-RAMP) and procurement cycles mean Qmova loses until it has SOC 2 and residency.

**De-prioritise:**
- Salons and beauty: Fresha and Square own them with marketplace plus POS.
- QSR: the POS owns queueing.
- Events, logistics and HR: dilutive.

Keep the templates but hide them behind "Other" in onboarding.

### 4.5 Proposed revised packaging (analyst recommendation)

**Principles:**
- Meter on **locations** (what multi-branch buyers understand) and **journeys** (the moat), not services.
- Publish the take-rate.
- Localise four price books.
- Annual = 2 months free (17%), stated consistently.

| Tier | Who | ZA (ZAR/mo) | US (USD/mo) | GB (GBP/mo) | IN (INR/mo) | Includes | Payment take-rate |
|---|---|---|---|---|---|---|---|
| **Trial** (14 days, no card) | All | 0 | 0 | 0 | 0 | Growth features, 1 location, 50 visits/day | — |
| **Starter** | Solo practitioners, single counter | R399 | $29 | £24 | ₹1,499 | 1 location, 3 staff, unified walk-in + booking, kiosk/TV, Web Push + email, **2-stage** journeys, own-number WhatsApp via **Meta Cloud API only**, "Powered by" badge | 2.0% |
| **Growth** (hero) | Multi-practitioner clinic, auto centre | R1,499 | $79 | £65 | ₹3,999 | 1 location, 15 staff, **unlimited journeys**, presence-aware WhatsApp automations, AI voice TV, branding, payments at stage, AI blueprint setup | 1.0% |
| **Multi-site** | Groups and franchises | **R999 per location** (minimum 2) | $59 per location | £49 per location | ₹2,999 per location | Growth plus cross-branch analytics (once built), roles across sites, location templates, webhooks | 0.75% |
| **Enterprise** | Networks, government, banks | From R7,500 (annual) | From $449 (annual) | From £369 | From ₹24,999 | Volume per-location pricing, SSO/SAML, DPA/BAA where certified, audit export, API keys, residency options, SLA | Negotiated (0–0.5%) |

Notes:
- All proposed prices are `[analyst estimate]` and must be validated with 10–15 discovery calls per market.
- Remove "Review Auditing", "Multi-Zone AI Voice Routing", "White-Labeling" and "Custom Domain Hosting" from any tier until they ship (see section 3.1 item 6).
- Bill INR via a local processor (Razorpay or Stripe India if invited) and GBP via Stripe. Drive the price book from the DB (`Plan.currency` exists at `schema.prisma:277`) instead of the hard-coded maps (`stripe-subscription.service.ts:21-31`, `pricing/index.tsx:312-317`).
- Make ZA recurring possible (Paystack subscriptions or Ozow recurring, `UNVERIFIED` availability) to stop manual-renewal churn.
- Delete `backend/prisma/seed-plans.ts` or align it, and delete both pricing-page fallbacks. Render feature lists from `plan.features`.

---

## 5. Calibrated Market & Product-Fit Score: **5 / 10**

| Dimension | Score | Why |
|---|---|---|
| Workflow differentiation | 8 | Journey engine plus a cost-aware WhatsApp waterfall is genuinely ahead of queue incumbents (sections 1.3 and 1.4) |
| Unit economics story (ZA/IN) | 8 | Presence suppression, per-visit caps and spend caps (`notification-orchestrator.service.ts:406-495`) |
| Table stakes (calendar, SSO, i18n, localisation) | 4 | Push-only calendar, 3 locales on 1 page, en-ZA hard-coded dates |
| Multi-region commercial readiness | 4 | ZA good; US billing only; IN and GB not purchasable in local currency |
| Packaging and pricing clarity | 3 | Three plan sources, two ZAR lists, hidden 5% take-rate, non-existent premium features |
| Trust and compliance credibility | 2 | False HIPAA/POPIA claim, fake SMS deliveries, unscoped tenant list, inaccurate subprocessors, unofficial WhatsApp default |
| Vertical focus | 4 | 14 verticals and 4 landing pages, two of them in the weakest-fit markets |

**Weighted judgement: 5/10.** It is viable but leaky. The product would score 7 on workflow alone, because the code really does things Waitwhile, Qminder and WaitWell do not advertise. The go-to-market layer drags it to "will lose most diligent mid-market deals". A focused 90-day remediation would credibly move this to 7. That means fixing the compliance claims and SMS honesty, defaulting to Meta Cloud API, one price book driven from the DB with INR and GBP, a disclosed and lower take-rate, and clinic plus auto as the only marketed verticals.

---

## Audit Coverage

**Files read (opened and inspected):**

- **Backend:**
  - `backend/prisma/seed-plans.ts`; `backend/prisma/schema.prisma` (Plan `:272-293`, Subscription `:295-318`, PaymentProvider `:320-331`, Customer `:492-514`, Visit `:714-767`, Tenant secrets `:44`, `platformFeePercent` `:1106`)
  - `backend/src/plans/plans.service.ts`; `backend/src/plans/dto/plan.dto.ts`
  - `backend/src/subscription/subscription.service.ts` (`:78-140`, `:318-360`, `:576-600`); `subscription.cron.ts` (grep)
  - `backend/src/billing/config/billing-config.service.ts`; `billing/providers/provider-registry.service.ts`; `billing/billing.module.ts`
  - `backend/src/payments/stripe-subscription.service.ts` (`:15-240`); `payments/payments.service.ts` (`:30-66`, grep)
  - `backend/src/tenant-payments/tenant-payments.service.ts` (`:49-96`, `:113-200`, `:261`, `:415-680` grep, `:610-632`); `tenant-payments/paystack.service.ts` (grep)
  - `backend/src/invoice/tax-engine.ts`
  - `backend/src/sms/sms.service.ts`
  - `backend/src/notifications/notification-orchestrator.service.ts` (`:78-525`)
  - `backend/src/whatsapp/whatsapp-gateway.service.ts` (`:20-60`, `:148-275`, `:460-511`); `whatsapp/whatsapp.controller.ts` (`:44-52`)
  - `backend/src/communication/visit-notification.service.ts` (`:425-445`)
  - `backend/src/visit/visit.service.ts` (method list, `:1932-2078`)
  - `backend/src/appointment/appointment.service.ts` (method list)
  - `backend/src/service-flow/industry-templates.ts` (`:1-140`, key list)
  - `backend/src/tenant/tenant.controller.ts` (`:20-63`); `tenant/tenant.service.ts` (`:319-321`, `:434-470`)
  - `backend/src/users/users.controller.ts` (`:96-125`); `users/users.service.ts` (`:1003-1030`)
  - `backend/src/customer/customer.controller.ts` (route list)
  - `backend/src/prisma/prisma.service.ts` (`:35-155`); `backend/src/utils/encryption.util.ts` (`:1-30`)
  - `backend/src/audit/*` and `backend/src/policies/*` (method lists)
  - `backend/src/integrations/google/google.service.ts` (method list, `:551-612`)
  - `backend/src/ai-setup/ai-setup.service.ts`, `backend/src/ai/ai.service.ts`, `backend/src/copilot/copilot.service.ts` and `copilot/tools/onboarding.tools.ts` (grep)
  - `backend/src/onboarding/onboarding.controller.ts` and `onboarding.service.ts` (grep)
  - `backend/src/webhooks/webhooks.controller.ts` (routes)
  - `backend/src/email/multi-tenant-email.service.ts` (grep); email templates (grep for `en-ZA`)
  - `Caddyfile` (grep)
- **Frontend:**
  - `frontend/src/pages/pricing/index.tsx` (full); `pages/index.tsx` (grep plus `:560-660`); `pages/features/index.tsx` (headings); `pages/for/[vertical].tsx` (`:1-135`)
  - `pages/trust`, `pages/security`, `pages/privacy`, `pages/terms`, `pages/refund-policy`, `pages/data-request`, `pages/cookies` (loader and slug)
  - `pages/onboarding/index.tsx` (step map and copy); `pages/changelog/index.tsx` (`:33-45`); `pages/kiosk/[tenantId].tsx` (grep); `pages/_tenant/[subdomain]/booking/[[...slug]].tsx` (grep); `pages/dashboard/service-desk.tsx` (grep)
  - `lib/industryConfig.ts` (`:12-60`, `:195-247`); `lib/subIndustries.ts` (group list); `lib/i18n.ts`
  - `hooks/usePlan.ts` (`:7-196`); `components/PlanGateModal.tsx` (`:15-30`)
  - `components/modals/ServiceModal.tsx` (`:400-425`); `components/booking/ContactStep.tsx` (grep)
  - `components/settings/communications/CommunicationMatrixTab.tsx` (`:128-140`, grep); `components/settings/payments.tsx` (grep); `components/modals/AcceptPoliciesModal.tsx` (`:125`)
  - SMS mentions (grep) in `DashboardTour.tsx`, `CancelBookingModal.tsx`, `NotificationsModal.tsx`, `DeliveryAnalyticsTab.tsx`, `book-demo/index.tsx`
- **Trust and legal copy rendered by the public pages** (`frontend/content/docs/`, the MDX source behind `/trust`, `/security`, `/refund-policy`, `/data-request`): `trust/index.mdx` (`:20-32`, `:600-615`), `trust/subprocessors.mdx` (`:40-75`), `legal/security-policy.mdx` (grep, `:1018-1032`), `legal/refund-policy.mdx` (full), `legal/data-request.mdx` (full), `legal/data-processing-addendum.mdx` and `legal/privacy-policy.mdx` (grep).

**Web sources consulted (domains):**

- waitwhile.com, help.waitwhile.com, capterra.com
- qminder.com, support.qminder.com, trustradius.com, toolradar.com
- getapp.com (WaitWell)
- fresha.com, pabau.com, glossgenius.com, capterra.co.za
- square.com, squareup.com
- calendly.com, cal.com
- developers.facebook.com, sleekflow.io, salesforce.com (WhatsApp rate card listing)
- twilio.com, dev.to
- docs.stripe.com, support.stripe.com
- viasocket.com, zapier.com
- spoki.com, chatfuel.com, pasqualepillitteri.it (Evolution/Baileys risk)
- taxmann.com, hoganlovells.com, india-briefing.com (DPDP Rules timeline)

---

## UNVERIFIED

- Runtime behaviour of everything. This was a static read only; no server was started and no endpoint was called. That includes whether `GET /tenant` is actually reachable by an OWNER in production (global guards and prefixes not traced).
- Which plan set is live in production: the auto-seed TRIAL/BASIC/GROWTH/PLUS/ENTERPRISE vs `seed-plans.ts` Starter/Standard vs Super-Admin-edited plans.
- Reliability and latency of the AI fast-track onboarding (Gemini/Groq/OpenRouter keys and model availability).
- Contents of `SharePanel.tsx` and `pages/dashboard/setup-guide.tsx` (where the booking link is surfaced).
- Whether any gap-filling or slot-insertion algorithm exists beyond priority weighting and sorting.
- Tenant vanity custom-domain hosting (Caddy is only scoped to `*.{DOMAIN_BASE}` in the lines read).
- Full content of the tenant export beyond `tenant.service.ts:470` (appointments, payments, clinical notes).
- Hosting region and data residency (Hostinger location not stated in code).
- SSO/SAML/SCIM, BAA and medical-aid integrations (not found by grep; absence not exhaustively proven).
- Meta WhatsApp utility rates for US, GB and IN, and the exact ZA column. Twilio India and UK SMS rates (third-party or ambiguous).
- Current exact Qminder pricing (sources conflict), WaitWell tier details, Fresha ZA pricing in ZAR, and Waitwhile setup flow specifics.
- Ozow and Paystack recurring-billing availability for ZA platform subscriptions.
- Social-proof claims ("500+ businesses", "65%", "40%"): no backing found; may exist in CRM or analytics outside the code.
- All proposed prices in section 4.5 and the WTP ranges in section 4.3 are analyst estimates requiring customer discovery.
