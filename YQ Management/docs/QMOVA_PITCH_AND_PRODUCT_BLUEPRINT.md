# QMOVA — Complete Product, Technology & Business Blueprint

> **The Browser-First Visit Operations OS.**
> Zero proprietary kiosks. Zero consumer app downloads. Every online booking, walk-in queue, multi-stage journey, front-office Service Desk, specialist Station (My Desk), WhatsApp AI conversation, bilingual lobby TV callout, and deposit/invoice — unified in one multi-tenant operating system.

---

## Executive Snapshot

| Dimension | Verified Qmova Reality |
|---|---|
| **Category** | B2B Vertical SaaS + Embedded Payment Orchestration ("Visit & Queue Operations OS") |
| **Core Thesis** | Replace **$2,000–$6,000+ proprietary lobby kiosks** and fragmented booking/SMS tools with browser-native workflows on **existing phones, tablets, desktops, QR posters & Smart TVs** |
| **Codebase & Data Scale** | Multi-tenant **Next.js 16 + NestJS 11 + PostgreSQL/Prisma (`82` models, `32` enums) + Redis/BullMQ + Socket.IO** monorepo with `@yq/shared` canonical contracts |
| **Vertical Breadth** | **7 flagship commercial packs** (*Clinics, Restaurants, Salons & Spas, Banks & Counters, Auto & Tech Repair, Events, Retail & Offices*) + **14 seeded industry flow blueprints** |
| **Dual-Workspace OS** | **Service Desk** (front-office traffic & billing) synchronized in real time with role-scoped **Station / My Desk** (`focus`, `split`, `kds` modes across `10` widgets & `9` record schemas) |
| **Signature Moats** | **10-step branching Visit Journey engine**, **action-taking 8-tool WhatsApp AI**, **cheapest-channel-first cascade**, **ticket-only bilingual neural TV**, **Wait-threshold Google Review Firewall**, **AI Copilot with atomic undo** |
| **Target Markets (PPP)** | Localized currency, tax & billing rails for **South Africa (`ZAR` / Paystack / Ozow)**, **India (`INR` / Razorpay / GST)**, **USA (`USD` / Stripe)**, **Europe (`EUR` / Stripe / GDPR)** |

---

## 1. The Idea & The Problem: Why Service Delivery Still Bleeds Money

Every physical service business — a clinic, salon, restaurant, bank branch, auto bay, retail pickup desk, or conference — faces the same paradox: **delivering the actual service takes specialized skill, yet most customer frustration and revenue loss happens *between* arrival, handoff, and checkout.**

Backed by published industry studies referenced across Qmova's platform (`frontend/src/content/industries/benchmarks.ts`):

1. **Perishable Slot Loss (No-Shows):**
   - Medical practices lose an average **23%** of scheduled appointments across **105 studies** — climbing to **43%** in public African clinics (*Dantas et al., Health Policy*).
   - Barbershops lose **21.16%** of bookings (`3.8%` across wider salons over 3M+ bookings, *Fresha / Professional Beauty*).
   - Free-registration events suffer **~28%** median no-shows vs **~17%** at paid events (*PheedLoop Event Data Lab*).
   - Reminder text outreach lifts attendance from **67.8% to 78.6%** (*Cochrane review across 7 trials, 5,841 patients*), while deposits drop restaurant no-shows from **2.47% down to 0.80%** (*Resos across 3.77M bookings*).

2. **Blind Lines & Walk-Away Churn:**
   - **65%** of consumers prefer booking vs standing in line, **3 in 5 (60%)** have physically walked out of a line before being served, and **54%** will stay longer if placed inside a transparent **virtual queue** (*Waitwhile 2024–2025*).
   - In banking lobbies, **17%** of visitors abandon within **3 minutes** and **50%+** leave if forced past **10 minutes** (*Verint*).
   - **81%** of diners will walk away if wait times exceed **30 minutes** without a booking (*Toast*).

3. **Broken Multi-Stage Reality:**
   - Real service visits are rarely a single step. A clinic patient moves through *Reception → Triage Vitals → Doctor → Lab → Pharmacy → Checkout*. A vehicle repair moves through *Intake → Multi-Point Inspection → Customer Quote Approval → Repair → QA → Pickup*.
   - Conventional calendars track *only the start time* — forcing receptionists to walk clipboards, doctors/mechanics to shout down hallways, and customers to repeatedly crowd the front desk asking *"Who's after me?"*

4. **Expensive Messaging Tax & Phone Tag:**
   - **68%** of service customers want text status updates vs **16%** who want phone calls (*J.D. Power 2024*), yet businesses either burn staff hours making manual status calls or pay per-SMS SaaS markups on every ping.

5. **Silent Reputation Bleed:**
   - **97%** of local consumers read online reviews before picking a business, **47%** won't visit businesses with fewer than **20 reviews**, and **88%** prefer businesses that respond to reviews (*BrightLocal*). Without automated timing, angry long-wait customers post 1-star reviews while smooth visits walk out silently.

---

## 2. The Market Gap & Competitive Wedge

Incumbents leave a massive gap between heavy hardware contractors and lightweight booking widgets:

