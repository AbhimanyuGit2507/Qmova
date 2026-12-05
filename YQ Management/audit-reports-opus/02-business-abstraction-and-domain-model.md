# Qmova: Business Abstraction & Domain Model Audit (Report 02)

**Persona:** Staff Product Architect and Domain-Driven Design Specialist
**Method:** Code-first. I read `backend/prisma/schema.prisma` in full (lines 1–1706) and read the core domain services directly. Every claim below cites `path:start-end` relative to the project root `YQ Management/`. If I did not open something, it is marked **UNVERIFIED**. I did not run builds, tests or servers.
**Bottom line:** The domain model is **3.5 / 10**. Walk-in queueing works and has real depth. But the model has two competing booking aggregates, six capacity truths of which the slot engine honours two, three journey mechanisms, four industry taxonomies, and roughly nine places that store price. Many schema columns are never read at runtime. The wedge ("custom online booking plus instant walk-in plus flow management") is spread across `Appointment`, `Visit`, `Queue`, `Service` and `ServiceFlow`, and these disagree with each other on the most basic question: *is this time slot free?*

---

## 1. Current Domain Model Autopsy

### 1.1 Entity map (with schema line ranges)

| Entity | Schema lines | What it actually is | Key observations |
|---|---|---|---|
| **Tenant** | `backend/prisma/schema.prisma:9-86` | Workspace, plus a large bag of settings | 38 scalar columns that mix branding, WhatsApp creds (`metaCloudToken` :44), chatbot, AI, tax (`taxConfig` :41), invoice counter (:37-38), `operatingMode` (:36), `businessType` (:32), `appointmentApprovalMode` (:20) and vestigial SMS columns (`smsConnected`, `smsProvider` :39-40). `ownerId` (:26) is a bare string with no relation. |
| **Membership** | **No `TenantMembership` model.** | `User.tenantId` (:119) is required and single-valued. `User.email` is globally `@unique` (:104). | A person can belong to exactly one tenant. Role is the `Role` enum (:110, enum :1251-1257). Scope is three string arrays on the user: `allowedLocationIds`, `allowedPages`, `allowedServiceIds` (:115-117), copied from `Invitation` (:459-461). A franchise owner, agency, locum doctor or multi-brand operator cannot be modelled. |
| **Staff** | `:619-649` | Bookable "provider" profile, separate from `User` | `userId` (:623) is a soft string with **no relation to User**. `locationId` is single (:622), so one provider works at one branch. It also has its own `skills` (:637), `weeklySchedule` JSON (:636), `exceptionDates` JSON (:633), `capacity` (:630) and `deskToken` (:638). |
| **Location** | `:516-547` | Branch | `timezone` defaults to `"UTC"` (:522). `businessHours` and `exceptionDates` are untyped JSON (:523-524). It also carries `buildingMap`/`totalFloors` (:532-533) and per-location `communicationConfig` (:534). |
| **Service** | `:565-617` | The "offering", and in practice the god object | 37 scalar columns. Duration (`expectedDuration`, `minDuration`, `maxDuration`, `avgActualDurationMins`, `emaExpectedDuration`), capacity (`concurrentSlots`, `bufferDuration`), booking rules, hours overrides, payment (`basePrice`, `paymentMode`, `requiresPayment`, `allowOfflinePayment`, `priceCurrency` default `"ZAR"`), SLA, skills, catalog flag and comms config. `locationId` is optional in the schema (:568) but required in code (`backend/src/service/service.service.ts:103-107`). |
| **Queue** | `:180-201` | Waiting line | M:N with Service (`"QueueToService"` :197). Has `maxCapacity` (:192), `formConfig` (:185, which duplicates `Service.formConfig` :576), `nextQueueId` (:184, a legacy routing pointer) and `tokenDisplayConfig` (:188). |
| **Appointment** | `:671-706` | Time reservation, aggregate #1 | 13-value status enum (:1292-1306). `staffId` and `resourceId` (:677-678). `paymentStatus` is a string (:689). |
| **Visit** | `:708-780` | On-site ticket **and**, for public bookings, the reservation: aggregate #2 | 15-value `VisitState` (:1320-1336). `scheduledTime` (:716) without an end. `queueId`, `assignedStaffId`, `assignedResourceId`, `operatorId → User` (:762). The deprecated `itinerary` (:743-744) is still executed. `flowId`/`flowStatus`/`currentStepId` (:748-750). `lineItems`/`balanceDue` (:751-752). `customerId` is **required** (:711), so every anonymous walk-in creates a Customer row. |
| **ServiceFlow** | `:934-953` | Journey definition, 1:1 with Service (`serviceId @unique` :937) | Also owns **payment policy** (`paymentTiming`, `checkinPayMode`, `autoSendInvoice`, `allowUnpaidCheckout` :944-947), which duplicates Service payment columns. |
| **FlowStepTemplate** | `:955-1013` | Journey stage definition | **≈50 columns.** It covers trigger, QR, entitlements, deferrals, expiry, physical wayfinding (floor/room/wing/map), pricing, ordering, notification rules and staff roles. `serviceId`/`queueId` (:963-964) are bare strings with no relations. |
| **FlowStepTransition** | `:1015-1028` | Branching edge | `toStepId` (:1018) and `flowId` (:1019) have **no relations**, so no referential integrity. |
| **VisitStep** / **VisitStepEvent** | `:1030-1072` / `:1074-1090` | Runtime instance of a stage, plus its event log | `assignedStaffId` (:1041) receives User ids, Staff ids or the literal `'SYSTEM'` (see 1.4). |
| **ServiceCatalog / Item** | `:1501-1515` / `:1517-1535` | Menu or price list | 1:1 with Service (`serviceId @unique` :1504). It competes with `FlowStepTemplate.orderItems` JSON (:1003) and `orderCatalogId` string (:1006). |
| **BlueprintFlow / BlueprintStep** | `:1172-1187` / `:1189-1229` | Industry template library | `BlueprintStep` is a near-copy of `FlowStepTemplate` (~37 duplicated columns). Templates also exist as TS constants in `backend/src/service-flow/industry-templates.ts:54-1561` and are seeded by `seed-blueprints.ts:13-130`. |
| **Resource** | `:652-669` | Room, chair or equipment | M:N with Service (:665). **No participation in any availability logic** (see 2.2). |
| **BlockOff** | `:915-932` | Closure window | Targets only tenant, location or queue (:918-919). It cannot target a staff member, resource or service. |
| **SlaPolicy** | `:133-142` | Wait thresholds plus escalation phones | Linked from Service (:592, :606). |
| **Customer** | `:492-514` | Tenant-scoped person | **No unique constraint on `(tenantId, phone)` or `(tenantId, email)`**. Matching is done ad hoc with `findFirst` and `OR` (`backend/src/visit/visit.service.ts:1321-1350`). |
| **BookingPayment** | `:1127-1170` | Payment against an appointment, visit or visit step | Stripe and Paystack columns are hard-coded side by side (:1140-1145). |
| **TenantPaymentAccount** | `:1092-1125` | Tenant payout account (Connect or Paystack) | |
| **VisitInvoice vs Invoice** | `:333-359` vs `:361-374` | Customer invoice vs a **legacy platform invoice stub** | `InvoiceService.generateInvoice` creates `amount: 0, currency: 'ZAR'` drafts (`backend/src/invoice/invoice.service.ts:35-61`). |
| **Plan / Subscription / Transaction** | `:272-293` / `:295-318` / `:240-256` | Platform billing | Limits are stored three ways: `Plan.maxQueues`/`maxVisits` columns (:286-287), `limits` JSON (:280), and `Subscription.metadata.customLimits` (`backend/src/subscription/subscription.service.ts:107-116`). Both `interval` and `billingInterval` exist (:285, :289). `Transaction` is Ozow-shaped (:246). |
| **ClinicalNote / Prescription / PatientMedicalProfile** | `:1440-1461` / `:1463-1482` / `:1484-1499` | Clinical records | No versioning, no signing, no clinician role. PatientMedicalProfile has **no writer** anywhere in the backend (only read in `backend/src/messages/messages.service.ts:669`). |
| Copilot*, TenantKnowledgeChunk, CopilotAnomaly | `:1537-1637` | AI layer | Embeddings are stored as JSON (:1609-1613). |
| PushSubscription, TenantEmailSettings, NotificationLog, CommunicationLog, Message, CustomerConversation, ChatSession | `:1639-1706`, `:428-448`, `:203-238`, `:415-426` | Messaging | `CommunicationLog` and `NotificationLog` are two delivery logs. |

