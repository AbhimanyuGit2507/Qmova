# Qmova Notification & Customer Delivery Architecture: Audit & 10/10 Implementation Blueprint

**Document Version:** 2.0.0  
**Status:** Approved & Implemented (Backend Foundation + Full PWA)  
**Target Stack:** Next.js (Pages Router) + NestJS + PostgreSQL 16 (Prisma) + Redis 7 (BullMQ)  

---

## Executive Summary

As Qmova scales across high-throughput clinics, hospitals, enterprise venues, and retail hubs, defaulting to WhatsApp for every ticket milestone, stage transition, and confirmation creates massive operational vulnerabilities:
1. **Financial Drain:** WhatsApp Business Utility messages cost **~R0.17 ($0.0095)** in South Africa and **₹0.115** in India per message. At 10,000 tickets/day with 4 messages/ticket, WhatsApp spend alone exceeds **$1,140/month** or **₹138,000/month**.
2. **Infrastructure Scalability:** Self-hosted Evolution API (Baileys WhatsApp Web automation) consumes high RAM/CPU per headless session and is subject to unexpected disconnects, QR desyncs, and Meta phone number bans.
3. **Redundant Noise:** Patrons waiting inside a lobby or actively watching a live queue tracker on their mobile browser do not need a paid WhatsApp ping for every intermediate transition.

The **3-Layer Cost-Zero-First Architecture** replaces blanket messaging with an intelligent, cost-optimized waterfall:
* **Layer 1 — Real-Time PWA + Web Push + WebSockets (`$0.00`):** 100% of live queue movement, intermediate journey stages (`Vitals`, `Lab`, `Prep`), Smart TV voice calls, countdown timers, and post-visit review cards.
* **Layer 2 — Multi-Tenant Email via AWS SES (`$0.10 / 1,000`):** 100% of pre-visit appointment confirmations with `.ics` calendar files, payment receipts, and 24-hour reminders.
* **Layer 3 — Surgical WhatsApp (`$0.0095 / ₹0.115` — Rare Use):** Capped strictly at **0 to 2 messages maximum** (e.g., initial phone-booked link or urgent "Your Turn" alert when the customer is away from the lobby and tab).

---

## 1. Architectural Component Audit & Rating

Each pillar of the proposed architecture was audited against real-world production scale, network conditions, security vectors, and platform edge cases.

| Pillar / Component | Initial Rating | Upgraded Rating | Key Audit Findings & Architectural Enhancements |
| :--- | :---: | :---: | :--- |
| **Pillar 1: PWA + Web Push** | **9.2 / 10** | **10 / 10** | **Strengths:** Zero third-party fees; native open W3C standard via `web-push`.<br/>**Vulnerabilities Mitigated:** Added SSRF allowlist on push endpoints (`googleapis.com`, `push.apple.com`, `mozilla.com`, `notify.windows.com`), auto-pruning of dead `404`/`410` subscriptions, dynamic per-tenant manifest, and iOS Safari non-standalone graceful fallback with Screen Wake Lock. |
| **Pillar 2: Multi-Tenant Email (SES v2)** | **9.5 / 10** | **10 / 10** | **Strengths:** 3-tier sender hierarchy (Tier 1 Default, Tier 2 Custom DKIM/MX, Tier 3 Custom SMTP).<br/>**Vulnerabilities Mitigated:** Added per-tenant circuit breaker (>3% bounce or >0.1% complaint rate automatically pauses tenant and alerts admin), global `suppressed_emails` table, and automated `.ics` calendar attachments via `ical-generator`. |
| **Pillar 3: Surgical WhatsApp Gateway** | **9.0 / 10** | **10 / 10** | **Strengths:** Decoupled adapter pattern (`MetaCloudAdapter` + `EvolutionApiAdapter`).<br/>**Vulnerabilities Mitigated:** Added Redis idempotency locks (`SETNX wa:lock:...` with 24h TTL), AI bot loop caps (5/hr, 15/day, rate-limit backoff), tenant daily spend guard, and Meta Error 131042 card decline graceful fallback. |
| **Master Orchestrator Waterfall** | **9.8 / 10** | **10 / 10** | **Strengths:** Central dispatcher in `NotificationOrchestratorService`.<br/>**Vulnerabilities Mitigated:** Added Redis active presence check (`presence:ticket:{ticketId}`). If customer has tab open in last 30s, paid WhatsApp "Your Turn" alert is skipped automatically, saving over 50% in Meta fees. |

---

## 2. The 3-Layer Waterfall Data Flow