```
                        HIGH WORKFLOW & FLOOR DEPTH
         (Multi-stage journeys, TV screens, role desks, SLA, compliance)
                                     ▲
                                     │
   ┌─────────────────────────────────┼─────────────────────────────────────┐
   │  LEGACY QUEUE HARDWARE          │              ★ QMOVA ★              │
   │  (Qmatic, Wavetec, Skiplino)    │  • Zero kiosks — BYO TVs & tablets  │
   │  • $2,000–$6,000+ kiosk units   │  • Day-1 launch via 14 blueprints   │
   │  • 4–8 week on-site installs    │  • 10-stage branching Visit Flow    │
   │  • Heavy maintenance retainers  │  • Action WhatsApp AI + Push cascade│
   │  • One-way SMS, zero WhatsApp AI│  • Dual Service Desk + Station OS   │
   └─────────────────────────────────┼─────────────────────────────────────┘
HIGH CAPEX & LOCK-IN ────────────────┼─────────────────────────────────────► ZERO CAPEX & SELF-SERVE
   ┌─────────────────────────────────┼─────────────────────────────────────┐
   │  VERTICAL SILOS                 │  CALENDAR / WAITLIST LINKS          │
   │  (Jane, Toast, Tekmetric,       │  (Calendly, Square, basic waitlist) │
   │   Boulevard, Cvent)             │  • No blended walk-in + appt line   │
   │  • Built for 1 niche only       │  • No TV lobby board / voice calls  │
   │  • Separate POS/EHR contracts   │  • Stops at "Check-In" — no stages  │
   │  • Weak cross-location AI flow  │  • Zero clinical/inspection/formula │
   └─────────────────────────────────┼─────────────────────────────────────┘
                                     ▼
                        LOW WORKFLOW & FLOOR DEPTH
```

### Why Competitors Lose Against Qmova
| Incumbent Type | Structural Weakness | Qmova's Decisive Advantage |
|---|---|---|
| **Legacy Queue Hardware** *(Qmatic, Wavetec, Qless)* | **$2,000–$6,000+ per floor kiosk** + display controllers + 4–8 week field installs + SMS-only per-message fees + extra licenses for voice/CRM. | Runs in any modern browser: **QR door posters, counter tablet kiosks, smart TV browsers, and customer phones** at a fraction of CapEx. |
| **Simple Booking Tools** *(Calendly, Acuity, Fresha basics)* | Only schedule time slots — break down when walk-ins arrive, when stages branch (*Vitals → Lab*), or when waiting rooms need live callouts. | Blends **bookings + walk-ins + waitlist auto-offers** into one fair priority line driving **10-step branching workflows**. |
| **Western SaaS Waitlists** *(Waitwhile, Qminder)* | Priced in **USD** (`$100–$500/mo/location`), making multi-branch adoption unaffordable in South Africa (`ZAR`) & India (`INR`); thin specialist execution tools inside the room/bay. | **PPP regional pricing** (`R699` / `₹1,999` / `$49` / `€49`), **WhatsApp-first AI agent** (essential in ZA/IN/EU), plus **role-tailored Station workspaces** with voice dictation & proof uploads. |
| **Deep Vertical ERPs** *(Epic, Toast POS, Tekmetric)* | Require months of training, rip-and-replace POS/EMR migration, and lock businesses into rigid hardware. | **Sits cleanly alongside existing EMR/POS/DMS software** — fixing arrival, pacing, customer messaging, lobby clarity, deposits, and reviews without operational disruption. |

---

## 3. System & Technology Architecture (What Is Actually Shipped)

Qmova is engineered as an enterprise-grade, type-safe monorepo (`@yq/shared` + `backend/` + `frontend/`):

```mermaid
flowchart TB
    subgraph Clients["Zero-Install Browser Touchpoints"]
        CP["Customer Portal & Installable PWA<br/>(Custom Domain / Subdomain · 5 Vibes)"]
        TV["Lobby TV Board & Edge Neural TTS<br/>(Ticket-Only / Initials / Full Name)"]
        KS["Door Tablet Kiosk & QR Posters"]
        SD["Service Desk (Front Office)<br/>Flow / Stage / List + Visit Sheet"]
        ST["Station / My Desk (Specialists)<br/>Focus / Split / KDS + Voice + Camera"]
        SA["Super Admin Control Plane<br/>Unit Economics, PPP Price Book, Take-Rates"]
    end

    subgraph Edge["Routing & Transport"]
        MW["Next.js 16 Middleware<br/>Host -> Custom Domain / Tenant Rewrite"]
        WS["Socket.IO + Redis Adapter<br/>Real-Time Rooms & Cross-Node Sync"]
        WH["HMAC / Timing-Safe Webhooks<br/>Meta Cloud v21 · Evolution · SNS · Stripes/Paystack"]
    end

    subgraph Core["NestJS 11 API + BullMQ Async Workers"]
        VF["Visit & 10-Step Journey Engine<br/>Branching · Deferred Trips · Redemptions"]
        NC["Notification Orchestrator<br/>Socket -> Push -> SES -> WhatsApp + Quiet Hours"]
        WAI["WhatsApp AI Agent (8 Tools)<br/>Gemini -> Groq -> OpenRouter + STOP Guard"]
        PAY["Commerce & Take-Rate Engine<br/>Paystack · Stripe Connect · Razorpay · Tax PDF"]
        COP["AI Copilot & Draft Engine<br/>60+ Setting Keys · Confirm/Undo/AuditLog"]
        SEC["Tenant Guard, Membership Scope, RBAC,<br/>Clinical Gate, SAML/OIDC SSO, API Keys"]
    end

    subgraph Data["Persistence & Cryptography"]
        PG["PostgreSQL + Prisma 7.8<br/>82 Models · 32 Enums · Tenant Extensions"]
        RD["Redis Cluster<br/>BullMQ · Rate Limits · Bot Locks · Cache"]
        KMS["AES-256-GCM Field Encryption<br/>Clinical Notes · Rx · SMTP · Tokens"]
    end

    Clients <--> Edge <--> Core <--> Data
```