### 1.2 ER sketch (as built)

```mermaid
erDiagram
  Tenant ||--o{ User : "single tenantId (no membership)"
  Tenant ||--o{ Location : has
  Tenant ||--o{ Staff : has
  User ||..o| Staff : "soft userId / email match"
  Location ||--o{ Service : offers
  Location ||--o{ Queue : hosts
  Service }o--o{ Queue : "QueueToService (auto 1 per service)"
  Service ||--o| ServiceFlow : "1:1 (auto-created)"
  Service ||--o| ServiceCatalog : "1:1"
  Service }o--o{ Staff : StaffToService
  Service }o--o{ Resource : "ResourceToService (unused)"
  Service }o--o| SlaPolicy : sla
  ServiceFlow ||--o{ FlowStepTemplate : steps
  FlowStepTemplate ||--o{ FlowStepTransition : "from (to = bare string)"
  BlueprintFlow ||--o{ BlueprintStep : "copy-of FlowStepTemplate"
  Appointment }o--|| Service : for
  Appointment }o--o| Staff : with
  Appointment ||--o{ Visit : "0..n (checkInAppointment)"
  Visit }o--|| Service : "MUTATES during journey"
  Visit }o--o| Queue : "MUTATES during journey"
  Visit }o--o| ServiceFlow : "flowId NEVER WRITTEN"
  Visit ||--o{ VisitStep : steps
  VisitStep }o--|| FlowStepTemplate : template
  VisitStep ||--o{ VisitStepEvent : log
  Visit ||--o{ BookingPayment : pays
  Appointment ||--o{ BookingPayment : pays
  Visit ||--o| VisitInvoice : invoice
  Visit ||--o{ ClinicalNote : notes
  Customer ||--o{ Visit : ""
  Customer ||--o{ Appointment : ""
  BlockOff }o--o| Location : ""
  BlockOff }o--o| Queue : ""
```

### 1.3 How the three canonical flows actually run

**A. Walk-in, of which there are two divergent paths.**
- *Kiosk, staff desk, QR join* → `POST /public-visit/queue/:queueId/join` (`backend/src/visit/public-visit.controller.ts:394-400`) or `VisitService.staffWalkIn` (`backend/src/visit/visit.service.ts:98-180`) → `VisitService.joinQueue` (`visit.service.ts:1242-1414`). This path checks queue CLOSED (:1264), **BlockOff** (:1268-1276), **Queue.maxCapacity** (:1278-1288) and the daily plan limit (:1312-1319). It upserts the Customer, issues a Redis token (:56-70), creates the Visit as `WAITING`, writes an outbox event, then `instantiateStepsForVisit`. **It never checks service or location opening hours.**
- *Web booking page or WhatsApp "join now"* → `POST /public-visit/join-multiple` (`public-visit.controller.ts:402-554`) → `VisitService.joinMultiple` (`visit.service.ts:1416-1857`). This path checks **service hours** via `isServiceOpen` (:1749-1760, implementation `backend/src/service/service.service.ts:372-446`), OTP and payment gating. **It never checks BlockOff or Queue.maxCapacity.**
- Result: the same "can this person join now?" question gets different answers depending on the door. A kiosk walk-in is accepted at 23:00 if the queue is ACTIVE. A web walk-in is accepted during a manager's BlockOff "lunch closure".

**B. Booking, of which there are three divergent paths.**
- *Public online booking* (the wedge): `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx:872` → `join-multiple` → `joinMultiple` creates a **Visit** with `scheduledTime`, `state SCHEDULED|CREATED|PENDING_PAYMENT`, `source 'APPOINTMENT'` (`visit.service.ts:1596-1602, 1776-1802`). **No `Appointment` row is created.** The slot is validated against `ServiceService.getAvailableSlots` (:1689-1708) plus a pessimistic `FOR UPDATE` lock on Service (:1711), and an overlap count that only counts **Visits** (:1727-1748). Provider choice (`providerId`) is copied straight into `assignedStaffId` (:1785) with **no staff-level conflict or schedule check**.
- *Admin, reception or AI booking*: `POST /appointments` → `AppointmentService.create` (`backend/src/appointment/appointment.service.ts:36-187`). It checks only same-staff overlap (:41-59), with **no hours, no concurrentSlots, no BlockOff, no slot-grid check**. `appointmentApprovalMode` is honoured **only here** (:96-104), so public bookings bypass manual approval entirely.
- *WhatsApp chatbot*: calls `joinMultiple` (creating a Visit) **and then** `prisma.appointment.create` for the same slot (`backend/src/whatsapp/whatsapp.chatbot.ts:1795-1845`). The slot engine counts both Visit `scheduledTime` and Appointment ranges (`service.service.ts:1055-1102`), so **one WhatsApp booking consumes two units of capacity**. The AI path (`backend/src/whatsapp/whatsapp-ai.service.ts:459-475`) builds the time as `${date}T${time}:00Z` (UTC, ignoring location timezone) with a fixed 30-minute duration.
- *Arrival*: `checkInAppointment` (`visit.service.ts:1932-2077`) spawns a Visit from an Appointment and picks the **first ACTIVE queue of the service, regardless of the appointment's location** (:1954-1966). `checkIn` (:2079-2181) calls `instantiateStepsForVisit` **again** (:2114-2126). For a public booking whose steps were already created in `joinMultiple` (:1820-1834), `instantiateStepsForVisit` has no idempotency guard (`backend/src/visit-step/visit-step.service.ts:217-333`), so root steps are duplicated.

**C. Multi-step journey.**
`advanceTurn` (`visit.service.ts:1859-1930`) or `startService` (:2183-2267) → `activateFirstPendingStep` (`visit-step.service.ts:470-487`) → `activateStep` (:489-597) → `advanceStep` (:599-787) → `evaluateNextSteps` (:1129-1568). Transitions are evaluated by `outcome` equality (:1181-1199), otherwise by `stepOrder` (:1200-1216). On a queue change the Visit's **`queueId` and `serviceId` are overwritten** (:1329-1336, :1410-1424), so the originally booked service is lost for analytics and invoicing. Completion with CHECKOUT payment sets `PENDING_PAYMENT` (:1455-1521). In parallel, `completeService` still walks the deprecated `Visit.itinerary` (`visit.service.ts:2550-2576`), and `Queue.nextQueueId` is still accepted on update (`backend/src/queue/queue.service.ts:81-102`). That makes **three journey mechanisms**.