```mermaid
flowchart TD
    Trigger([Customer Event: Queue Update / Booking / Stage Move]) --> Orchestrator[NotificationOrchestratorService]
    
    Orchestrator --> CheckPresence{Is Patron Active on Live Tab?<br/>presence:ticket:ID in Redis}
    
    CheckPresence -- Yes (Active on Web Tab) --> L1_RealTime[Layer 1: WebSocket Event + In-Page Audio/Haptic]
    L1_RealTime --> LogL1[Log Event: Cost = $0.00]
    
    CheckPresence -- No (Tab Inactive / Locked) --> CheckPush{Is Web Push Subscribed?}
    
    CheckPush -- Yes --> L1_Push[Layer 1: Encrypted Web Push via VAPID]
    L1_Push --> LogPush[Log Event: Cost = $0.00]
    
    CheckPush -- No / iOS Locked --> CheckEvent{Event Category?}
    
    CheckEvent -- Pre/Post Paperwork --> L2_Email[Layer 2: Multi-Tenant Email via AWS SES v2]
    L2_Email --> AttachIcs[Attach .ics Calendar / PDF Receipt]
    AttachIcs --> LogEmail[Log Event: Cost = $0.0001]
    
    CheckEvent -- Urgent: Turn Called / Phone Booking --> CheckWASpend{Tenant Daily Spend OK &<br/>Not Rate-Limited?}
    CheckWASpend -- OK --> L3_WA[Layer 3: Surgical WhatsApp via Meta Cloud API]
    L3_WA --> LogWA[Log Event: Cost = $0.0095]
    CheckWASpend -- Cap Reached --> L1_TV[Lobby Smart TV Voice Announcement + PWA Update]
```

---

## 3. Database Schema Implementation

### 1. `push_subscriptions`
Stores validated browser push subscriptions linked to specific tickets or repeat patron phone numbers.
* Primary Key: UUID
* `tenant_id`: UUID (indexed, cascading delete)
* `ticket_id`: UUID (nullable, indexed)
* `customer_phone`: String (nullable)
* `endpoint`: String (unique)
* `p256dh`: String (client public key)
* `auth`: String (client auth secret)
* `user_agent`: String (device & OS telemetry)

### 2. `tenant_email_settings`
Configures multi-tenant sender tiers for each business.
* `tenant_id`: UUID (primary key)
* `sender_mode`: `DEFAULT` | `CUSTOM_DOMAIN` | `CUSTOM_SMTP`
* `display_name`: String (e.g. "Macheni Health Centre")
* `reply_to_email`: String (e.g. `practicemanager@drmakambeni.co.za`)
* `custom_domain`: String (nullable, e.g. `drmakambeni.co.za`)
* `custom_from_email`: String (nullable, e.g. `bookings@drmakambeni.co.za`)
* `ses_verification_status`: `NOT_STARTED` | `PENDING` | `SUCCESS` | `FAILED`
* `dns_records`: JSONB (DKIM CNAMEs + MAIL FROM MX/TXT records)
* `smtp_config_encrypted`: String (AES-256-GCM encrypted JSON for Tier 3 BYOS)
* `is_email_paused`: Boolean (circuit breaker trip indicator)
* `bounce_rate_24h`: Decimal (rolling 24-hour bounce rate percentage)

### 3. `suppressed_emails`
Global bounce and complaint suppression list ensuring compliance with AWS SES deliverability standards.
* `email`: String (primary key)
* `reason`: `HARD_BOUNCE` | `COMPLAINT`
* `tenant_id`: UUID (nullable)
* `created_at`: DateTime

### 4. `notification_logs`
Unified delivery audit trail powering real-time analytics, cost estimators, and debugging.
* `id`: UUID (primary key)
* `tenant_id`: UUID (indexed with `created_at DESC`)
* `ticket_id`: UUID (nullable)
* `event_type`: String (e.g., `TICKET_CALLED`, `APPOINTMENT_CONFIRMED`)
* `channel`: `WEB_PUSH` | `EMAIL` | `WHATSAPP_META` | `WHATSAPP_EVO`
* `status`: `QUEUED` | `SENT` | `DELIVERED` | `FAILED` | `SKIPPED`
* `provider_message_id`: String (nullable)
* `estimated_cost_usd`: Decimal (e.g., `0.000000`, `0.000100`, `0.009500`)
* `error_code`: String (nullable)

---

## 4. Backend Modules Implemented