### Verified Tech Stack Highlights
- **Shared Contract Layer (`@yq/shared`):** Single source of truth for plans/limits/PPP prices (`plans.ts`), customer portal themes/PWA/TTS defaults (`experience.ts`), canonical 7-industry & Station role schemas (`industries.ts`, `station-templates.ts`), and 60+ Copilot setting schemas (`copilot-registry.ts`).
- **Backend (`NestJS 11`, `Prisma 7.8`, PostgreSQL, `Redis/BullMQ`):** Modular event-driven architecture (`OutboxEvent` reliability, `@nestjs/event-emitter`, `@nestjs/schedule` cron jobs for end-of-day sweeps, appointment reminders, waitlist expiry, and recurring ZAR billing).
- **Cryptography & Safety (`backend/src/crypto/`):** Application-level **`AES-256-GCM` authenticated field encryption** for `ClinicalNote`, `Prescription`, `PatientMedicalProfile`, tenant `smtpConfigEncrypted`, and WhatsApp credentials — encrypted at rest and decrypted only after tenant + RBAC (`hasClinicalAccess`) verification.
- **Horizontal Real-Time Fabric:** `@socket.io/redis-adapter` synchronizes tenant/location rooms, visit stages, TV callouts, and internal team chat instantaneously across worker nodes.
- **AI & Neural Audio Stack:** `@google/genai` primary runtime with automatic **Groq → OpenRouter** HTTP fallback (`CopilotService` & `AiService`), prompt-injection isolation (`<untrusted_data>` / `<customer_message>` framing), and **`msedge-tts`** server-side neural voice synthesis for bilingual lobby TV announcements.
- **Cloud & Communications:** **AWS SES v2** (DKIM verification, custom domains, raw MIME `.ics` calendar attachments, SNS bounce/complaint webhook signature verification with SHA-256 cert checks), **AWS S3** / upload proofs, **Web Push (`web-push` VAPID)**, **Meta WhatsApp Graph API v21.0**, and **Evolution API** self-hosted Baileys bridge.

---

## 4. Deep-Dive: Every Feature Module, How It Works & Real-World Value

### 4.1 Branded Customer Portal, 5 UI Templates & Zero-App PWA
*Files: `frontend/src/components/customer/CustomerPortalShell.tsx`, `frontend/src/pages/api/manifest.ts`, `frontend/src/pages/customer/status/[id].tsx`, `frontend/src/components/CustomerLiveAlertsBar.tsx`, `frontend/src/components/settings/experience.tsx`, `shared/experience.ts`*

- **How It Works:**
  1. **Zero-Friction Routing:** Every business automatically receives `{subdomain}.qmova.yqbuddy.com`. Enterprise workspaces can map custom hostnames (`book.yourclinic.com`) via DNS verification (`CustomDomainService`), preserving clean white-label URLs without exposing platform links (`middleware.ts`, `getTenantUrl`).
  2. **5 Curated UI Templates / Vibes:** Inside **Settings → Customer Experience → Portal Branding**, owners pick a complete design personality:
     - **`Modern Studio`** (*Plus Jakarta Sans*, crisp slate neutral) — clinics, salons, modern retail.
     - **`Clinical Calm`** (*Plus Jakarta Sans + Inter*, reassuring soft teal surface `#F2F7F6`) — hospitals, diagnostics, dental.
     - **`Editorial Luxury`** (*Instrument Serif* gallery headings + warm ivory canvas `#FAF8F5`) — aesthetic spas, boutiques, lounges.
     - **`Warm Hospitality`** (*Newsreader* warm sand `#FBF7F2`, pill buttons) — restaurants, cafes, events.
     - **`Bold Express`** (*Geist* geometric display, high-contrast sharp edges `#F4F4F5`) — auto service, tech repair, banks.
  3. **WCAG AA Dynamic Color Engine (`buildBrandTheme()`):** Using perceptual OKLab color mixing, Qmova generates accessible button fills (`>= 4.5:1` contrast against foreground text), soft card tints (`--brand-soft`), borders, dark/light/auto mode palettes, and customizable corner (`sharp`/`rounded`/`pill`) and motion (`smooth`/`crisp`/`gentle`/`none`) styles — plus a **"Remove Powered by Qmova Badge"** white-label switch gated cleanly under `customBranding`.
  4. **Account-Free Live Ticket Pass & Installable PWA:** Once booked or checked in, `/customer/status/[id]` loads a live WebSocket tracker showing exact queue position, estimated wait & finish times, room/wing wayfinding directions, step-by-step itinerary progress bar, interactive step forms/orders/payments, `.ics` calendar export, Wake-Lock screen-awake keeping, muteable arrival audio chime, and tenant-branded **Add-to-Home-Screen PWA manifest** (`/api/manifest`) supporting lock-screen **Web Push** alerts.
- **Problem Solved & Business Impact:** Eliminates the 80%+ drop-off caused by forcing walk-in customers to download a native App Store binary, while giving independent businesses luxury agency-grade brand ownership that keeps marketplace competitors off their booking flow.

### 4.2 Intake, Appointments, Waitlist & Capacity Automation
*Files: `backend/src/booking-rules/*`, `backend/src/appointment/*`, `backend/src/block-off/*`, `backend/src/integrations/google-calendar/*`*

- **How It Works:**
  - **Slot Availability & Concurrent Capacity (`slot-availability.ts`):** Computes real open slots from branch opening hours, staff weekly schedules, date exceptions, block-offs (breaks/holidays), service duration + buffer times, and concurrent seat/bay capacity.
  - **Geolocation & Nearest Branch Finder:** Browser GPS computes Haversine distance (`haversineKm`) to sort multi-branch locations automatically and can optionally enforce a **check-in geofence radius** (`checkinRadiusMeters`) so customers only mark *"I'm Here"* when genuinely near the venue.
  - **OTP Anti-Spam Verification:** Configurable WhatsApp/Email OTP verification on booking or self check-in prevents fake ghost bookings.
  - **Recurring Appointment Series (`AppointmentSeries`):** Schedules weekly/monthly repeat visits cleanly in one flow.
  - **Waitlist Auto-Offer Engine (`waitlist-offer.service.ts`):** When a booked customer cancels, Qmova automatically matches waitlisted customers by service/branch/time window and dispatches a timed claim offer so dead chair/room hours convert back into revenue while staff sleep.
  - **Two-Way Google Calendar Sync:** Prevents double-booking by blocking slots occupied on a practitioner's external Google Calendar and pushing Qmova bookings back out.
  - **Delay & Reminder Automation:** Runs cron reminders ahead of scheduled start times (`appointment-reminder.cron.ts`) and warns late customers or shifts queues cleanly.