### 1.4 Identity confusion (operator / staff / user)
- Desk-token JWTs set `userId = staff.id` (`backend/src/auth/jwt.strategy.ts:55-66`). `VisitController.startService`/`completeService` pass `req.user.userId` as `operatorId` (`backend/src/visit/visit.controller.ts:99-105, 126-140`). `Visit.operatorId` is an FK to **User** (`schema.prisma:762`). So desk-token operators write Staff ids into a User FK. This most likely fails as an FK violation (DB constraint behaviour **UNVERIFIED** at runtime).
- `VisitStepController.getActorId` prefers `staffId` over `userId` (`backend/src/visit-step/visit-step.controller.ts:24-31`). `VisitStep.assignedStaffId` therefore holds a mix of Staff ids, User ids and `'SYSTEM'`.
- Skills exist twice. `advanceTurn` matches on **`User.skills`** (`visit.service.ts:1861-1896`). Provider eligibility matches on **`Staff.skills`** (`appointment.service.ts:677-689`). `activateStep` role gating checks `User.role`/`User.skills` (`visit-step.service.ts:503-527`).
- User↔Staff is linked at request time by `userId OR email` (`jwt.strategy.ts:121-135`, `backend/src/users/users.service.ts:355-390`).

---

## 2. Cognitive Friction & Conceptual Overlap Audit

### 2.1 Five objects to say "I sell a haircut"
Creating one Service through `ServiceService.create` silently creates **Service + Queue + ServiceFlow** (`service.service.ts:177-212`), and optionally an **SlaPolicy** (:162-175). The same intent through onboarding creates **Service + Queue and no ServiceFlow** (`backend/src/onboarding/onboarding.service.ts:252-276`). It then applies the **entire industry template to every seeded service** (`backend/src/onboarding/onboarding.controller.ts:59-77`), and the frontend defaults `seedFlow: true` for every template service (`frontend/src/pages/onboarding/index.tsx:175-181, 206, 230, 264`). Concretely, a GP's "Vaccination" and "Prescription Refill" each inherit the 8-stage hospital journey, including "Lab & Diagnostics Processing Period" and "Pharmacy & Prescription Collection" (`backend/src/service-flow/industry-templates.ts:76-213`).

A merchant then has to understand:

| Concept | Where merchants meet it | Overlap |
|---|---|---|
| **Service** | Settings › Operations › Services (edited via `ServiceModal`; `frontend/src/components/AdminLayout.tsx:21,1116-1119`, `frontend/src/pages/dashboard/queues/index.tsx:13`) | Owns hours, price, booking rules, form, SLA, comms |
| **Queue** | Queues page (`frontend/src/pages/dashboard/queues/index.tsx`, `[id]/index.tsx`) | Auto-named `"<service>'s queue"` and renamed on Service rename (`service.service.ts:582-589`). Has its own `formConfig`, `maxCapacity`, and its DTO even carries **service** fields `allowAppointments`, `appointmentGranularityMins` (`backend/src/queue/dto/queue.dto.ts:55-65`) |
| **ServiceFlow / Journey** | Journeys (`frontend/src/pages/dashboard/journeys/[id].tsx`, 3,256 lines, plus `FlowBuilder.tsx` 1,094 lines) | Owns **payment timing**, which the Service editor also edits (`service.service.ts:591-611`) |
| **ServiceCatalog** | Catalog tab | Competes with step-level `orderItems` JSON. Runtime falls back from `templateStep.orderItems` to `service.catalog.items` (`visit.service.ts:1049-1056`) |
| **BlueprintFlow** | Template picker | Tenant-visible row type (`tenantId` nullable, `schema.prisma:1178`) that duplicates FlowStepTemplate |
| **Appointment vs Visit vs VisitStep** | Appointments calendar vs Service Desk vs Journey stages | Calendar merges both aggregates heuristically (`appointment.service.ts:474-587`) |

### 2.2 Competing capacity and availability truths
The production slot generator is `ServiceService.getAvailableSlots` (`backend/src/service/service.service.ts:927-1154`). A second implementation, `AppointmentService.getAvailableSlots`, is **a mock** that returns six slots from 09:00 server-local time ("For simplicity, let's generate mock slots", `appointment.service.ts:695-723`). It is still exposed at `GET /appointments/available-slots` (`backend/src/appointment/appointment.controller.ts:26-38`).

| Truth | Stored at | Honoured by slot engine? | Honoured elsewhere |
|---|---|---|---|
| Location.businessHours / exceptionDates | `schema.prisma:523-524` | **Yes** (`service.service.ts:956-1044`) | `isServiceOpen` (web walk-in only) |
| Service.businessHoursOverride / useLocationHours | `:583-585` | **Yes** | same |
| Service.concurrentSlots / bufferDuration | `:572-573` | **Yes** (:940-942, :1139) | `joinMultiple` overlap check (:1714-1748). **Not editable in the Service UI**: `concurrentSlots` appears only in `frontend/src/pages/dashboard/journeys/[id].tsx` (step level) |
| Existing Visits (scheduledTime) and Appointments | | **Yes, both** (:1055-1102), so dual-written WhatsApp bookings double count | |
| **BlockOff** | `:915-932` | **No** | Only `joinQueue` (`visit.service.ts:1268-1276`) and the calendar render (`appointment.service.ts:528-536`) |
| **Staff.weeklySchedule / exceptionDates** | `:633, :636` | **No** | `StaffService.findAvailableForService` filters by **day of week only, not time** (`backend/src/staff/staff.service.ts:327-371`) |
| **Staff existing bookings** | Appointment.staffId | **No** | Only `AppointmentService.create/update` overlap (`appointment.service.ts:41-59, 288-307`) |
| **Staff.capacity** | `:630` | **No** | Never read in scheduling (grep: only CRUD in `staff.service.ts`) |
| **Resource** | `:652-669` | **No** | Never read by any availability or visit code (grep for `resourceId`/`assignedResourceId` outside `resource/` and copilot: only the DTO `backend/src/appointment/dto/create-appointment.dto.ts:49`) |
| **Queue.maxCapacity** | `:192` | **No** | Only `joinQueue`. Persisted via an untyped body spread (`queue.service.ts:104-134`, `queue.controller.ts:70-86`) |
| FlowStepTemplate.concurrentSlots / bufferDuration / expectedDuration | `:1000-1002` | **No** | Only summed once into `Service.expectedDuration`, and that guard never fires because Service defaults to 30 (`backend/src/service-flow/service-flow.service.ts:607-619`, schema :571) |
| Service.maxDaysInAdvance / granularity | `:579, :590` | Yes | |
| Location.timezone | `:522` (default UTC) | Yes | Onboarding never sets it (`onboarding.service.ts:241-247`), so ZA and IN tenants start with UTC slots |

**Diagnosis:** The engine enforces service-level parallelism only. The knobs a merchant can actually see (staff schedules, block-offs, resources, step concurrency, queue capacity) do not constrain bookings. The knob that does constrain bookings (`Service.concurrentSlots`) is not exposed in the service editor. A 3-chair salon with three stylists, one of whom is on leave, will still sell three parallel slots. A 1-chair barber cannot block lunch for online booking with BlockOff.