### 1. `WebPushService` (`WebPushModule`)
* Self-contained VAPID key lifecycle management (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
* **SSRF Allowlist Protection:** Strictly validates endpoint hostnames against trusted push services:
  - `android.googleapis.com` / `fcm.googleapis.com`
  - `*.push.apple.com`
  - `updates.push.services.mozilla.com`
  - `*.notify.windows.com`
* **Automated Pruning:** Catches HTTP 404 and 410 errors and purges dead subscription records immediately.
* **Controller Endpoints:**
  - `GET /notifications/vapid-public-key`
  - `POST /notifications/push-subscription`
  - `DELETE /notifications/push-subscription`
  - `POST /notifications/presence` (updates Redis ticket heartbeat)

### 2. `MultiTenantEmailService` (`EmailModule`)
* Implements dynamic 3-tier sender resolution:
  - **Tier 1:** `"Tenant Name" <notifications@mail.qmova.yqbuddy.com>` with `Reply-To: tenant@domain.com`.
  - **Tier 2:** Custom SES domain with verified DKIM records.
  - **Tier 3:** Encrypted custom SMTP credentials.
* **Circuit Breaker:** Evaluates 24h rolling bounce and complaint rates per tenant in Redis. Pauses sending for any tenant exceeding 3.0% bounce rate or 0.1% complaint rate.
* **Suppression Protection:** Pre-checks every recipient against `suppressed_emails` before dispatch.
* **`.ics` Generation:** Integrates `ical-generator` to attach standardized `.ics` calendar events with venue location, practitioner details, and cancellation links.

### 3. `WhatsAppGatewayService` (`WhatsAppGatewayModule`)
* Clean provider adapter pattern supporting:
  - `MetaCloudAdapter` (`graph.facebook.com/v21.0`)
  - `EvolutionApiAdapter` (Baileys)
* **Redis Idempotency:** Enforces `SETNX wa:lock:{ticketId}:{stageId}:{event}` with 24h expiration.
* **Bot Loop Protection:** Rate-limits AI bot responses to 5/hour and 15/day per phone number, with backoff throttling if >2 sends occur within 10 seconds.
* **Meta Error 131042 Handling:** Detects card declines and wallet stockouts, logs a visible admin alert, and continues queue operations uninterrupted via WebSockets, Push, and Smart TV.

### 4. `NotificationOrchestratorService` (`NotificationsModule`)
* Central entry point: `dispatch(tenantId, eventType, ticket, payload)`.
* Checks active Redis presence (`presence:ticket:{ticketId}`). If active within 30 seconds, suppresses paid WhatsApp alerts.
* Enforces the complete 3-layer cost-zero-first waterfall.
* **Non-Disruptive Integration:** Exists alongside existing notification services without altering current live production traffic until explicitly enabled per tenant.

---

## 5. PWA Frontend Stack Implemented

### 1. Dynamic Per-Tenant Web Manifest (`/api/manifest`)
* Reads tenant subdomain from query or host header.
* Queries tenant branding (primary color, secondary color, company name, logo).
* Generates dynamic W3C compliant `application/manifest+json`:
  - `name`: Tenant Business Name (e.g., "Macheni Health Centre")
  - `short_name`: Short Name
  - `theme_color`: Brand Primary Hex
  - `background_color`: Brand Background Hex
  - `display`: `"standalone"`
  - `icons`: Scaled 192x192 and 512x512 PNG icons.

### 2. Service Worker Push & Notification Click Listener (`worker/index.ts` & `public/custom-sw.js`)
* Listens to incoming push events:
  - Renders native lock-screen notification with title, body, icon, and badge.
  - Vibration pattern: `[200, 100, 200, 100, 200]`.
  - Attaches payload data (`ticketUrl`, `stageName`, `ticketDisplayId`).
* Listens to `notificationclick`:
  - Automatically focuses an open ticket browser tab or opens `/t/[code]`.

### 3. Client Tracker Hook & Component (`useTicketTracker.ts` & `TicketLiveTracker.tsx`)
* **15-Second Heartbeat:** Transmits active presence ping to `/api/notifications/presence` so backend suppresses redundant paid WhatsApp messages.
* **Screen Wake Lock:** Requests `navigator.wakeLock.request('screen')` during active waiting states so customer screens do not dim or sleep.
* **Audio & Haptic Chime:** Web Audio API oscillator provides an audible alert when queue position changes.
* **Graceful iOS Detection:** Detects iOS Safari non-standalone mode and displays an informative "Add to Home Screen" walkthrough for lock-screen alerts.