- **Problem Solved:** Recovers lost capacity from sudden cancellations, ends receptionist calendar double-entry, and keeps walk-ins outside the lobby from prematurely stealing chair turns.

### 4.3 The 10-Stage Branching Visit Journey Engine
*Files: `backend/prisma/schema.prisma`, `backend/src/service-flow/*`, `backend/src/visit-step/*`, `frontend/src/components/journeys/*`, `frontend/src/components/settings/VisitFlowTab.tsx`*

Most queue platforms model a visit as one flat state (`Waiting → Serving → Done`). Qmova models a **directed, conditional state machine** (`ServiceFlow` → `FlowStepTemplate` → `FlowStepTransition` → live `VisitStep` rows → immutable `VisitStepEvent` audit trail) visualized in a React Flow (`@xyflow/react`) node graph inside Settings:

| Step Type | Real-World Behaviour & Shipped Mechanics |
|---|---|
| `CHECK_IN` | Registers arrival, validates OTP/GPS radius, assigns ticket/prefix (`displayId`), opens next steps. |
| `SERVICE` | Routes visitor to a specific room/desk/provider role with live `Queue` placement, expected duration, and spatial map guidance (`buildingWing`, `floorNumber`, `roomNumber`, `mapImageUrl`). |
| `CHECKPOINT` | Fast pass/verify gate (security badge, document check, nurse triage clearance) with `requiresQrScan` support. |
| `FORM` | Renders dynamic per-stage intake/consent questions (`formConfig`) solvable by the customer *or* by staff. |
| `ORDER` | Displays catalog items (`ServiceCatalogItem` / custom `orderItems`) so diners/patients/clients add items directly inside the stage, updating `Visit.lineItems` & `balanceDue` via server-verified pricing. |
| `COLLECTION` | Issues redeemable allowances scaled per `accompanyingGuests` (`entitlementFixed`/`entitlementFormula`) with **`preventDoubleRedemption` atomic enforcement** (meals, drinks, swag bags, pharmacy refills, samples). |
| `WAITING_PERIOD` | Timed hold/prep stage (`deferredByDays`/`deferredByHours`) for lab results, hair processing, kitchen firing, or parts arrival — auto-notifies customers & unlocks the follow-up pickup stage hours or **days later**! |
| `PAYMENT` | Blocks progression (or logs balance) via Stripe/Paystack online link or counter cash/card/EFT before releasing the next stage (e.g., Pay before Key Pickup). |
| `NOTIFICATION` | Automated stage-triggered custom WhatsApp/Email/Push milestone update. |
| `CHECK_OUT` | Closes visit, generates tax invoice, triggers Wait-Threshold Review Request. |

- **Conditional Branching & Repeatable Safeguards:** Staff select explicit `outcomeOptions` when completing a stage (e.g., *"Needs Diagnostics"* vs *"Discharged"*), and `evaluateNextSteps` evaluates `FlowStepTransition` rules dynamically. Repeatable stages are strictly capped (`MAX_REPEAT_PER_STEP = 5`) with circular loop prevention and per-role gating (`allowedStaffRoles`).

### 4.4 Dual-Workspace Architecture: Service Desk vs Station (My Desk)
*Files: `frontend/src/pages/dashboard/service-desk.tsx`, `frontend/src/components/visit-sheet/*`, `frontend/src/pages/dashboard/my-desk.tsx`, `frontend/src/components/my-desk/*`, `frontend/src/components/settings/StaffViewBuilder.tsx`, `shared/industries.ts`, `shared/station-templates.ts`*

Qmova explicitly separates **orchestration** from **execution** — two purpose-built workspaces sharing one live Socket.IO event fabric:

1. **Service Desk (`/dashboard/service-desk`) — Front Office & Managers:**
   - **Three Switchable Views:** *Flow Board* (columns by ticket state), *Journey Stage Board* (watch every active stage bottleneck side-by-side), and *List View*.
   - **Total Floor Control:** 2-tap walk-in creation (even for walk-ins with zero phone), QR check-in scanner, emergency queue pause/resume, priority bumping, queue transfer, and the rich **Visit Sheet** drawer handling stage overrides, custom pricing/invoices, Stripe/Paystack refunds, WhatsApp inbox replies, and encrypted clinical tabs (only if user has `clinical:read/write`).

2. **Station / My Desk (`/dashboard/my-desk`, `/dashboard/station`) — On-Ground Specialists:**
   - **Settings-Only Layout Governance:** Only Owners/Admins/Managers create and assign Station layouts inside **Settings → Team & Station Builder**. Staff cannot override or switch layouts inside Station — ensuring clinical safety, role discipline, and zero UI clutter.
   - **Three Admin-Configured Density Modes:** `focus` (single-card large tap targets for mechanics/stylists/waiters/gate scanners), `split` (queue rail + workspace + dossier for doctors/tellers/advisors), and `kds` (elapsed-time color-coded tile cards for kitchens/triage).
   - **Shift & Utility Strip (`StationShiftBar`):** Server-persisted availability (`Available` / `Busy` / `On Break` via `PATCH /staff/me/status`), quick countdown prep/processing timers (`5m/10m/15m/35m`), direct QR scan trigger, and one-click **AI Visit Brief** summarizing intake & context before calling the visitor.
   - **10 Modular Widgets & 9 Structured Record Schemas:** Includes **Live `VisitStep` Pipeline** controls, **`StructuredRecordWidget`** (schema-driven *Vitals*, *SOAP*, *Rx*, *Color Formula*, *Digital Inspection Pass/Watch/Fail*, *KYC & Warm Handoff*, *Table/Order Notes*, *Pickup Check*, *General Note* with **Web Speech Voice Dictation**, quick-note chips, and private photo/PDF proof attachments via `VisitAttachment`), **`ClinicalNotesWidget` & `PrescriptionWidget`** (AES-256-GCM encrypted, Meta Cloud + Evolution + Email Rx delivery logged to `NotificationLog`, strictly gated by `hasClinicalAccess`), **`CustomerHistoryWidget`**, **`ScheduleWidget`**, **`QueueGridWidget`**, and **`TeamCommsWidget`** (`TEAM` / `MANAGERS` / `DIRECT` chat with ticket tagging).