### 2.3 Simple vs Advanced (OperatingMode)
`OperatingMode {QUEUE_ONLY, APPOINTMENTS, JOURNEY}` (`schema.prisma:1429-1433`) is per-tenant and **cosmetic**:
- Onboarding hard-codes `operatingMode: 'QUEUE_ONLY'` (`frontend/src/pages/onboarding/index.tsx:1225`), while onboarding creates services with `allowAppointments ?? true` (`onboarding.service.ts:258`). Every new tenant therefore starts as "queue only" with every service publicly bookable.
- The only runtime effects are a default Service Desk filter (`frontend/src/pages/dashboard/service-desk.tsx:959-967`), which **hides appointments** for QUEUE_ONLY tenants that are nonetheless taking bookings, and setup-guide checklist filtering (`frontend/src/pages/dashboard/setup-guide.tsx:57-87, 314-418`). No backend code branches on it (grep: only write paths in `tenant.service.ts:387-388`, `onboarding.service.ts:300-312`).
- The comment says "per-location business type (first location defines tenant defaults)" (`onboarding.service.ts:279`), but the mode is tenant-wide. A multi-branch enterprise with a walk-in DMV branch and an appointment-only branch cannot express that.

### 2.4 Industry templates: four taxonomies that don't line up
1. `INDUSTRY_TEMPLATES`: 14 verticals with step lists (`backend/src/service-flow/industry-templates.ts:54-1561`).
2. `BUSINESS_CATALOG`: 14 industries × 27 sub-types with services and staff layouts (`backend/src/service-flow/business-catalog.ts:27-678`). Onboarding writes the **sub-type key** (e.g. `general_practice`) into `Tenant.businessType` (`onboarding.service.ts:308-314`).
3. Frontend `industryConfig`: 8 `BusinessType` ids (`general | hospital | salon | bank | visa | fastfood | logistics | catering`, `frontend/src/lib/industryConfig.ts:12-20`). `getIndustryConfig` falls back to `general` for any unknown id (:573-576). **None of the 27 onboarding sub-type keys match**, so onboarding-chosen industries never drive terminology. Only `ChangeIndustryModal` + `subIndustries.ts` (which maps to the 8 ids, `frontend/src/lib/subIndustries.ts:109-315`) do.
4. `BlueprintFlow` rows seeded from (1), with a different PAYMENT-to-timing heuristic (`backend/src/service-flow/seed-blueprints.ts:39-56`) than `applyIndustryTemplate` (`service-flow.service.ts:546-560`).

In addition, `OnboardingService.getIndustries` presents a template's **flow steps as "services"** (`onboarding.service.ts:36-46`), which conflates a stage with an offering.

Templates also advertise branching ("Diagnostics Required – Route to Lab/X-Ray", `industry-templates.ts:110-115`) but `applyIndustryTemplate` creates **no transitions** (`service-flow.service.ts:577-605`). Outcomes are labels only, and optional steps are still auto-activated in order, because `isOptional` gates only customer self-skip (`visit-step.service.ts:1624`).

### 2.5 Dead or unenforced configuration surface (the abstraction tax)
`FlowStepTemplate` fields stored and copied but never enforced at runtime: `trigger`, `requiresQrScan`, `requiresStaffAction`, `prerequisites`, `isRepeatable`, `allowPartialRedemption`, `preventDoubleRedemption`, `entitlementUnit`, `concurrentSlots`, `bufferDuration`. Grep across `visit-step/`, `visit/` and `service-flow.service.ts` finds them only in `duplicateFlow` (`service-flow.service.ts:253-286`) and `createStep` defaults (:338). In addition:
- `isRepeatable` is contradicted by the circular-flow abort (`visit-step.service.ts:1234-1244`).
- `notificationRules` sends the literal text `"Notification Template: ${rule.templateId}"` to customers (`visit-step.service.ts:574-585, 744-757`).
- `Visit.flowId` / `flowStatus` are **never written anywhere** (grep: no writer in `backend/src`). As a result `visit.flow` is always null, and in `getVisitBill` (`visit.service.ts:2334-2398`) and `completeService` (:2435-2446) the flow-level `paymentTiming`/`allowUnpaidCheckout` gate is dead code.
- `StepType.PAYMENT` exists (`schema.prisma:1352`) but `createStep` forbids it (`service-flow.service.ts:309-313`).
- `revertStep` logs event type `'ACTIVE'` and `revertStepPublic` logs `'REVERTED'` (`visit-step.service.ts:879-886, 1752-1759`). Neither is in `StepEventType` (`schema.prisma:1401-1415`). `logEvent` writes the enum column (:1570-1605), so both endpoints throw **after** the state mutation is committed.
- `duplicateFlow` builds a `stepIdMap` and never copies transitions (`service-flow.service.ts:243-291`), so duplicated branching flows become linear.
- Updating a Service with any `slaMode` other than Disabled **creates a new SlaPolicy every save** (`service.service.ts:513-527`), so orphan policies accumulate.

### 2.6 Over-engineered for the solo operator
- A barber must reason about Location hours, Service hour overrides, Queue status, a ServiceFlow whose only stage is a system "Completed Stage" bookend (`service-flow.service.ts:63-93`), payment configured in two places, and a 5-tab, ~33-field Service editor. Evidence: the state declarations in `frontend/src/components/settings/operations/ServiceInPageEditor.tsx:53-112`. That component is **not mounted anywhere**: `ServicesSettings` pushes `?edit=` URLs (`frontend/src/components/settings/ServicesSettings.tsx:48-52`) that nothing reads. The live editor is `ServiceModal.tsx` (1,340 lines).
- Fifteen `VisitState` values plus thirteen `AppointmentStatus` values plus nine `VisitStepStatus` values make 37 lifecycle states for "came in, got served".
- Every anonymous walk-in creates a `Customer` named "Walk-in" (`visit.service.ts:1336-1344`).

### 2.7 Under-engineered for the 10-branch enterprise
- No membership (1.1). Location scoping is a string array on the user. MANAGER location filters are re-implemented per service (e.g. `service.service.ts:234-251`, `appointment.service.ts:213-230`), and the duplicated `role === 'MANAGER' || role === 'MANAGER'` checks (`service.service.ts:234`, `location.service.ts:57`) show a lost STAFF/other-role branch.
- Three authorisation mechanisms coexist: `permissions/permissions.enum.ts:1-74` (MANAGER cannot create queues or services), `auth/permissions.guard.ts:11-52` (`allowedPages` strings), and `@Roles` decorators (156 usages; 29 `@RequirePermissions`).
- Staff belong to one branch (`schema.prisma:622`). There is no region or branch group, and no per-branch hours template inheritance.
- Analytics take one `locationId` or `'all'` (`backend/src/analytics/analytics.service.ts:15-22, 127, 304`). There is no branch-comparison roll-up.
- `checkInAppointment` resolves the queue without filtering by location (`visit.service.ts:1959-1966`), so it can route a branch-B appointment into a branch-A queue if the service is shared.
- Operational cron duplication creates enterprise-scale noise: SLA monitors run twice every minute (`backend/src/tasks/tasks.service.ts:530-588` with a lock; `backend/src/visit/visit.cron.ts:25-105` without one), both sending escalation WhatsApps. Appointment reminders come from three schedulers (`backend/src/appointment/appointment-reminder.cron.ts:18-101` on Appointments, `visit.cron.ts:387+` on Visit.scheduledTime, `tasks.service.ts:395+` check-in nudges). Expired-step sweeps run twice (`visit.cron.ts:182+`, `tasks.service.ts:482+`).
- `shared/types.ts` is the declared "canonical" contract (`shared/types.ts:1-12`), yet its `Role` omits `STAFF` and lists `MANAGER` twice (:14), and it has no ServiceFlow or VisitStep types. Only 3 frontend files import it.