### 4.5 Omnichannel Messaging Cascade & Action-Taking WhatsApp AI
*Files: `backend/src/notifications/*`, `backend/src/whatsapp/*`, `backend/src/ai/ai.service.ts`, `backend/src/email/*`, `frontend/src/pages/dashboard/inbox.tsx`, `frontend/src/components/settings/communications/*`*

1. **Cheapest-Channel-First Waterfall (`NotificationOrchestratorService`):**
   - For every visit milestone, Qmova suppresses redundant paid messages:
     1. **Live Browser / Socket Heartbeat** (`$0`) — if customer is actively viewing `/customer/status/[id]`, update screen + play audio chime without sending paid messages.
     2. **Free Lock-Screen Web Push** (`$0`, VAPID) — if customer enabled push alerts or installed the tenant PWA.
     3. **Branded Transactional Email** (`~$0.0001`, AWS SES v2 / Custom Domain DKIM / Custom SMTP + `.ics` calendar pass + bounce/complaint SNS circuit breaker).
     4. **WhatsApp** (Meta Cloud API v21.0 or self-hosted Evolution API) — triggered strictly according to urgency rules, branch **Quiet Hours**, and a hard **Daily WhatsApp Spend Cap** (`dailySpendCapUsd`).

2. **Grounded 8-Tool WhatsApp AI Agent (`WhatsappAiService` + `AiService`):**
   - Customers message the business's **existing trusted WhatsApp number** — no new app or bot phone needed.
   - **Auto-Grounded Context:** Injects live branch names/addresses/timezones and non-archived services/prices/durations into instructions; enforces `<customer_message>` prompt-injection wrapping and automatic language mirroring.
   - **Resilient AI Failover & Safety:** Configurable Gemini model with **Groq → OpenRouter** automatic fallback, capped at `4` tool iterations per turn, global **`STOP` / `UNSUBSCRIBE` / `OPTOUT` / `START`** compliance, burst rate limits, and Redis `2-hour` + DB human-handover locks.
   - **8 Executed Function Tools:** `getQueuePosition`, `getWaitTime`, `getJourneyStatus`, `bookAppointment` (strict service validation — never silently defaults to index 0), `checkInTodayAppointment`, `cancelVisit`, `getPaymentLink`, and `transferToHuman` (mutes automation and fires real-time `HUMAN_HANDOVER_ALERT` into the shared Staff Inbox).

### 4.6 Lobby TV Displays, Bilingual Neural Voice & Kiosk Mode
*Files: `frontend/src/pages/tv/[tenantId].tsx`, `frontend/src/components/settings/announcements.tsx`, `frontend/src/pages/dashboard/display-picker.tsx`, `backend/src/announcements/`*

- **Any Smart TV Browser:** Open a tenant/location/queue/zone URL cleanly on any TV or wall monitor. No dedicated media-player appliance needed.
- **Privacy-First Defaults:** Automatically enforces **`TICKET_ONLY`** privacy for healthcare/clinical workspaces (preventing PHI name leaks in lobbies), with `INITIALS` or `FULL_NAME` options per location.
- **Bilingual Edge Neural TTS (`msedge-tts`):** Plays customizable arrival chimes (`classic`, `soft`, `bell`) and speaks ticket numbers + room/counter guidance clearly across **EN, HI, AR, ES, FR, DE** — plus **Enterprise Multi-Zone Voice Routing** so Ground Floor Triage and Level 2 Pharmacy call only their own zones.

### 4.7 Deposits, Counter Checkout, Invoices & Tax Compliance
*Files: `backend/src/tenant-payments/*`, `backend/src/booking-rules/*`, `backend/src/invoice/*`, `frontend/src/components/settings/payments.tsx`*

- **Flexible Payment Timing:** Collect upfront during online booking, upon check-in, or prior to final checkout (`allowUnpaidCheckout`, `checkinPayMode`).
- **Cancellation & No-Show Revenue Shield (`CancellationPolicy` + `fee-calculator.ts`):** Configure free-cancellation windows (e.g., 24h) and automated percentage/fixed no-show/late-cancel charges stored on the `BookingCharge` ledger.
- **Direct Merchant Clearing:** Funds settle directly into the business's connected **Paystack Direct Bank Subaccount** (South Africa / Africa) or **Stripe Connect Express** (global cards, Apple Pay, Google Pay).
- **Offline Counter Parity & Branded Tax Invoices:** Record cash, physical card machine, or EFT bank transfers (with uploaded proof slip) at zero platform fee. Auto-generates itemized **PDF Tax Invoices** (`TaxConfig` supporting 15% ZA VAT, 18% India GST, EU VAT reverse charge, US sales tax) and processes one-click partial/full refunds.

### 4.8 Analytics, Anomaly Detection & Super Admin Control Plane
*Files: `backend/src/analytics/*`, `backend/src/super-admin/*`, `frontend/src/pages/dashboard/analytics.tsx`, `frontend/src/pages/super-admin/*`*