---

## 3. Complete Feature Inventory & Implementation Audit

Scores are completeness from the code read, not quality polish. "UNVERIFIED" means a module I did not read in depth. That score is an estimate from file size and wiring only.

| Feature | Backend (0–10) | Frontend (0–10) | Business value for target buyer | Classification | Evidence |
|---|---|---|---|---|---|
| Walk-in queue join (kiosk, QR, staff desk) | 7 | 7 | Very high | **Core Wedge** | `visit.service.ts:1242-1414`; `frontend/src/pages/kiosk/[tenantId].tsx:103`; hours not enforced on this path |
| Public online booking page | 5 | 7 | Very high | **Core Wedge** | `[[...slug]].tsx` (2,597 lines) :616-644, :872; writes Visit, not Appointment; provider not slot-aware |
| Slot engine | 4 | n/a | Very high | **Core Wedge (weak)** | `service.service.ts:927-1154`; ignores staff, resources, BlockOff; mock duplicate `appointment.service.ts:649-724` |
| Staff/admin appointments & calendar | 5 | 6 | High | **Core Wedge** | `appointment.service.ts:36-587`; `frontend/src/pages/dashboard/appointments/index.tsx` (738) |
| Provider (staff) selection | 3 | 5 | High (salons) | **Half-Wired** | `staff.service.ts:327-371` (day-only filter); `visit.service.ts:1785` (no conflict check) |
| Manual approval of bookings | 3 | 5 | Medium | **Half-Wired** | `appointment.service.ts:96-104` (only on Appointment path) |
| Service Desk (operator console) | 7 | 7 | Very high | **Core Wedge** | `frontend/src/pages/dashboard/service-desk.tsx` (4,782 lines); `visit.service.ts:1859-2683` |
| Multi-step Journeys (ServiceFlow/VisitStep) | 6 | 7 | High for clinics, DMV, auto | **High-Value Differentiator (over-built)** | `visit-step.service.ts` (1,828); `journeys/[id].tsx` (3,256); `FlowBuilder.tsx`; many dead fields (2.5) |
| Conditional branching (transitions) | 4 | 6 | Medium | **Half-Wired** | `visit-step.service.ts:1181-1199`; templates create none; `toStepId` lacks FK |
| Industry templates / blueprints | 4 | 5 | Medium (onboarding speed) | **Bloated** | 4 taxonomies (2.4); whole template applied per service (`onboarding.controller.ts:59-77`) |
| Collection / entitlement redemption | 6 | 5 | Medium (events, QSR, pharmacy) | **Differentiator** | `visit-step.service.ts:891-987` (atomic decrement is good) |
| ORDER steps / Service catalog (menus) | 5 | 6 | High for QSR | **Differentiator (integrity risk)** | `visit-step.service.ts:1028-1127`: **client-supplied `unitPrice` trusted**, also via public `submitOrderPublic` (:1694-1711); `backend/src/service-catalog/` (565 lines) |
| Online payments (Stripe Connect / Paystack) | 6 (UNVERIFIED depth) | 6 | High | **Core Wedge** | `backend/src/tenant-payments/tenant-payments.service.ts` (2,207, not fully read); `public-visit.controller.ts:456-469` marks payment SUCCEEDED from a client `paymentId` |
| Counter payments / payment gate | 6 | 6 | High (ZA, IN cash) | **Core** | `visit-step.service.ts:369-400, 1769-1827`; `visit.service.ts:2435-2491` |
| Customer invoices (VisitInvoice + tax) | 4 | 5 | Medium | **Half-Wired** | `invoice.service.ts:67-185`: one line item, ignores guests, orders and step prices; default tax `IN 18%` (:110-114) for ZAR tenants |
| Platform `Invoice` | 1 | n/a | None | **Bloated (dead)** | `invoice.service.ts:35-61` (amount 0) |
| Plans, limits, subscriptions | 6 | 6 | Required | **Core (platform)** | `subscription.service.ts:78-260`; three limit sources; `usePlan.ts` uses `maxTokens` vs backend `visits` |
| SLA monitoring & escalation | 5 | 5 | High for enterprise/government | **Differentiator (duplicated)** | duplicate crons (2.7); policy proliferation (`service.service.ts:513-527`) |
| BlockOff / closures | 4 | 5 | High | **Half-Wired** | `backend/src/block-off/block-off.service.ts:86-113`; enforced only on `joinQueue` |
| Staff schedules | 3 | 5 | High | **Half-Wired** | stored (`staff.service.ts:12-50, 219-236`), not used by slots |
| Resources (rooms, chairs, bays) | 2 | 4 | High for auto and clinics | **Half-Wired** | `backend/src/resource/resource.service.ts` (73 lines, CRUD only) |
| WhatsApp notifications (Meta + Evolution) | 7 (UNVERIFIED depth) | 6 | Very high (ZA, IN) | **Core Wedge** | `backend/src/whatsapp/whatsapp.service.ts` (3,330, not fully read) |
| WhatsApp chatbot booking | 5 | 4 | High | **Differentiator (rule bypass)** | `whatsapp.chatbot.ts:1795-1845` dual-writes Visit + Appointment; AI path is UTC-naive (`whatsapp-ai.service.ts:459-475`) |
| Email (SES/SMTP) & Web Push | 6 (UNVERIFIED) | 5 (UNVERIFIED) | Medium | Core channel | schema `:1639-1706`; "Reschedule" CTA links to the tracking URL only (`backend/src/notifications/notification-orchestrator.service.ts:248, 300`) |
| SMS | 0 | 0 | Excluded by product constraint | **Bloated (stub)** | `backend/src/sms/sms.service.ts:1-21` returns success without sending; Tenant SMS columns `schema.prisma:39-40` |
| AI Copilot (tenant) | 6 (UNVERIFIED) | 3 | Low–Medium | **Bloated Gimmick / Half-Wired** | 20+ tools (`backend/src/copilot/copilot.service.ts:104-470`); `GlobalCopilotSidebar` is imported only by the unmounted `ServiceInPageEditor` (as a type); tenant UI calls `/copilot/chat` only from onboarding (`onboarding/index.tsx:938`) |
| Clinical notes / prescriptions | 3 | 4 | High for clinics *if* compliant | **Half-Wired** | `visit.service.ts:3496-3581` overwrites in place; `@Roles(...STAFF)` lets any staff write (`visit.controller.ts:274-316`); medical profile has no writer |
| Google reviews / CSAT | 5 | 4 | Medium | **Differentiator** | `backend/src/communication/visit-notification.service.ts:900-960`; possible overlap with `tasks.service.ts:592+` (UNVERIFIED) |
| Google Calendar sync | 5 (UNVERIFIED) | 4 | Medium | Half-Wired | `appointment.service.ts:151-156`; Appointments only, so public bookings (Visits) never sync |
| Kiosk | 6 | 6 | High | **Core** | `kiosk/[tenantId].tsx` (352) |
| TV / display | 6 | 6 | High | **Core** | three surfaces: `pages/tv/[tenantId].tsx` (1,049), `public/display/[id].tsx` (321), subdomain re-export |
| Scan & verify | 6 | 6 | High (journeys) | **Core** | `scan/index.tsx`; `visit-step.service.ts:349-468` |
| Self-serve check-in (OTP) | 6 | 6 | High | **Core** | `backend/src/public-checkin/public-checkin.service.ts` (394); `_tenant/[subdomain]/checkin/index.tsx` |
| Staff-desk magic link | 5 | 5 | Medium | **Half-Wired** | `staff.service.ts:259-326`; operator FK risk (1.4) |
| Customer CRM / timeline | 4 | 6 | High | **Half-Wired** | `backend/src/customer/customer.service.ts:160-205`: last 10 visits, no appointments or messages, age/gender scraped from visit JSON |
| Analytics | 6 (UNVERIFIED depth) | 6 | High | Core | `analytics.service.ts` (1,183); no branch roll-up |
| Inbox / conversations | 6 (UNVERIFIED) | 6 (UNVERIFIED) | High | Core | schema `:203-238` |
| Onboarding | 5 | 6 | Very high | **Core (mis-seeding)** | 2.1, 2.3 |
| Blogs / marketing subscribers | 4 | 5 | None for tenants (platform marketing) | **Bloated in core DB** | `backend/src/blogs/`, `backend/src/marketing/`; global `Blog` and `MarketingSubscriber` (`schema.prisma:886-913`) |
| Webhooks (tenant) | 5 (UNVERIFIED) | UNVERIFIED | Medium (enterprise) | — | `schema.prisma:258-270` |