- **Tenant Operational Analytics:** Live wait-time histograms, service duration distributions, no-show rates, busiest hour-of-week heatmaps, branch rollups (`crossBranchAnalytics`), CSAT feedback scores, and downloadable CSV exports.
- **Super Admin SaaS OS (`/super-admin/*`):** Built-in multi-region SaaS command center for platform operators:
  - Tenant lifecycle governance, plan/feature overrides, enterprise inquiry pipeline, and live impersonation audit.
  - **Regional PPP Price-Book Manager:** Edit monthly/annual plans per currency (`ZAR`, `INR`, `USD`, `EUR`) with one-click regional presets (`SuperAdmin -> Pricing`).
  - **Per-Tenant Take-Rate Manager (`TenantTakeRate`):** Configure bespoke `bps`, fixed minor fees, and caps per merchant contract.
  - **Platform Unit Economics Telemetry (`SuperAdminAnalyticsService`):** Tracks real per-tenant, per-vertical, and per-country visits, WebSocket vs Push vs Email vs WhatsApp counts, estimated **WhatsApp/Email/AI USD COGS**, and net **SaaS + Take-Rate margin**.

### 4.9 AI Copilot (Natural-Language Ops & Settings Orchestrator)
*Files: `backend/src/copilot/*`, `shared/copilot-registry.ts`, `frontend/src/components/copilot/CopilotSidebar.tsx`*

- **60+ Verified Settings Knowledge Base:** Operators ask questions or request config edits in plain English across workspace, branch, opening hours, quiet hours, TV voice/privacy, chatbot, email, tax, reviews, branding, and OTP.
- **Explain-Confirm-Execute-Undo Architecture:** Copilot inspects live values, stages validated multi-field patches or `ServiceFlow` journey mutations (`CopilotActionDraft`) with explicit human confirmation cards, links directly to affected settings screens, records `AuditLog` before/after snapshots, and supports **1-click Undo / Rollback** — avoiding destructive blind cascades.

### 4.10 Security, RBAC, SSO & Developer Platform
*Files: `backend/src/auth/*`, `backend/src/membership/*`, `backend/src/sso/*`, `backend/src/developer/*`, `backend/src/webhooks/*`, `backend/src/audit/*`*

- **Four-Layer Isolation:** Tenant-level Prisma guards (`withTenant`), Membership **Branch & Service Scoping**, Role hierarchy (`OWNER`, `ADMIN`, `MANAGER`, `STAFF`), and per-page/action grants (`flow:advance`, `flow:skip`, `flow:redeem`, `flow:revert`, `payments:record`, `clinical:read/write`).
- **Enterprise Auth:** Email/password, Google OAuth, and full **SAML 2.0 + OIDC Single Sign-On** (`@node-saml/node-saml`, `jose`).
- **Developer Readiness:** Scoped **REST API Keys** (`public-api.controller.ts` — explicitly strips clinical/payment secrets), SSRF-validated **HMAC-signed outbound CRM Webhooks**, redacted **Audit Logs**, and GDPR/POPIA customer export/erasure tools.

---

## 5. Industry-by-Industry Competitive Edge (All 7 Core + 14 Blueprints)

Beyond the 7 commercial packs below, Qmova ships **7 additional backend flow blueprints** (`government_and_civic`, `hospitality_and_accommodation`, `fitness_and_recreation`, `logistics_and_supply_chain`, `education_and_training`, `legal_and_professional`, `corporate_and_hr`) totaling **14 ready-to-launch vertical setups**:

| Industry | Real-World Bottleneck Solved | Pre-Built Multi-Stage Journey | Dedicated Station (My Desk) Edge | Why Customers Choose Qmova Over Alternatives |
|---|---|---|---|---|
| **1. Clinics & Healthcare** | **23%–43%** no-shows; waiting-room privacy leaks; nurses/doctors shouting for charts. | `Check-In` → `Triage & Vitals` → `Consultation` → *(conditional)* `Diagnostics/Lab` → `Pharmacy/Rx` → `Checkout` | **Consult Desk & Triage Station:** Encrypted vitals + SOAP + e-Rx (WhatsApp/Email), gated by `clinical:read/write`, voice dictation, floor/room guidance. | **Zero EHR migration** — runs cleanly beside existing EMR/claims systems; **Ticket-Only TV screens** + **WhatsApp deposits**. |
| **2. Restaurants & Cafes** | **81%** walk off >30m wait; high-margin reservation no-shows; messy kitchen-to-runner timing. | `Host Check-In` → `Table Assignment` → `Order Menu` → `Kitchen Prep (Timer)` → `Runner Pass` → `Settlement` | **Floor Station & Kitchen Pass (`KDS` mode):** Timer-colored cards, pinned allergy banners, catalog order add-ons, prep timers, check-ready pings. | **$0 hardware** (no Toast/SevenRooms POS lock-in); deposit protection drops no-shows; live guest phone tracker keeps tables waiting at the bar instead of clogging the door. |
| **3. Salons, Barbers & Spas** | **21.16%** barber no-shows; forgotten hair dye formulas; wasted processing gaps. | `Arrival & Style Brief` → `Main Treatment` → `Color Processing Timer (35m)` → `Wash/Finish` → `Checkout & Rebook` | **Stylist Chair (`Focus` mode):** Color Formula & Developer mix card, patch-test banner, countdown timer, before/after photo upload, retail upsell. | Keeps stylist memory consistent even if staff rotate; **auto-waitlist fills cancelled chairs**; **4–5★ clients funnel straight to Google Reviews**. |
| **4. Banks & Service Counters** | **50%+** leave after 10m; VIPs mixed with quick queries; customers repeating stories on transfer. | `Lobby QR/Kiosk Triage` → `ID/KYC Pre-Screen` → *(branch)* `Teller` / `Loan & Wealth Advisor` → `Approval` | **Teller Window & Advisor Desk:** KYC checklist, mandatory outcome codes, priority VIP flags, **1-tap Warm Transfer with full handoff note**. | Replaces **$2k–$6k Qmatic kiosks** and 6-week technician installs with $200 lobby tablets + smart TVs + full `VisitStepEvent` regulatory audit logs. |
| **5. Auto Service & Tech Repair** | **68%** demand text updates instead of calls; multi-day parts delays create lost phones/email chaos. | `Vehicle/Device Intake` → `Diagnostic Inspection` → `Awaiting Parts (Deferred Wait)` → `Approval & Repair` → `Pay Before Key Pickup` | **Service Bay (`Focus` mode):** Digital Pass/Watch/Fail inspection sheet, **camera defect photo attachments**, voice notes, WhatsApp approval & payment link. | Bridges physical bays and front service advisors without expensive DMS swaps; **collects online payment before vehicle/device release**. |
| **6. Event Organizers** | **~28%** free-event drop-off; slow gate lines; double-dipping on meals, drinks, and gift bags. | `Event QR Pass Scan` → `Seating/Zone Assign` → `Meal Redemption` → `Bar Drink Allowance` → `Swag/Gift Bag Pickup` | **Gate & Hospitality Scanner (`Focus` mode):** Continuous camera QR scanner + atomic `preventDoubleRedemption` entitlement tracking scaled by party size. | **Zero commission per ticket**, zero rented barcode guns — every staff smartphone turns into a fraud-proof entitlement scanner with live headcount analytics. |
| **7. Retail & Professional Offices** | Curbside/BOPIS pileups; tax/legal/visa consultations stalling when clients forget documents. | `Pre-Visit Doc Form` → `GPS Curbside "I'm Here"` → `Bin Check / Consultation` → `Action Notes & Follow-Up` | **Clienteling & Pickup Desk:** Past order/visit memory, bin/locker verification card, signed waiver/PDF attachments, instant rebooking. | Unifies online clienteling appointments, curbside arrival pings, and compliance document intake under one custom-branded domain. |

---

## 6. Business Model, Revenue Mechanics & Margin Architecture

### Three-Engine Monetization Stack
1. **Recurring High-Margin B2B SaaS Subscriptions (Primary Engine):**
   - Customers graduate naturally along **Branches** (`1 → 3 → 10+`), **Volume** (`1,000 → 2,500 → 10,000 → 100,000` visits/day), **Automation** (*AI TV Voice, WhatsApp AI Bot, Google Reviews*), and **Enterprise Governance** (*Cross-Branch Rollups, White-Label, Custom Domain, API, SSO, Multi-Zone TTS*).
   - **Product-Led Growth Trial:** 14-day no-card **Growth-level trial** (`50 visits/day`, max `700` total) drives organic activation before paywall conversion. Annual plans offer **~16.7% savings (`10 months for 12`)** to maximize net dollar retention and upfront cash flow.

2. **Embedded Payment Orchestration Take-Rate (`TenantTakeRate`):**
   - Counter payments (cash/EFT/in-person card machine) carry **0% Qmova platform fee**.
   - Online booking deposits, late-cancel fees, no-show captures, and WhatsApp payment links routed through tenant-connected **Stripe Connect Express** or **Paystack Direct Bank Subaccounts** generate automated platform split fees (`bps` + optional `fixedMinor` + `capMinor`, default `5.0%` legacy unless custom-contracted in Super Admin).
   - **Strategic Advantage:** Turns high-volume clinics, restaurants, and auto shops into **net-expansion accounts** automatically as online deposit adoption grows.

3. **Engineered Gross-Margin Protection:**
   - **Zero-Cost Socket + Web Push Deflection:** Prevents runaway notification COGS common in legacy SMS competitors by shifting 60–80%+ of routine pings off paid WhatsApp templates onto free live WebSockets/Web Push + pennies-per-thousand AWS SES emails.
   - **Hard Spend Guardrails:** Configurable **Daily WhatsApp Spend Cap** (`dailySpendCapUsd`), utility template rate limiting, AI loop caps (`MAX_TOOL_ITERATIONS = 4`), and multi-provider LLM cost arbitrage (`Gemini Flash` / `Groq` / `OpenRouter`) continuously audited in **Super Admin → Economics**.

---

## 7. Complete Subscription Tiers & Localized PPP Pricing Matrix

Verified directly from `shared/plans.ts`, `frontend/src/config/qmova-pricing.ts`, and `backend/src/plans/plans.service.ts`:

| Plan Tier | Included Quotas & Core Features | South Africa (`ZAR`)<br/>*Excl. 15% VAT · Paystack/Ozow* | India (`INR`)<br/>*Excl. 18% GST · Razorpay* | USA & Global (`USD`)<br/>*Excl. sales tax · Stripe* | Europe (`EUR`)<br/>*Excl. VAT / Reverse Charge · Stripe* |
|---|---|---|---|---|---|
| **14-Day Free Trial** | Mirrors **Growth** features · **1** branch · **10** staff · **15** services/queues · **50 visits/day** (`700` total) · Unlimited journey stages | **R0** | **₹0** | **$0** | **€0** |
| **Basic**<br/>*Solo & Small Venues* | **1** branch · **3** staff · **3** services/queues · **1,000** visits/day · **Max 3** journey stages · Walk-In QR, Online Portal, Checkout, Live TV, Email, *Powered by Qmova* badge | **R699 / mo**<br/>*R6,990 / yr* | **₹1,999 / mo**<br/>*₹19,990 / yr* | **$49 / mo**<br/>*$490 / yr* | **€49 / mo**<br/>*€490 / yr* |
| **Growth**<br/>*Busy Venues* | **1** branch · **10** staff · **15** services/queues · **2,500** visits/day · **Unlimited** stages · **Custom Branding** (removes badge + 5 UI templates), **AI TV Voice (bilingual TTS)**, **WhatsApp Inbox & AI Bot**, **Google Review Auditing** | **R1,399 / mo**<br/>*R13,990 / yr* | **₹3,999 / mo**<br/>*₹39,990 / yr* | **$99 / mo**<br/>*$990 / yr* | **€89 / mo**<br/>*€890 / yr* |
| **Plus**<br/>*Multi-Branch Groups* | **3** branches · **25** staff · **30** services/queues · **10,000** visits/day · Everything in Growth + **Cross-Branch Analytics**, **Full White-Label**, **CRM Webhooks** | **R2,499 / mo**<br/>*R24,990 / yr* | **₹7,999 / mo**<br/>*₹79,990 / yr* | **$199 / mo**<br/>*$1,990 / yr* | **€179 / mo**<br/>*€1,790 / yr* |
| **Enterprise**<br/>*Networks & Civic* | **10** branches (expandable) · **Unlimited** staff (`9,999`) · **100** services/queues · **100,000** visits/day · Everything in Plus + **Custom Domain & Custom SES DKIM Email**, **Developer REST API**, **Multi-Zone TV Voice**, **Priority SLA & SSO** | **R4,999 / mo**<br/>*R49,990 / yr* | **₹14,999 / mo**<br/>*₹149,990 / yr* | **$399 / mo**<br/>*$3,990 / yr* | **€349 / mo**<br/>*€3,490 / yr* |