---

## 4. Missing Core & Enterprise Features (verified by searching for absence)

Searches ran over `backend/src`, `backend/prisma/schema.prisma` and `frontend/src` (excluding the forbidden folders).

1. **Recurring appointments**: none. `recurr` matches only subscription billing (`backend/src/payments/stripe-subscription.service.ts:81-196`); there is no RRULE or series model.
2. **Waitlist-to-slot backfill**: none. "waitlist" means only the walk-in queue toggle `customerExperience.enableWaitlist` (`onboarding.service.ts:286`). Cancellations don't offer freed slots to anyone; `backfill` has zero hits.
3. **Deposits, cancellation windows, cancellation fees**: none. `cancellationPolicy|cancellationFee|cancelWindow` has zero hits. `PaymentTiming` is all-or-nothing (`schema.prisma:1359-1364`). "Deposit" appears only in copilot prompt text (`backend/src/copilot/tools/onboarding.tools.ts:119`, `operations.tools.ts:35`).
4. **No-show policy**: auto-no-show exists (`visit.cron.ts:634+`, `Service.maxOverdueMinutes` :600) and `markNoShow` exists (`visit.service.ts:2835-2902`). But there are no strike counts, fees or block-after-N rules, and `markNoShow` does not cascade to the linked Appointment (compare `cancelVisit` :2786-2793).
5. **Self-service reschedule**: none. Emails render a "Reschedule" link that resolves to the tracking URL (`notification-orchestrator.service.ts:248, 300`). `public-visit.controller.ts` has cancel and rate endpoints but no reschedule endpoint (:317-400).
6. **Resource-to-staff pairing / multi-resource booking**: none. `Resource` is unused at runtime (2.2), and there is no "requires room X + provider Y" constraint.
7. **Staff time-slot availability**: none (day-of-week filter only).
8. **Unified customer timeline**: none. `CustomerService.findOne` returns 10 visits (`customer.service.ts:160-205`) and omits appointments, messages, payments outside visits, and clinical notes.
9. **Multi-branch RBAC and reporting roll-ups**: none (membership, region, branch-manager scoping and per-branch comparisons are all absent; see 2.7).
10. **Customizable booking widget / embed**: only an `<iframe>` snippet of the public page (`frontend/src/components/queue/SharePanel.tsx:25-106`). There is no JS embed, per-service deep-link theming API or SDK.
11. **Group bookings / classes**: none. `maxAttendees|classSession|groupBooking` has zero hits. `accompanyingGuests` (`schema.prisma:688, 742`) multiplies price, but slot capacity treats a party of 6 as one booking (`service.service.ts:1131-1139`).
12. **Packages, memberships, prepaid bundles, gift cards**: none in the schema (the entitlement step is per-visit only).
13. **Customer dedupe and identity**: none (no unique phone or email per tenant).
14. **Calendar/booking audit trail on Appointment**: none (Visit has `VisitStepEvent`; Appointment has no history).
15. **Intake and consent forms with versioning**: forms are JSON `formConfig` on both Service and Queue with no versioning (**UNVERIFIED** beyond the schema).

---

## 5. PROPOSED TARGET BUSINESS ABSTRACTION v2 (Pre-UI Blueprint)

### 5.1 Canonical mental model: seven nouns, progressive disclosure

```
Organization ─┬─ Branch ─┬─ Offering ──(optional)── Journey (Stages)
              │          ├─ Provider (person)   ┐
              │          ├─ Space (room/chair)  ├─ "Bookables" with one Availability calendar
              │          └─ Counter (desk/line) ┘
              ├─ Member (user × org × role × branch scope)
              └─ Customer ── Booking (one aggregate: scheduled OR walk-in) ── Steps ── Charges/Payments ── Invoice
```

**Disclosure ladder (what the merchant sees):**
- **Level 0, Solo (barber):** One Branch, auto-created. An Offering = name + duration + price + "bookable online / walk-ins welcome". A Counter is auto-provisioned and invisible. No Journey, no Queue screen, no SLA. Availability = branch hours + closures. **One object to configure: Offering.**
- **Level 1, Team (salon, clinic):** Providers with working hours and leave. The Offering says "needs: any Provider with skill X [+ a Space of type Y]". The slot engine intersects all of these.
- **Level 2, Journeys (multi-stage clinic, auto service, DMV):** The Offering gets a "Stages" tab. Stages are typed (Service, Checkpoint, Wait, Collect, Order, Form) with type-specific config only. Counters become visible because stages route to them.
- **Level 3, Enterprise (10+ branches):** Regions and branch groups, Members scoped per branch with role templates, SLA policies, roll-up reporting, Industry Packs applied per branch, API and webhooks.