> **Upgrade Triggers Built Into Product Physics:** Basic caps journey stages at **3** and omits WhatsApp AI + Neural Voice TV + Custom Branding — creating an effortless upgrade pull to **Growth**. Multi-branch openings automatically unlock **Plus** (`3 branches` + Cross-Branch Analytics). Custom white-label DNS domains, custom DKIM sender addresses, multi-floor zone TTS, and public API integrations cleanly monetize **Enterprise**.

---

## 8. Global Target Markets & Regional Execution Playbooks

Qmova is architected *from the ground up* to expand cleanly across four distinct commercial geographies without rebuilding core code:

### 1. South Africa (`ZAR` — High-Urgency Emerging Wedge)
- **Market Fit:** Severe walk-in wait congestion across clinics, municipal/civic desks, and automotive service bays alongside **43% average public-clinic no-show pressure** and **WhatsApp** functioning as the de facto universal internet interface.
- **Built-In Local Moat:** Priced accessibly in local **Rand (`R699–R4,999/mo`)**, cleared natively via **Paystack + Ozow**, auto-applying **15% VAT**, settling tenant deposits straight into local South African bank subaccounts (`SOUTH_AFRICAN_BANKS` bank code directory built in), and operating smoothly on budget Android tablets during power/connectivity blips without bulky kiosk PCs.

### 2. India (`INR` — High-Throughput Density Play)
- **Market Fit:** Massive OPD clinic, diagnostic chain, dental/eye center, dealership, and QSR volume where USD SaaS (`$100+`) is unviable, SMS goes ignored, and **WhatsApp + UPI** dominate daily consumer behavior.
- **Built-In Local Moat:** Sharp PPP tiering (**₹1,999–₹14,999/mo**), **Razorpay** SaaS checkout, **18% GST tax invoices**, **Hindi + English bilingual Edge Neural TV voice**, and native modeling of multi-step Indian outpatient journeys (*Registration → Vitals → Consult → Diagnostics → Pharmacy*) at zero hardware cost.

### 3. United States (`USD` — Labor-Shortage & Reputation Arbitrage)
- **Market Fit:** High front-desk reception labor costs, acute sensitivity to **Google Reviews (`97%` read reviews; `47%` skip `<20` reviews)**, HIPAA-conscious privacy expectations in clinic lobbies, and dissatisfaction with fragmented $300+/mo legacy queue/intake stacks.
- **Built-In Local Moat:** **$49–$199/mo** pricing undercuts legacy enterprise hardware and stacked single-feature tools; **Stripe Connect** accepts Apple Pay / Google Pay deposits in 2 clicks; **Ticket-Only Privacy AI Lobby TVs** avoid shouting patient names; and the **Smart Review Firewall** turns smooth appointments directly into 5-star Google Business Profile velocity.

### 4. Europe (`EUR` — Compliance, Privacy & Aesthetic Poise)
- **Market Fit:** Strict **GDPR** patient/customer privacy requirements, multi-language borders, aesthetic hospitality/clinic standards that reject industrial plastic lobby boxes, and **B2B VAT reverse-charge** invoicing rules.
- **Built-In Local Moat:** Native customer data export & erasure APIs, **GDPR-ready audit redaction**, **B2B reverse-charge EUR invoices (`€49–€349/mo`)**, **SAML/OIDC SSO**, multilingual neural voices (**EN / ES / FR / DE**), and **Editorial Luxury / Clinical Calm** custom-domain white-label portals indistinguishable from bespoke agency software.

---

## 9. Disciplined Boundaries (Why Qmova Deploys in 1 Day)

Enterprise buyers and investors distrust software that claims to replace everything overnight. Qmova wins rapid adoption because it maintains **clear, intentional boundaries**:
- Runs **beside** existing hospital EMRs, dealership DMS software, and restaurant POS printers — **not** claiming to be a certified inpatient HL7/FHIR hospital EHR, core banking ledger, OEM VIN parts lookup database, or thermal kitchen-chit hardware manufacturer.
- Uses **browser-first Web Push + PWA + smart TV web views + WhatsApp**, keeping implementation **zero-CapEx, zero-App-Store, and live inside 24 hours**.

---

## 10. Pitch Summary: Why Qmova Wins Now

1. **Real Shipped Depth, Not Vaporware:** **82 database models**, **14 vertical journey templates**, dual **Service Desk + Station OS**, **AI Copilot + 60-setting KB**, **8-tool WhatsApp AI**, **bilingual neural TV**, **multi-currency Paystack/Razorpay/Stripe**, and **PPP Super Admin pricing** are already engineered and integrated.
2. **Compelling ROI Story on Day 1:** One saved **$3,500 kiosk** or **2 recovered no-shows per month** pays for an entire year of Qmova Growth.
3. **Global Arbitrage + Local Rails:** Built once as a multi-tenant cloud OS, monetized globally with local currencies, tax laws, payment gateways, and languages across **South Africa, India, the USA, and Europe**.