### 5.2 Core invariants v2 must enforce
1. **One booking aggregate.** Every customer engagement is a `Booking` (today's `Visit`) with `mode: SCHEDULED | WALK_IN`. A reservation is a Booking in state `RESERVED` with `slotStart/slotEnd`. Arrival transitions it; it does not create a second row.
2. **One admission policy.** A single `AdmissionService.evaluate(branch, offering, at, party, providerPref)` runs for every door (kiosk, web, WhatsApp, reception, API). It checks hours, closures, capacity, plan limits, approval mode and payment rules.
3. **One availability calculus.** Free = branch hours ∩ offering hours ∩ (∃ provider free ∧ ∃ space free if required) − closures(branch|provider|space|offering) − bookings × party size.
4. **One price ledger per Booking.** `BookingCharge` rows (offering base, add-ons/catalog items, stage prices, guests) are server-priced from catalog ids. Payments and invoices derive from the ledger.
5. **Immutable booking intent.** `Booking.offeringId` never mutates. The current stage and counter live on `BookingStep`/`Booking.currentCounterId`.
6. **One identity.** `Member` (user × org) and an optional `ProviderProfile` (1:1 to a Member). Actor ids in events are always Member ids.

### 5.3 Mapping table: Current → v2

| Current entity / field | v2 user-facing concept | Change type |
|---|---|---|
| `Tenant` | **Organization** (settings split into `OrgSettings`, `MessagingChannel`, `TaxProfile`) | **Schema/API refactor** (extract JSON blobs and credentials) |
| *(none)* + `User.tenantId/role/allowed*` + `Invitation.allowed*` | **Member** (`Membership{userId, orgId, roleTemplateId, branchScope[]}`) | **Schema/API refactor** (new table; drop global email→tenant coupling; collapse 3 permission systems into role templates) |
| `Staff` (+ soft `userId`) | **Provider** (profile on a Member; M:N Branch) | **Schema refactor** (real FK; `StaffBranch` join; drop duplicated `skills`) |
| `Location` | **Branch** (+ optional `Region`) | UX layer + small schema (typed hours table, required timezone at creation) |
| `Location.businessHours`, `Service.businessHoursOverride`, `Staff.weeklySchedule`, `*.exceptionDates`, `BlockOff` | **Availability** (`AvailabilityRule{ownerType: BRANCH/OFFERING/PROVIDER/SPACE, weekday, start, end}` + `Closure{ownerType, ownerId, start, end, reason}`) | **Schema/API refactor** (one table replaces 3 JSON formats + BlockOff) |
| `Service` | **Offering** (basics, booking rules, pricing; advanced tabs revealed by level) | UX layer first; later **schema** (move payment and comms to child tables) |
| `Service.concurrentSlots`, `Queue.maxCapacity`, `Staff.capacity`, step `concurrentSlots` | **Capacity**: derived from Providers/Spaces; `Offering.maxParallel` only as an override | **Schema/API refactor** (slot engine rewrite; drop 3 fields) |
| `Resource` | **Space / Equipment** (bookable, with `Offering.requiresSpaceType`) | **Schema/API refactor** (wire into the engine) |
| `Queue` | **Counter** (operational routing point; auto 1 per Branch; hidden at Level 0–1) | UX layer (hide) + **schema** (drop `formConfig`, `nextQueueId`; stop auto-creating one per service) |
| `Appointment` + `Visit` | **Booking** (single aggregate; `mode`, `slotStart/End`, `providerId`, `spaceId`, `partySize`) | **Schema/API refactor** (migrate Appointment rows into Visit/Booking; unify state machine to ~8 states) |
| `VisitState` (15) + `AppointmentStatus` (13) | **Booking status**: `REQUESTED, RESERVED, ARRIVED, WAITING, IN_SERVICE, AWAITING_PAYMENT, DONE, CANCELLED/NO_SHOW` | **Schema refactor** |
| `ServiceFlow` | **Journey** (the "Stages" tab of an Offering) | UX layer (keep table; move payment policy out) |
| `FlowStepTemplate` (≈50 cols) + `BlueprintStep` | **Stage** (`type` + typed `config` JSON validated per type) | **Schema refactor** (drop unused columns; discriminated config) |
| `FlowStepTransition` | **Route** (FK `toStageId`, `flowId`) | **Schema** (add FKs) |
| `BlueprintFlow/Step`, `INDUSTRY_TEMPLATES`, `BUSINESS_CATALOG`, `industryConfig`, `subIndustries` | **Industry Pack** (one versioned seed artifact: offerings + journeys + terminology) | **Code/data refactor**; `Blueprint*` tables become read-only seed or are deleted |
| `ServiceCatalog/Item` + `orderItems` JSON + `orderCatalogId` | **Catalog** (org-level, many-to-many with Offerings/Stages) | **Schema refactor** (drop the 1:1 `serviceId @unique`; drop inline JSON) |
| `Visit.lineItems`, `metadata.menuTotal`, `VisitStep.amountCharged`, `stepPrice`, `basePrice` | **Charges** (`BookingCharge` ledger) | **Schema/API refactor** |
| `Service.paymentMode/requiresPayment/allowOfflinePayment` + `ServiceFlow.paymentTiming/checkinPayMode/allowUnpaidCheckout/autoSendInvoice` | **Payment Policy** (one record per Offering: timing, deposit %, cancellation window and fee, offline allowed) | **Schema refactor** |
| `VisitInvoice` | **Invoice** (customer-facing, generated from Charges) | Rename + logic fix |
| `Invoice` (platform) | Delete, or **PlatformInvoice** under billing | **Schema** |
| `SlaPolicy` | **Service Level** (org library; assigned per Offering/Branch) | UX (stop auto-create per save) |
| `ClinicalNote/Prescription/PatientMedicalProfile` | **Clinical Record** module (versioned, signed, clinician role) gated by an Industry Pack | **Schema/API refactor** |
| `Customer` | **Customer** (+ `(orgId, phoneE164)` unique, merge tool) + **Timeline** view (union of Bookings, Messages, Payments, Notes) | Schema (constraint) + UX |
| `OperatingMode` | Removed; replaced by **Level** (feature disclosure) + per-Offering "online / walk-in" toggles | UX layer + drop enum |
| `Visit.itinerary`, `Queue.nextQueueId` | Removed | **Schema** |

### 5.4 Migration sequencing (low risk to high leverage)

**Phase 0: correctness, no model change (1–2 sprints).**
- Write `Visit.flowId` at instantiation, or delete it and read `service.serviceFlow`.
- Make `instantiateStepsForVisit` idempotent.
- Add `ACTIVE`/`REVERTED` handling to `StepEventType`, or map them to existing values.
- Server-price ORDER items from catalog ids.
- Stop trusting the client `paymentId` → SUCCEEDED.
- Remove the WhatsApp dual write (or exclude Appointment-linked Visits from slot counting).
- Delete `AppointmentService.getAvailableSlots`.
- Dedupe the SLA, reminder and expiry crons.
- Stop SlaPolicy proliferation.
- Set Location timezone at onboarding.
- Stop applying a whole industry template to every seeded service.

**Phase 1: AdmissionService + Availability v1 (UX unchanged).**
- Extract one admission policy used by `joinQueue`, `joinMultiple`, `AppointmentService.create` and the chatbot.
- Make the slot engine honour BlockOff, Staff schedules (time windows) and staff overlap.
- Expose `concurrentSlots`/`bufferDuration` in the Offering editor.

**Phase 2: Booking unification (schema).**
- Add `slotEnd`, `providerId`, `spaceId`, `partySize`, `mode` to Visit.
- Backfill Appointments into Visits (link via `appointmentId`), switch writers, keep `Appointment` as a read-through view for one release, then drop it.
- Collapse the state enums.
- Freeze `Visit.serviceId` and add `currentCounterId`.

**Phase 3: Identity.** Introduce `Membership` and `Provider`↔Member FK. Migrate `allowed*` arrays into membership scopes, retire two of the three permission systems, and make all actor ids Member ids.

**Phase 4: Availability v2 and Money.**
- Replace the JSON hour formats and BlockOff with `AvailabilityRule` and `Closure`. Wire Spaces.
- Introduce the `BookingCharge` ledger, `PaymentPolicy` (deposits, cancellation fees) and invoices from the ledger.

**Phase 5: Stage typing and Industry Packs.**
- Migrate FlowStepTemplate into a typed config. Drop dead columns and the Blueprint tables.
- Ship a single Industry Pack registry consumed by onboarding, terminology and template apply.

**Phase 6: Enterprise.** Regions, branch roll-up analytics, waitlist backfill, recurring series, group capacity, packages and memberships.

UX-only wins available before Phase 2: hide Queue and Journey for Level 0; a single "Offering" editor with payment policy in one place; fix onboarding mode/allowAppointments contradictions; route terminology off a single pack id.

---

## 6. Calibrated Business Abstraction Score: **3.5 / 10**

**Why not lower (0–2 = broken):** The walk-in loop works end to end with real operational depth: Redis tokens, outbox events, skill-aware call-next, payment gating at counter, an entitlement redemption with an atomic guard (`visit-step.service.ts:921-940`), and a pessimistic slot lock on the web path (`visit.service.ts:1711`). The journey engine is ambitious and mostly coherent for linear flows. Slot generation is timezone-aware and handles breaks.

**Why not 5–6:** These are structural flaws, not polish debt, and each causes churn:
- **Two booking aggregates** with different validation, approval, reminder and calendar-sync behaviour (1.3B). Public bookings are invisible to Google Calendar sync and approvals, and WhatsApp bookings double-consume capacity.
- **Six capacity truths, two honoured** (2.2). The capacity knob that actually works is not in the service UI.
- **Divergent walk-in admission rules by entry door** (1.3A).
- **Schema promises the runtime doesn't keep**: dead `flowId`, about ten unenforced stage fields, placeholder notifications, enum-violating event writes (2.5).
- **No membership model** and a Staff/User split that leaks into FKs (1.4, 2.7). That is disqualifying for the stated 10-branch enterprise target.
- **Onboarding mis-seeds the domain**: whole hospital journeys on every service, UTC timezone, a QUEUE_ONLY mode contradicting bookable services, and an industry key that matches no terminology config (2.1, 2.3, 2.4).

By comparison, Square Appointments, Fresha or Qless-class products present one booking object, one availability calendar and one price ledger. Qmova currently asks merchants to reconcile five configuration objects and pays for it in support tickets and silent double-bookings.

---

## Audit Coverage (files opened and read)

**Schema (full):** `backend/prisma/schema.prisma:1-1706`.

**Backend, read substantially:**
- `backend/src/visit/visit.service.ts`: 1-185, 1242-2917, 3496-3581, plus a method index
- `backend/src/visit-step/visit-step.service.ts`: 1-1129, 1129-1610, 1690-1828
- `backend/src/service/service.service.ts`: 1-1238 (full)
- `backend/src/appointment/appointment.service.ts`: 1-725 (full)
- `backend/src/service-flow/service-flow.service.ts`: 1-654 (full)
- `backend/src/service-flow/industry-templates.ts`: 1-220 plus key/structure index
- `backend/src/service-flow/business-catalog.ts`: 1-60 plus key index
- `backend/src/service-flow/seed-blueprints.ts`: 1-130
- `backend/src/queue/queue.service.ts`: 1-135, 500-606
- `backend/src/block-off/block-off.service.ts`: full
- `backend/src/staff/staff.service.ts`: 1-60, 286-372
- `backend/src/onboarding/onboarding.service.ts`: 1-60, 150-378
- `backend/src/onboarding/onboarding.controller.ts`: 40-127
- `backend/src/visit/public-visit.controller.ts`: 394-560
- `backend/src/invoice/invoice.service.ts`: 14-193
- `backend/src/customer/customer.service.ts`: 160-218
- `backend/src/location/location.service.ts`: 1-75
- `backend/src/permissions/*` (full)
- `backend/src/auth/permissions.guard.ts`, `permissions.decorator.ts`, `jwt.strategy.ts:1-140`
- `backend/src/subscription/subscription.service.ts`: 78-260
- `backend/src/tasks/tasks.service.ts`: 520-600 plus cron index
- `backend/src/visit/visit.cron.ts`: 1-80 plus cron index, 387-410
- `backend/src/whatsapp/whatsapp.chatbot.ts`: 1795-1845
- `backend/src/whatsapp/whatsapp-ai.service.ts`: 455-480
- `backend/src/communication/visit-notification.service.ts`: 900-960
- `backend/src/sms/sms.service.ts` (full)
- `backend/src/visit/visit.controller.ts`: 95-140
- `backend/src/visit-step/visit-step.controller.ts`: 18-35
- `backend/src/queue/queue.controller.ts`: 70-100
- `backend/src/queue/dto/queue.dto.ts`: 40-82
- `backend/src/users/users.service.ts`: 345-390
- `backend/src/prisma/prisma.service.ts`: 16-83
- `backend/src/analytics/analytics.service.ts`: 15-60
- `backend/src/appointment/appointment-reminder.cron.ts` (grep extract)

**Frontend:**
- `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx` (API-call extract)
- `frontend/src/pages/onboarding/index.tsx`: 1190-1290 plus seedFlow grep
- `frontend/src/pages/dashboard/settings/operations.tsx` (full)
- `frontend/src/components/settings/ServicesSettings.tsx` (imports, nav)
- `frontend/src/components/settings/operations/ServiceInPageEditor.tsx`: 1-140 plus tab index
- `frontend/src/lib/industryConfig.ts`: 1-80, 565-578
- `frontend/src/lib/subIndustries.ts`: 1-40 plus businessType index
- `frontend/src/hooks/useIndustry.ts` (full)
- `frontend/src/hooks/usePlan.ts` (limits extract)
- `frontend/src/pages/dashboard/service-desk.tsx`: 950-970
- `frontend/src/pages/dashboard/scan/index.tsx` (full)
- `frontend/src/pages/_tenant/[subdomain]/tv/[tenantId].tsx` (full)
- `frontend/src/pages/dashboard/journeys/[id].tsx` (API and capacity grep)
- `frontend/src/pages/dashboard/queues/[id]/index.tsx` (API grep)
- kiosk / tv / display / checkin pages (API grep)
- `shared/types.ts`: 1-20 plus export index

## UNVERIFIED

- Runtime FK behaviour when desk-token Staff ids are written to `Visit.operatorId` (inferred from the Prisma relation, not executed).
- Depth and correctness of `backend/src/tenant-payments/tenant-payments.service.ts` (2,207 lines), `paystack.service.ts`, `payments/`, `billing/`.
- `backend/src/whatsapp/whatsapp.service.ts` (3,330) and most of `whatsapp.chatbot.ts` (2,152) beyond the cited ranges.
- `backend/src/communication/*`, `notifications/*` (email, push, orchestrator) beyond the cited lines; whether CSAT is sent twice (`tasks.service.ts:592+` vs `visit-notification.service.ts:900+`).
- `backend/src/copilot/*` tool execution, `ai-setup/`, `CopilotAnomaly` producers.
- `backend/src/integrations/google/google.service.ts` (calendar and business-profile sync).
- `backend/src/analytics/analytics.service.ts` beyond lines 15-60 and the location grep.
- `backend/src/visit/visit.service.ts` `findAll`/`autoSweepStaleVisits`/`findOnePublic`/`validateToken`/`transferVisit` (lines 182-1240, 2904-3452) beyond the method index.
- `backend/src/public-checkin/public-checkin.service.ts` internals.
- Frontend component internals: `ServiceModal.tsx`, `FlowBuilder.tsx`, `service-desk.tsx` (except 950-970), `people/index.tsx`, `appointments/index.tsx`, `setup-guide.tsx`, and form/consent handling.
- Whether any Next.js middleware or layout consumes the `?edit=` query (grep found no consumer; runtime not executed).
- Webhook endpoints and super-admin template/blueprint editing (`super-admin.service.ts:1188-1264`).
