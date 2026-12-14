# Customer-Side UI Audit & Upgrade Plan (`CUSTOMER_UI_AUDIT_AND_UPGRADE_PLAN.md`)

**Audit Date:** 2026-12-14  
**Scope:** Complete Customer-Side Frontend (`frontend/src/pages/_tenant/**`, `customer/**`, `public/**`, `book/**`, `form/**`, `kiosk/**`, `tv/**`, `api/manifest.ts`, `components/customer/**`, `components/booking/**`, `components/ticket/**`, `hooks/useTicketTracker.ts`, shared libs/styles) cross-referenced against the upgraded Tenant Admin UI (`30a88bb7`, `b7cb820e`, `445dfa84`) and supporting backend endpoints.  
**Phase 1 Constraint:** Read-only discovery & planning complete. Zero application source files modified.

---

## 1. Executive Summary & Overall Scorecard

### Overall Rating: **`4.8 / 10`** (Target: **`9.5+ / 10`**)

The Qmova backend already supports unusually rich consumer capabilities—multi-service mixed walk-in + appointment carts, multi-stage conditional `ServiceFlow` journeys, neural/bilingual TTS, custom-domain Caddy TLS isolation, dynamic Web App Manifests, Web Push + Wake Lock, geofenced self-serve check-in, Stripe Connect & Paystack subaccount splits, and smart review routing. However, **only ~25% of customer screens have been partially migrated to the upgraded `@/components/ui` system**, while the highest-traffic booking, live-tracking, and pass pages remain split across three incompatible visual eras (`#4f46e5` legacy indigo, partial semantic tokens, and unstyled Tailwind utilities) and suffer from broken state handoffs.

### Scorecard by Core Flow & Dimension

| Flow / Dimension | Score | Visual Craft | Thumb-Zone (`375px`) | Cognitive Load | Perceived Speed | Waiting / Trust Psych | Error Recovery | A11y & Brand Safety |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **1. Portal Entry & Shell** | **5.5 / 10** | 6.0 | 5.0 | 6.5 | 5.5 | 6.0 | 5.0 | 4.5 |
| **2. Online Appointment Booking** | **4.6 / 10** | 4.5 | 4.0 | 4.0 | 5.0 | 5.0 | 4.0 | 4.5 |
| **3. Instant Walk-In & Kiosk Check-In** | **4.7 / 10** | 5.0 | 5.5 | 5.5 | 5.0 | 4.5 | 3.5 | 4.0 |
| **4. Post-Booking Pass & Follow-Up** | **4.5 / 10** | 5.0 | 5.0 | 5.0 | 5.0 | 4.0 | 3.5 | 4.0 |
| **5. Per-Stage Live Monitoring & Sync** | **4.4 / 10** | 4.5 | 4.5 | 4.5 | 4.0 | 5.5 | 3.5 | 4.0 |
| **6. Phone Lookup & Recovery** | **5.4 / 10** | 6.5 | 5.5 | 6.5 | 6.0 | 5.5 | 4.0 | 5.0 |
| **7. White-Label Dynamic Theming** | **4.2 / 10** | 5.0 | — | — | — | 4.5 | — | 3.0 |
| **8. AI Customer Care Surface** | **N/A (0 / 10)** | — | — | — | — | — | — | — |
| **Overall Weighted Customer UI** | **4.8 / 10** | **5.2** | **4.9** | **5.3** | **5.1** | **5.0** | **3.9** | **4.1** |

### Top 5 P0 Conversion, Trust & Security Killers Observed in Code

1. **Broken Live-Tracker Check-In & Root-Domain Navigation Dead Ends:** Clicking `"I'm Here · Check In"` on `customer/status/[id].tsx:193-208` sends GPS coordinates to `POST /public-visit/:accessToken/confirm`, which ignores the request body, skips geofence checks, and never transitions `currentState` to `CHECKED_IN` (`backend/src/visit/visit-public.service.ts:629-667`). Meanwhile, `checkin/index.tsx:34,311,350,574` and `booking/status.tsx:395,937` hardcode `/booking` and `/booking/status`, breaking `/t/[subdomain]` paths (`middleware.ts:291-293`), and WhatsApp/Email `/pay/:id` links point to root `appBase` where no `/pay/[paymentId]` route exists.
2. **Broken White-Label Contrast & Tenant Drift:** Ten+ customer files still hardcode legacy `#4f46e5` / `indigo-*` and `text-white` over `primaryColor`, ignoring `getContrastForeground()` (`CustomerPortalShell.tsx` is used on only 3 of 12 customer pages). Light brand colors (e.g., `#F59E0B`, `#06B6D4`, `#FDE047`) render illegible white text on primary CTAs, slots, and headers (`[[...slug]].tsx:1567-2361`, `PaymentStep.tsx:242-928`, `status/[id].tsx:692-1878`, `TicketPass.tsx:107`).
3. **Mobile Friction, 5–7 Step Funnel & iOS Zoom Bugs:** Booking takes 5–7 screens with sequential per-service steps, hides slot availability until Step 3, omits `providerId` when querying `/available-dates` and `/slots` (`[[...slug]].tsx:729-759`), relies on `14px` inputs that trigger iOS Safari auto-zoom (`globals.css:494`, `[[...slug]].tsx:1365-1536`), renders `20–36px` tap targets below the `44px` floor, and overlays `PortalStickyFooter` (`z-30`) with `CookieConsent` (`z-[100]`).
4. **Illusory Real-Time Sync & Pocket-Wake Blindness:** `status/[id].tsx:719` and `CustomerLiveAlertsBar.tsx:93` display a permanent green `LIVE` / `Live Sync` pill even when disconnected. `status/[id].tsx` stops Socket.IO retries after 10 failures without jitter or `visibilitychange`/`online` handlers; `booking/status.tsx:300-305` destroys and recreates `EventSource` on wake (dropping `Last-Event-ID`); `useTicketTracker.ts:114-127` continues sending `presence` heartbeats when backgrounded (suppressing fallback WhatsApp turn alerts).
5. **Security & Checkout Consistency Gaps Affecting Customer Trust:** `Visit.id` is accepted in place of `accessToken` across public endpoints while `Visit.id` is broadcast over unauthenticated `queue_public_*` WebSockets and QR codes (`booking/status.tsx:713,999`). Booking Step 4 (`[[...slug]].tsx:2257,2438`) diverges from backend on `CHECKIN` payment timing, omits tax from Stripe/Paystack intents (`tenant-payments.service.ts:475-481`), bypasses OTP for `1–799` ZAR-cent services without enforcing online payment, and exposes `confirm-counter-payment` / `abandon-pending-payment` without `accessToken` verification.

---

## 2. Tenant-Side Design DNA Reference (From Latest Upgrades)

Extracted from commits `30a88bb7`, `b7cb820e`, `445dfa84`, `globals.css`, `ThemeProvider.tsx`, `AdminLayout.tsx`, `SettingsLayout.tsx`, `service-desk.tsx`, `scan/index.tsx`, and `@/components/ui/*`.

### Color & Surface Hierarchy (`frontend/src/styles/globals.css:8-299`)
- **Theme Engine:** Class-based `.dark` on `<html>` + `colorScheme` sync (`ThemeProvider.tsx:72-81`; pre-hydration in `_document.tsx:11-15`). Light mode uses neutral Slate/White (no purple tint); dark mode uses neutral Zinc.
- **Canonical Tokens:**
  - Canvas & Surfaces: `--canvas` (`#F8FAFC` / `#09090B`), `--surface` / `--card` / `--surface-container-lowest` (`#FFFFFF` / `#121214`–`#141417`), `--surface-container-low` (`#F8FAFC` / `#18181B`), `--surface-container` (`#F1F5F9` / `#27272A`), `--surface-container-high` (`#E2E8F0` / `#3F3F46`), `--popover` (`#FFFFFF` / `#18181B`).
  - Borders & Text: `--border` (`#E2E8F0` / `#27272A`), `--input` (`#CBD5E1` / `#3F3F46`), `--on-surface` (`#0F172A` / `#FAFAFA`), `--on-surface-variant` (`#475569` / `#D4D4D8`), `--muted-foreground` (`#64748B` / `#A1A1AA`).
  - Brand & Semantic Tones: `--primary` (`#1571FF` Sky-500, hover `#0a5ae6`), `--success` (`#047857` / `#34D399`) + `--success-soft` (`#ECFDF5` / `rgb(16 185 129 / 0.14)`), `--warning` (`#B45309` / `#FBBF24`) + `--warning-soft`, `--danger` (`#BE123C` / `#FB7185`) + `--danger-soft`, `--info` (`#1D4ED8` / `#60A5FA`) + `--info-soft`.

### Typography, Radii, Elevation & Icons (`_app.tsx:11-36`, `globals.css:79-218`)
- **Fonts:** `Plus Jakarta Sans` (`--font-sans`, `--font-heading`) + `Geist Mono` (`--font-mono`, `--font-label-caps`, `.tabular-nums`).
- **Type Scale:** `text-label-caps` (`11px` uppercase Geist Mono, `0.05em` tracking, `600`), `text-body-sm` (`12px`), `text-body-md` (`13px`), `text-body-lg` (`14px`), `text-headline-sm` (`15px`), `text-headline-md` (`20px`), `text-headline-lg` (`24px`). *(Note: for mobile customer `<input>` elements, enforce `>= 16px` / `text-base sm:text-sm` to prevent iOS Safari zoom.)*
- **Radii & Shadows:** Hairline 1px borders (`border border-border bg-card`) with ultra-subtle light elevation (`shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none`), `--radius: 0.625rem` (`10px`), `rounded-xl` (`14px`) on cards/dialogs, `rounded-lg` (`8px`) on inputs/buttons/notices, `rounded-full` on status pills. No `rounded-3xl`, `shadow-2xl`, or decorative gradients in upgraded operational surfaces.
- **Iconography & Motion:** Lucide icons `strokeWidth={1.75}`. Operational tenant UI relies on crisp `transition-colors` (`150–200ms`) and tight `AnimatePresence mode="popLayout"` (`duration: 0.2`, subtle `scale: 0.98`, `y: 8`, `useReducedMotion()` in `service-desk.tsx:1169-1246`, `VisitRow.tsx:71-76`, `InspectorShell.tsx`). Zero spring-bounce animations.

### Shared `@/components/ui` Primitives Ready for Reuse (`frontend/src/components/ui/index.ts`)
- `Badge`, `StatusBadge` (driven by canonical `getStatusMeta()` in `lib/visit-status.ts`)
- `Button` (`@base-ui/react/button`, built-in `loading` spinner preserving width, `block`, `size="lg"`)
- `Card`, `SectionCard` (`SectionCardHeader`, `SectionCardBody`, `SectionCardFooter`), `MetricTile`
- `ChoiceCard` (radio/checkbox card primitive — needs OKLab/contrast-safe `accentColor` upgrade)
- `Dialog` (`@base-ui/react/dialog`, `flush`, Esc/focus-trap/backdrop blur)
- `Field`, `Input`, `Textarea`, `Select` (`@base-ui/react/select`)
- `EmptyState`, `Notice` (`role="alert"` / `role="status"`), `Skeleton`, `Spinner`, `Switch`, `Tabs` (`underline` / `pills`), `PageHeader`.

---

## 3. Complete Page-by-Page & Component-by-Component `X/10` Audit Matrix

| Route / Component | File Path | Score | Strengths | Specific Code-Backed Flaws | Priority |
|---|---|---:|---|---|---|
| **Portal Index Redirect** | `frontend/src/pages/_tenant/[subdomain]/index.tsx` | **6.5/10** | SSR redirect (`:3-19`), preserves `/t/` prefix and query string | `URLSearchParams` (`:7-8`) joins `string[]` query values with commas; unstyled `null` transition | **P2** |
| **UUID/Slug Book Redirect** | `frontend/src/pages/book/[tenantId]/index.tsx` | **4.5/10** | Uses semantic tokens (`:53-72`), supports UUID and slug lookup (`:27-29`) | Client-side double network hop (`:15-50`) instead of SSR `getServerSideProps`; dead-end error card (`:58-67`) without retry/lookup/support; spinner lacks `motion-safe:` & `role="status"` (`:70`) | **P1** |
| **Booking Wizard (Main)** | `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx` | **4.3/10** | SSR tenant/service/queue load (`:2698+`); WebOTP (`:936-951`); `Idempotency-Key` (`:1019`); `sessionStorage` draft (`:287-304`); `BookingErrorBoundary` | 2,696-line monolith; `#4f46e5` fallback (`:599`); 7+ `text-white` over `primaryColor` contrast bugs (`:1567-2361`); `14px` inputs trigger iOS zoom (`:1365-1536`); `20–36px` tap targets; native `<select>` for queue/dropdown (`:1386,1599`); `/available-dates` & `/slots` omit `providerId` (`:729-759`); slider hangs on skeleton if `/available-dates` fails (`:754,1865`); `CHECKIN` paymentTiming & Step 4 tax mismatch (`:2157,2257,2438`); Pay Online skips OTP (`:2313`); `currentQueue?.formConfig` shared across services (`:962`); `createdVisits` lost on Step 4.5 refresh (`:290`); `pagehide` abandons payment during Stripe/Paystack redirect (`:604-634`); 5 unused state vars (`:136,257,283,640,1065`) | **P0** |
| **Location Step** | `frontend/src/components/booking/LocationStep.tsx` | **6.8/10** | Clean semantic tokens & `ChoiceCard` (`:224-261`); Haversine distance sorting + `autoSelectNearest` (`:71-147`); `PortalStickyFooter` (`:267-281`) | GPS button `min-h-9` `<44px` (`:200`); closed branches selectable with no warning (`:237-246`); no branch search or live wait preview; `geoMessage` lacks `aria-live` (`:195`); motion ignores reduced-motion (`:165`) | **P1** |
| **Service Step** | `frontend/src/components/booking/ServiceStep.tsx` | **6.4/10** | Multi-select `ChoiceCard`, search >5 services (`:95-110`), `16px` search input (`:104`), `sr-only <legend>` (`:114`) | Subtitle promises availability (`:91`) yet shows zero wait/next-slot info; `(price/100)` breaks zero-decimal currencies like JPY (`:158`); allows mixed-currency selection without total/duration summary; icons lack `aria-hidden`; reduced-motion ignored (`:72`) | **P1** |
| **Contact Step** | `frontend/src/components/booking/ContactStep.tsx` | **6.2/10** | Autofills `yq_customer_profile` (`:68-98`), `autoComplete="name/email"`, `inputMode="email"`, `<output aria-live>` for guests (`:256`) | Legacy `#4f46e5` (`:213`); `.PhoneInputInput` forced `0.875rem` (`globals.css:494`) triggers iOS zoom; nested `<label>` inside `<Field>` (`:206-216`); `globalIntakeForm` `options` (`:22`) unrendered; guest `icon-lg` buttons `40px` (`:242`); `"Not you?"` ~16px (`:129`); mount-only autofill conflicts with partial restore (`:70`) | **P1** |
| **Payment Step** | `frontend/src/components/booking/PaymentStep.tsx` | **4.6/10** | Stripe `PaymentElement` skeleton (`:459-471`), Paystack fallback, `minRequiredAmount` check, counter skip | `#4f46e5` + hardcoded Tailwind colors (`:173-973`); `text-white` on `primaryColor` (`:242,554,695,879,923`); Stripe theme hardcoded (`:982-1026`); SA-hardcoded Paystack copy (`:177-229`); `handlePayAtCounter` swallows API errors (`:788`); `amount===0` triggers "Under minimum" counter UI (`:765,843`); sub-44px skip/back links (`:259,294`); `<label>` missing `htmlFor` (`:449`); errors lack `role="alert"` (`:232,474,532`) | **P0** |
| **Booking Error Boundary** | `frontend/src/components/booking/BookingErrorBoundary.tsx` | **4.5/10** | Thoughtful recovery actions (Retry, Pay at Counter, Reset, WhatsApp/Phone/Email, diagnostic copy) | Legacy gray/zinc palette (`:118-268`), `#4f46e5` fallback (`:98`), `text-white` over `primaryColor` (`:144`), white-label leak `'Qmova Booking Error Diagnostic'` (`:79`), `text-gray-400` contrast fail (`:243`), `24–36px` targets (`:166,243,258`), unguarded `clipboard.writeText` (`:88`), missing `aria-expanded` (`:240`) | **P1** |
| **Customer Portal Shell** | `frontend/src/components/customer/CustomerPortalShell.tsx` | **6.6/10** | `--brand`/`--brand-fg` vars, skip link (`:152`), `TenantSupportFooter`, dynamic manifest/favicon, `StepProgressBar`, safe-area `PortalStickyFooter` | Used on only **3/12** customer pages; `#4f46e5` fallback (`:85`); `getContrastForeground` fails mid-luminance WCAG AA (`shared/experience.ts:226`); ignores `portal.whiteLabelEnabled` (`:88`); `bg-white` logo box hides white logos (`:184`); `size-9` (`36px`) header buttons (`:168,176,229`); `StepProgressBar` omits Steps 4.5/5 (`:278`); `PortalStickyFooter` (`z-30`) buried under `CookieConsent` (`z-[100]`) | **P0** |
| **Multi-Ticket Status & Recovery** | `frontend/src/pages/_tenant/[subdomain]/booking/status.tsx` | **4.1/10** | SSE live stream (`:272-295`), multi-visit active/past grouping (`:594`), PNG download (`:122`), OTP recovery (`:314-507`) | Omits `CustomerPortalShell` & `TicketPass`; hardcoded slate/indigo (`:383-740`); QR encodes raw `visit.id` (`:713,999`); `EventSource` destroyed on `visibilitychange` (`:300`); no backoff/offline indicator; `"Happening Soon"` `nowMs` frozen (`:120`); hides position/EWT for checked-in appointments (`:786`); no CSAT/reschedule/cancel; `.ics` & live alerts only on `firstActive` (`:560`); PNG captures UI buttons (`:122`); hardcodes `/booking` breaking `/t/[sub]` (`:395,937`); white-label hides badge on `customBranding` instead of `whiteLabeling` (`:1029`) | **P0** |
| **Single-Ticket Live Tracker** | `frontend/src/pages/customer/status/[id].tsx` | **4.0/10** | Deepest functionality: live EWT countdown (`:293`), WS updates, multi-stage itinerary (`:1517`), inline FORM/ORDER/PAYMENT, PDF receipt, smart Google Review CTA (`:1870`) | 2,105-line legacy monolith; omits `CustomerPortalShell`; `POST /confirm` check-in is a backend no-op (`:208`); permanent green `LIVE` badge (`:719`); WS caps at 10 retries without jitter/`visibilitychange`/`online`; event mismatch (`step_activated` vs `visit_step_activated`); `ORDER` hardcodes `ZAR` & `24px` stepper (`:1326,1395`); `FORM` reads only `field.id` without required validation (`:489,1183`); blocks zoom (`maximum-scale=1`, `:669`); raw QR modal without `Dialog` (`:2031`); terminated `"Book New"` links to `/` (`:1050`); 404 dead-end `router.back()` (`:378`); ignores `?confirmed=1` | **P0** |
| **Self-Serve Check-In** | `frontend/src/pages/_tenant/[subdomain]/checkin/index.tsx` | **4.9/10** | Uses `CustomerPortalShell`, `Button`, `Notice`, `one-time-code` OTP (`:495`), geofence check (`:232`) | Confirmed view polls 12s with no WS/SSE & stays stuck on `"You're checked in!"` even when `CALLED`/`COMPLETED` (`:664-738`); omits `TicketPass`/QR/calendar; silent geolocation fallback confuses user on geofence reject (`:232-247`); `sessionStorage` caches stale visits (`:93`); `onBack` always resets to `'choose'` (`:310`); unmasked contact on OTP screen (`:483`); hardcoded `/booking` & `/booking/status` (`:311,350,574`); no step progress bar | **P0** |
| **Public Payment Link** | `frontend/src/pages/_tenant/[subdomain]/pay/[paymentId].tsx` | **6.1/10** | Uses `@/components/ui` (`Card`, `Button`, `Skeleton`, `EmptyState`, `Notice`), clean 7-state machine (`:30`) | Omits `CustomerPortalShell`, theme toggle, and support footer; ignores `customBranding` gate (`:103`); `primaryColor` unguarded contrast (`:118`); hardcodes `en-ZA` locale (`:32`); `done`/`closed`/`not-found` states give no link back to ticket tracker | **P1** |
| **Status / Confirm Redirects** | `customer/confirmation/[tokenId].tsx`, `_tenant/[subdomain]/status/[tokenId].tsx` | **5.5/10** | SSR redirect on `_tenant` status (`:7-15`) | `confirmation/[tokenId].tsx` runs CSR redirect to `?confirmed=1` which `status/[id].tsx` ignores, and leaks `"| Qmova"` in `<title>` (`:22`) | **P2** |
| **Phone / Email Lookup** | `frontend/src/pages/customer/lookup.tsx` | **6.2/10** | Uses `CustomerPortalShell` & `@/components/ui`, strict anti-enumeration response (`:24-26,95-102`), local recent tickets (`:228`) | Weak phone check (`!value`, accepts `"+"`, `:81`); `tablist` lacks keyboard arrows/`tabpanel`/`aria-controls` (`:128-165`); generic `"Saved Booking #1"` labels; `Clear` skips subdomain tokens & cookie (`:238`); `localhost` skips tenant branding (`:55`); CTA ignores `--brand` (`:215`); no booking/check-in recovery CTA on sent/empty state | **P1** |
| **Digital Ticket Card Page** | `frontend/src/pages/public/ticket/[id].tsx` | **6.0/10** | Uses `TicketPass`, `Skeleton`, `EmptyState`, `CustomerLiveAlertsBar`, `.ics` export, smart retry | Omits `CustomerPortalShell` so `--brand` is undefined (breaks `TicketPass` & `CustomerLiveAlertsBar` branding); 15s polling only (doesn't stop when finished); 404 dead end (`:54-62`); no PNG/Reschedule/Cancel/Google Cal | **P1** |
| **Standalone Journey Form** | `frontend/src/pages/form/[token]/[stepId].tsx` | **5.2/10** | Uses `CustomerPortalShell` + `--brand` + `Field`/`Input` | Field key bug (`:74` `id\|\|name` vs `:204` `name\|\|id`) blocks submit when `id !== name`; empty schema CTA passes `MouseEvent` (`:194`); raw `<textarea>`/`<select>` (`:210,219`); `<Loader2>` instead of `Skeleton` (`:128`); `32–40px` radio/checkbox rows without `<fieldset>`/`<legend>` (`:235-274`) | **P0** |
| **Lobby Kiosk** | `frontend/src/pages/kiosk/[tenantId].tsx` | **4.4/10** | Touch keypad, 15s auto-reset (`:69-87`), `QRCodeSVG` pass | **Multi-service picker missing in Email mode** (`:325-356` inside phone branch); queue switch doesn't reset service (`:231`); static mount fetch (no live queue pause updates); dirty queue/service state persists across customers (`:69`); hardcoded 5 prefixes (`:294`); fails on subdomain slug; `#4f46e5` + `text-white` contrast bugs; unlabeled inputs (`:248,395`) | **P0** |
| **Lobby TV Display** | `frontend/src/pages/tv/[tenantId].tsx` | **5.1/10** | Socket.IO + 12s poll, neural/bilingual TTS (`tts-player.ts`), 3 themes (`obsidian`/`midnight`/`daylight`), custom ticker | `tvPrivacyMode === 'MASKED_NAME'` never masks visual JSX (`:724-1035`); full-screen `z-[100]` audio blocker deadlocks unattended TVs (`:509-535`); hardcoded `~5m * idx` wait (`:983`); static green `Live` pill (`:560`); white-label leaks `<Logo />` when no `logoUrl` (`:552`); `375px` QR overlap (`:810-880`); direct `NEXT_PUBLIC_API_URL` instead of `getBackendUrl()`; unpruned `lastAnnouncedMapRef` | **P1** |
| **Legacy Display Redirect** | `frontend/src/pages/public/display/[id].tsx` | **4.0/10** | Simple redirect to `/tv/[tenantId]?queueId=` (`:19-24`) | Ignores `isError` -> permanent spinner dead end on invalid ID (`:27-29`); no `<title>` | **P2** |
| **Shared TicketPass** | `frontend/src/components/ticket/TicketPass.tsx` | **6.9/10** | Clean semantic layout, `StatusBadge`, `<dl>` facts, dark-on-white QR (`:174`) | Used on only 2 pages; header hardcodes `bg-primary text-white` (`:107`, ignores `--brand`/`--brand-fg`); `CALLED` banner `bg-success-soft` conflicts with `StatusBadge` amber (`:120` vs `visit-status.ts:28`); `format(new Date(when))` lacks `isValid` & TZ guard (`:149`) | **P1** |
| **Reschedule Modal** | `frontend/src/components/customer/RescheduleModal.tsx` | **6.3/10** | Uses `@/components/ui` `Dialog`, `>=44px` date/slot chips (`:173,212`), clear summary | `buildLocalDateList` & `currentScheduledTime` use browser TZ while header claims `timezone` (`:41,144,153`); no availability dots / auto-jump to first open day; inconsistent `--brand` vs `bg-primary` (`:175,218,244`); `<Loader2>` instead of skeletons (`:195`) | **P1** |
| **Customer Alerts Bar & Hook** | `CustomerLiveAlertsBar.tsx`, `hooks/useTicketTracker.ts` | **5.0/10** | Screen WakeLock + `visibilitychange` re-acquire (`:130-162`), Web Push + iOS A2HS + Web Audio chime | Static `"Live Sync"` pill lies when disconnected (`:93`); `presence` heartbeat keeps firing in background tabs (`useTicketTracker.ts:114-127`, suppressing WhatsApp alerts); `subscribeToPush` hangs if no SW (`:212`); leaks `AudioContext` (`:165`); `32–36px` buttons (`:108-152`); unlabeled mobile `Test Chime` (`:115`) | **P0** |
| **PhoneInput & Geo Country** | `PhoneInput.tsx`, `lib/country-codes.ts` | **5.4/10** | E.164 `react-phone-number-input`, timezone + session cache | `PhoneInput.tsx` unused by 3 customer pages; `globals.css:494` forces `14px` font (iOS zoom); `detectCountryCode` leaks IP to `get.geojs.io` (`country-codes.ts:172`); unmatched TZ defaults to `'US'` (`:116`) instead of tenant country | **P1** |
| **Dynamic PWA Manifest** | `frontend/src/pages/api/manifest.ts` | **5.8/10** | Tenant-aware manifest, white-label name fallback, `revalidate` caching | Misses `portal.whiteLabelEnabled` (`:68`) and `pwa.shortName` (`:84`); `#4f46e5` + `#09090b` defaults (`:73`); hardcodes `/booking` `start_url` (`:101`) & static `/icons/icon-*.png`; combines `any maskable` | **P1** |
| **Calendar Export & Telemetry** | `lib/calendarExport.ts`, `lib/portal-telemetry.ts`, `lib/utils.ts` | **5.3/10** | `.ics` `VALARM` (`-PT30M`), `keepalive` funnel telemetry | `.ics` hardcodes `PRODID:-//Qmova//` & `@qmova.com` (`:30,34`) + immediate `revokeObjectURL` (`:62`); no Google Cal link; telemetry ignores `qmova_cookie_consent`; `getTenantUrl` breaks LAN IPs & `qmova.app` (`utils.ts:36-81`); `slugify` drops non-Latin chars (`:96`) | **P1** |
| **Cookie Consent Banner** | `frontend/src/components/CookieConsent.tsx` | **5.0/10** | Granular consent preferences | `z-[100]` (`:69`) overlaps `PortalStickyFooter` (`z-30`); `/cookies` link (`:76`) hits `WHITE_LABEL_BLOCKED_PREFIXES` on custom domains; unstyled `text-indigo-400` | **P0** |

---

## 4. Deep Flow-by-Flow Tear-Down (Current vs. Ideal)

### (A) Online Appointment Booking (`_tenant/[subdomain]/booking/[[...slug]].tsx`)
- **Current Flow (5–7 Screens):**
  `Step 1 LocationStep` → `Step 2 ServiceStep (multi-select)` → `Step 3 × N Services` (custom fields + provider + queue + menu + Walk-in/Scheduled toggle + calendar/slider + slots) → `Step 3.5 ContactStep` (contact + `globalIntakeForm` + guests) → `Step 4 Review & Tax` → `Step 5 OTP` *(or bypassed into `Step 4.5 PaymentStep`)* → Redirect to `/booking/status`.
- **Root UX & Logic Failures:**
  1. Customer enters booking blind to wait times and next open slots until Step 3.
  2. Multi-service loop multiplies screens (`3 + N + 2 = 6–8 screens`), leaks `selectedMenuCategory`, uses `currentQueue?.formConfig` for all services (`:962`), mixes currencies/multiplies `accompanyingGuests` across every item, and only pays `createdVisits[0]` on Step 4.5.
  3. Calendar (`react-datepicker`) uses `36px` cells; `fetchAvailableDates`/`slots` omit `providerId`; `sessionStorage` drops `email`, `globalIntakeForm`, `createdVisits`, and `idempotencyKey`.
  4. `409 Conflict` slot collisions don't refresh slots or jump back with state preserved.
- **Target Ideal Architecture (`<= 4` Logical Screens):**
  - **Screen 1 — Location & Service Picker (Combined when 1 branch):** Show live queue status + next open slot / wait estimate on each service card (fetched via a lightweight summary or parallel query).
  - **Screen 2 — Time / Walk-In & Provider (Unified Sheet/Step):** Default to **"Today / Next Open"** or **Walk-In Now** toggle; mobile-first **14-day horizontal date strip** with open-slot indicators + **Morning / Afternoon / Evening** explicit-duration chips (`10:00 – 10:30`, `>= 44px`). Include optional provider chip selector that dynamically updates `/available-dates` and `/slots`. Move optional non-required intake questions and menu add-ons into collapsible/compact accordions or post-booking steps.
  - **Screen 3 — Express Contact & Essential Intake:** Single-scroll thumb-friendly form with tenant-region phone default, `16px+` E.164 input, `autoComplete`, saved profile pill (`"Continue as Alex"`), inline blur validation.
  - **Screen 4 — Unified Confirm / Pay / Inline OTP:** Merge Review + OTP/Payment into a single confirmation drawer/step (OTP sheet slides over Review only when required; Stripe/Paystack renders inline with accurate tax-inclusive server total and safe `isRedirectingToGateway` guard so `pagehide` never cancels hosted redirects).

### (B) Instant On-Site Walk-In Check-In (`checkin/index.tsx` & `kiosk/[tenantId].tsx`)
- **Current Flow:**
  - *QR Self-Serve Check-In (`/checkin`):* `choose` (WhatsApp vs Email) → `phone/email` → `otp` (with unmasked contact & no back to `phone`) → `visits` (stale `sessionStorage` cache) → `confirmed` (stuck on `"You're checked in!"` with 12s polling, no QR pass or status changes).
  - *Walk-In QR Poster (`/booking`):* Drops into multi-step wizard (Location → Service → Step 3 Walk-In/Appt → Contact → Review → OTP), taking 45–90s.
  - *Kiosk (`/kiosk/[tenantId]`):* Walk-in only; hides service selector in Email mode; hardcoded 5 country prefixes; dirty queue/service state on 15s reset.
- **Target Ideal Architecture (< 15 Seconds):**
  - **QR Poster Express Walk-In (`?mode=walkin` or `/checkin`):** Single compact card: *Service pill (pre-selected from QR slug) + Live Wait (`~12 min • 3 ahead`) + Name & Phone → 1-Tap "Join Line"*, plus a calm secondary link: *"Wait too long? Book a time for later →"* switching seamlessly to Screen 2 time chips without losing entered contact info.
  - **Self-Serve Arrival Check-In (`/checkin`):** Preserve phone/email step history, pre-check `navigator.permissions` for geolocation *with* explicit instructional rationale before triggering the browser prompt if `enforceCheckinRadius` is true, and transition `'confirmed'` directly into the unified **Live Stage Tracker + TicketPass** component.
  - **Lobby Kiosk:** Restore service selector above/independent of `contactMode`, sync queue/service reset on countdown, poll queue status every 30s so paused queues disable cleanly, and add an optional "Pause timer" button on the issued QR card.

### (C) Post-Booking Confirmation & Follow-Up (`booking/status.tsx`, `customer/status/[id].tsx`, `public/ticket/[id].tsx`)
- **Current Flow:** Fragmented across 4 disconnected pages (`confirmation/[tokenId].tsx` → `status/[id].tsx`, `booking/status.tsx`, `public/ticket/[id].tsx`) with incompatible UIs, missing calendar/reschedule parity, and broken notification links (`/pay/:stepId` on root domain).
- **Target Ideal Architecture:**
  - **Canonical Digital Pass + Live Tracker:** Deprecate redundant custom ticket cards (`booking/status.tsx`, `status/[id].tsx` custom modal) in favor of **one** responsive `<TicketPass />` + `<LiveStageTracker />` composition:
    - Monospace `displayId` + `StatusBadge` + exact date/time/duration (in **branch timezone**) + Google Maps directions link + prep notes + `"Sent to WhatsApp / Email"` confirmation pill.
    - **1-Tap Actions:** Add to Google Calendar URL **and** `.ics` download (white-labeled `PRODID`/`UID` + delayed `revokeObjectURL`), Share/Save Clean PNG (offscreen capture without UI buttons), Reschedule (`RescheduleModal` in branch timezone with availability dots), and Cancel (reason-aware customer modal).
  - **Closed-Loop Completion:** Transition cleanly on `COMPLETED` into an inline 1-tap 5-star card + optional tenant `feedback.questions` + smart Google Review CTA (respecting `enableSmartReviews` & `reviewWaitThresholdMins` consistently on web and WhatsApp).

### (D) Per-Stage Live Monitoring & Real-Time Recovery (`customer/status/[id].tsx`, `booking/status.tsx`, `useTicketTracker.ts`)
- **Current Flow:** Infinite green `LIVE` badge; `status/[id].tsx` drops WS after 10 attempts, polls blindly every 15s even when completed/hidden; `booking/status.tsx` drops `EventSource` `Last-Event-ID` on wake; `useTicketTracker` keeps sending active `presence` in background tabs (suppressing WhatsApp backup alerts); check-in button is a backend no-op; no elevated `Up Next` visual state shift.
- **Target Ideal Architecture:**
  - **Finite Directional Stage Stepper:** `Booked → Checked In → Waiting → Up Next → Now Serving → Completed` (plus dynamic `visitSteps` sub-pipeline for multi-stage workflows, rendered with vertical connector lines, accurate terminal labels for `MISSED`/`ABANDONED`, and no hardcoded `🍳` emoji).
  - **Urgency Surface Shifts (Maister's Law):**
    - *Waiting (`position > 1`)*: Calm neutral surface (`bg-card border-border`), clear FIFO position + EWT range + explicit guidance (*"We'll alert you before your turn"*).
    - *Up Next (`position === 1` or `CHECKED_IN` + next)*: Warm amber highlight (`bg-warning-soft border-warning/40`) — *"You're up next — please head toward the waiting area."*
    - *Now Serving (`CALLED` / `IN_SERVICE`)*: High-contrast emerald (`bg-success-soft border-2 border-success`), counter/room callout, explicit audio/vibrate indicator.
  - **Pocket-Wake Resilient Sync Engine (`useResilientVisitSync`):**
    - Bounded exponential backoff with **full jitter** (`sleep(random(0, min(30000, 1000 * 2^attempt)))`), infinite recovery while visit is active, `visibilitychange === 'visible'` & `window.addEventListener('online')` immediate REST resync + socket/SSE reconnect, `Last-Event-ID` preservation, pause polling when `isDone` or `hidden`, stop `presence` heartbeats when `document.visibilityState !== 'visible'`, and honest status pill (`Live • Updated 3s ago` / `Reconnecting…` + explicit Refresh icon button with spin feedback).

### (E) Phone Number Ticket Lookup & Privacy (`customer/lookup.tsx`, `booking/status.tsx`)
- **Current Flow:**
  - `lookup.tsx` triggers `POST /public-visit/lookup` (anti-enumeration, 3/hr per contact), renders generic `"Saved Booking #1"` localStorage tokens (without clearing subdomain keys/cookies), lacks validation beyond non-empty, offers no next-step link after submit.
  - `booking/status.tsx` handles OTP recovery (`request-recovery-otp` → `recover`), caches raw `accessToken`s in `?tokens=` URL query (browser history/Referer leak), and allows unauthenticated `Visit.id` substitution on backend.
- **Target Ideal Architecture:**
  - Shared `<PhoneField />` using tenant/branch country default first → geo/TZ fallback, `16px+` `type="tel" inputMode="tel" autoComplete="tel"`, strict client normalization (`isValidPhoneNumber` / E.164 stripping spaces/dashes/leading local `0`).
  - **Zero-Dead-End Lookup UX:** After `POST /public-visit/lookup`, show troubleshooting tips (*"Check country code or spam folder"*), a 1-tap **"Switch to Email Lookup"** option, and **"Need a new spot? Book or Join Queue →"** CTA (tenant-aware when on subdomain/custom domain).
  - **Security Alignment (Requires Backend):** Remove `?tokens=` from browser URLs via `history.replaceState` after reading (preferring `httpOnly` cookie + `sessionStorage`/`localStorage`), and deprecate `Visit.id` fallback on public token endpoints.

### (F) White-Label Dynamic Theming & AI Customer Care Surface
- **White-Label Dynamic Theming:**
  - Currently split: `CustomerPortalShell` handles `--brand`/`--brand-fg` using a flawed `> 0.42` sRGB cutoff, while 9 other customer surfaces hardcode `#4f46e5` or `text-white`. White-label leaks remain in `calendarExport.ts` (`Qmova`), `BookingErrorBoundary.tsx` (`Qmova`), `confirmation/[tokenId].tsx` (`Qmova`), `tv/[tenantId].tsx` (`<Logo />`), `CookieConsent.tsx` (`/cookies` redirect loop on custom domains), and `CustomerPortalShell` omitting `portal.whiteLabelEnabled`.
  - **Target:** Centralized `applyBrandTheme(branding, portal)` driving semantic CSS vars (`--brand`, `--brand-fg`, `--brand-soft`, `--brand-border`, `--brand-hover`) across **every** customer page via `CustomerPortalShell` (or `<PortalThemeProvider>` for Kiosk/TV/Tracker), using deterministic WCAG AA contrast math (`>= 4.5:1`) + `color-mix(in oklab, ...)`!
- **AI Customer Care Surface:**
  - **Current State:** **Does not exist** on the customer frontend (`CopilotSidebar` is admin-only; `chatbot` is WhatsApp-only).
  - **Verdict:** **Do NOT add a floating AI chatbot bubble to the booking funnel** — booking already spans 4+ steps, and a floating widget collides with `PortalStickyFooter` on `375px` mobile screens while adding distraction. Instead, surface a lightweight **Post-Booking Help & Quick-Actions Sheet** inside `TenantSupportFooter` / Live Tracker (`"Questions while waiting? Message on WhatsApp / Call Desk / View Prep Notes"`), and optionally expose a `?` FAQ/AI-concierge sheet on `/customer/status/[id]` in a later phase if `tenant.chatbotConfig?.webEnabled` is introduced.

---

## 5. "Best of Both Worlds" Validation Matrix (External Benchmark + Independent Research)

### Part A External Benchmark Validation

| Source & Recommendation | Verdict | Qmova-Specific Rationale & Action |
|---|---|---|
| **A1.1** Complete booking in `<= 4` screens, zero forced accounts, defer optional intake | `[ADAPT FOR QMOVA]` | Combine Location (skip if 1) + Service into Screen 1; consolidate per-service slot/provider/menu into Screen 2; Express Contact + *required* intake in Screen 3; Confirm/Pay/OTP in Screen 4. Defer optional/post-booking forms to existing `FORM` `VisitStep`s! |
| **A1.2** Surface "Next available" early; 7–14d horizontal date strip + Morning/Afternoon/Evening chips with explicit durations | `[ADOPT AS-IS]` | Replace cramped `react-datepicker` (`36px` cells) with 14-day horizontal strip + grouped time chips (`10:00–10:30` computed from `service.expectedDuration`), using `data: availableDatesMap` as pill indicators. |
| **A1.3** Thumb-zone sticky CTA bar, `>= 44px` tap targets, tappable cards over `<select>`, smart defaults | `[ADOPT AS-IS]` | Upgrade `PortalStickyFooter` (`z-40`, above fixed `CookieConsent`), replace Step 3 `<select>` queue/dropdown controls with `ChoiceCard` / pill groups, enforce `min-h-11` (`44px`)–`min-h-12` (`48px`) across all customer controls. |
| **A1.4** `< 15s` QR walk-in + "Wait too long? Book later" escape valve | `[ADAPT FOR QMOVA]` | Add express walk-in entry mode (`?mode=walkin` or QR queue param) on `/booking`, plus an inline toggle to jump directly to scheduled slots with contact fields preserved. |
| **A1.5** Forgiving inline validation, zero form resets, 2–3 nearest slots on slot collision | `[ADAPT FOR QMOVA]` | Catch `409` / `SLOT_FULL` cleanly in `submitJoin`, preserve all state, reset `idempotencyKey`, invalidate `/slots` cache, and offer 2–3 nearest alternative slots right in an error banner/sheet. |
| **A2.1–2.3** Finite directional stepper, calm → amber (`Up Next`) → emerald (`Now Serving`) urgency shifts | `[ADOPT AS-IS]` | Unify `status/[id].tsx` + `TicketPass.tsx` stage visuals with `visit-status.ts`, elevate `position === 1` (`Up Next` amber banner), and fix missing `CALLED` pill branch (`status/[id].tsx:796`). |
| **A2.4** Micro-controls while waiting (confirm arrival / reschedule / cancel / check-in) | `[BACKEND NEEDED]` | Fix `POST /public-visit/:accessToken/confirm` (`visit-public.service.ts:629`) to validate geofence and transition state to `CHECKED_IN`, plus lock `reschedulePublicVisit` via `claimSlot()`. |
| **A2.5** Mobile pocket-wake resilience (`visibilitychange`, `online`, full-jitter backoff, `Last-Event-ID`, honest `Live` badge) | `[ADOPT AS-IS]` | Replace dead-static green `LIVE` pills (`status/[id].tsx:719`, `CustomerLiveAlertsBar.tsx:93`) and fixed `15s` loops with `useResilientVisitSync` + background-aware `presence` heartbeats. |
| **A3.1–3.2** Persistent Digital Pass, 1-tap `.ics` + Google Calendar, frictionless reschedule/cancel | `[ADOPT AS-IS]` | Standardize `TicketPass` across `status/[id]`, `booking/status`, `checkin`, `public/ticket`; add Google Calendar URL builder + timezone-accurate `RescheduleModal` + reason-aware customer cancel modal. |
| **A3.3** Closed-loop `Completed` -> 1-tap satisfaction + Google Review prompt | `[ALREADY STRONG]` | Already wired (`status/[id].tsx:1843-1986`); align `reviewWaitThresholdMins` check with WhatsApp and remove hardcoded indigo buttons. |
| **A4.1–4.3** Tenant-region country default, forgiving phone normalization, privacy-safe lookup, Active vs Past grouping, zero dead ends | `[ADAPT FOR QMOVA]` | `lookup.tsx` already enforces anti-enumeration; upgrade phone validation, clear subdomain storage keys, add Active/Past status previews in `booking/status.tsx`, and add zero-dead-end booking CTAs. |
| **A5.1** OKLCH perceptual contrast-safe theming (`>= 4.5:1`) | `[ADAPT FOR QMOVA]` | **Crucial refinement via Modern Web Guidance:** Avoid CSS `color-mix(in oklch, ...)` with neutrals due to Chromium bug `565837690` (low-chroma `< 0.02` resolving to `0deg` pink/red). Use **OKLab** (`color-mix(in oklab, ...)`), exact JS sRGB/WCAG luminance computation (`>= 4.5:1` / `>= 3:1`), and progressive `@supports (color: contrast-color(red))`. |
| **A5.2** Doherty `< 400ms` skeletons, directional Framer Motion, `reducedMotion` | `[ADOPT AS-IS]` | Replace `<Loader2>` full-page spinners with layout-matched `<Skeleton />` compositions, add `<MotionConfig reducedMotion="user">`, and use subtle `duration: 0.2` directional slides matching tenant `service-desk.tsx`. |

### Antigravity Independent Research & Qmova-Specific Recommendations (8 Original Additions)

1. **`[ADOPT AS-IS]` Single-Input SMS OTP + Complete WebOTP `AbortController` Lifecycle (Modern Web Guidance `sms-otp-form`):** Keep Qmova's single `type="text" inputMode="numeric" autoComplete="one-time-code"` input (never split into 6 boxes), place format hint *above* the input so mobile autofill bars never obscure it, tie `AbortController` to resend/unmount/manual-submit, and trigger `form.requestSubmit()` rather than calling fetch out-of-band without validation.
2. **`[ADOPT AS-IS]` Eliminate `14px` Mobile Input Zoom (`globals.css:494` & Step 3):** Update `.PhoneInputInput` and all customer-portal form controls to `font-size: max(1rem, 1em)` (`16px` on mobile) and apply blur-triggered inline validation (`validate-input-after-interaction`) so users aren't harassed mid-typing.
3. **`[ADOPT AS-IS]` Fix `CookieConsent` Collision & Custom-Domain White-Label Leakage (`CookieConsent.tsx`):** Drop `CookieConsent` z-index or offset above `PortalStickyFooter`, suppress or adapt its `/cookies` link on `isCustomDomain` (where `middleware.ts` blocks `/cookies`!), and ensure `portal-telemetry.ts` respects consent.
4. **`[ADOPT AS-IS]` Unify All Customer Routes Under `CustomerPortalShell` + Fix `/t/[subdomain]` Link Helper:** Wrap `booking/status.tsx`, `pay/[paymentId].tsx`, `public/ticket/[id].tsx`, and `status/[id].tsx` inside `CustomerPortalShell` (with configurable header/mode props) and introduce `buildTenantPortalPath(subdomain, path)` so `/t/[subdomain]` users never hit root `/booking` 404/redirects.
5. **`[ADOPT AS-IS]` Unified Currency, Tax & Multi-Service Cart Engine:** Extract a shared `formatMinorCurrency(cents, currency)` helper handling zero-decimal currencies (`JPY`, `KRW`) + multi-currency detection (fixing `status/[id].tsx:1326`, `ServiceStep.tsx:158`, `[[...slug]].tsx:1688`), fix `CHECKIN` payment timing alignment, and align Step 4 tax previews with backend checkout (`[BACKEND NEEDED]` if tax is charged upfront).
6. **`[ADOPT AS-IS]` Offscreen Clean Digital Pass Export & Delay-Safe `.ics` Revocation:** Render a hidden/clean `<TicketPass />` export target (without `Download`/`Expand` buttons) for `toPng`, strip `"Qmova"` from `calendarExport.ts` `PRODID`/`UID` when white-labeled, and defer `URL.revokeObjectURL` by `1000ms` for iOS Safari reliability.
7. **`[ADOPT AS-IS]` TV & Kiosk Operational Reliability (`tv/[tenantId].tsx`, `kiosk/[tenantId].tsx`):** Remove the blocking full-screen audio modal on `/tv` in favor of a subtle non-blocking corner audio banner (unattended lobby TVs stay functional immediately!), fix visual `MASKED_NAME` masking, fix Kiosk email-mode missing services & stale queue/service resets, and eliminate hardcoded `get.geojs.io` external IP leakage in `country-codes.ts` by reading tenant `operatingCountries` / SSR `x-vercel-ip-country` first.
8. **`[BACKEND NEEDED]` Security Hardening of Public Bearer Tokens & Check-In:** Stop accepting `Visit.id` in place of `accessToken` on public endpoints (`visit-public.service.ts`), strip `?tokens=` from URLs immediately via `history.replaceState` + `httpOnly` `qmova_session`, require `accessToken`/OTP on `confirm-counter-payment` & `abandon-pending-payment`, close the `1–799` ZAR-cent OTP bypass, rate-limit `POST /token/request-otp` per identifier, and enforce `providerId` availability in `GET /service/:id/slots` & `claimSlot`.

---

## 6. Target Frontend Architecture, Motion & Edge-Case Matrix

### Target Component & Hook Tree

```text
frontend/src/
├── lib/
│   ├── brand-theme.ts             # Contrast-safe OKLab/WCAG theme token generator + CSS var injector
│   ├── currency.ts                # Zero-decimal-safe formatMinorCurrency() + symbol map
│   ├── portal-routes.ts           # Subdomain / custom-domain / /t/[sub] safe URL builder
│   └── calendarExport.ts          # White-label .ics (delayed revoke) + Google Calendar URL builder
├── hooks/
│   ├── useResilientVisitSync.ts   # WS + SSE (Last-Event-ID) + full-jitter backoff + visibility/online sync
│   └── useTicketTracker.ts        # Fixed presence (visible-only), safe SW check, shared AudioContext
├── components/
│   ├── customer/
│   │   ├── CustomerPortalShell.tsx  # Unified shell + OKLab theme + <MotionConfig reducedMotion="user">
│   │   ├── LiveStageTracker.tsx     # Finite stepper + dynamic urgency surfaces (calm/amber/emerald)
│   │   ├── PhoneLookupForm.tsx      # Shared E.164 input + region default + validation
│   │   ├── OtpVerifyForm.tsx        # Single-input one-time-code + WebOTP AbortController lifecycle
│   │   └── RescheduleModal.tsx      # Branch-timezone dates + availability dots + Dialog
│   ├── booking/
│   │   ├── LocationStep.tsx         # Geo sort + closed-branch guard + search
│   │   ├── ServiceStep.tsx          # Early availability/wait badges + cart summary
│   │   ├── SlotAndDetailsStep.tsx   # 14-day strip + Morning/Afternoon/Evening chips + provider + form
│   │   ├── ContactStep.tsx          # 16px+ inputs, autofill pill, fixed <Field> checkbox
│   │   ├── PaymentStep.tsx          # Brand-token Stripe Elements + non-SA-hardcoded Paystack
│   │   └── BookingErrorBoundary.tsx # Semantic tokens + --brand-fg + white-label diagnostics
│   └── ticket/
│       └── TicketPass.tsx           # Single pass component across all status/confirmation/checkin pages
```

### Contrast-Safe White-Label Palette Engine (`lib/brand-theme.ts`)

1. **Deterministic WCAG AA (`>= 4.5:1`) Foreground:** Compute exact W3C relative luminance $L$ of `primaryColor` (`--brand`), choose `#FFFFFF` if $(1.05 / (L + 0.05)) \ge 4.5$ else `#0F172A` (`--brand-fg`). *(Note: `#F59E0B` has $L \approx 0.44 \rightarrow$ `#0F172A` at `9.2:1`, whereas white would fail at `2.1:1`; `#1571FF` has $L \approx 0.19 \rightarrow$ `#FFFFFF` at `4.4–4.6:1`, clamped/darkened slightly if needed for `>= 4.5:1`.)*
2. **OKLab Safe Surface Tints & Borders (Chromium Bug-Safe):** Derive `--brand-soft`, `--brand-soft-strong`, `--brand-border`, and `--brand-hover` using `color-mix(in oklab, var(--brand) 10%, var(--card))` (light) / `16%` (dark) — explicitly **avoiding `color-mix(in oklch, ...)`** with neutrals due to Chromium bug `565837690`. Expose `--brand-text` darkened/lightened in JS when `--brand` itself fails `4.5:1` on `var(--card)` (e.g., `#FDE047` yellow brand text on white cards darkens to readable `#854D0E` for inline badges/links while preserving the `#FDE047` button fill + dark `#0F172A` text).
3. **Progressive Native Enhancement:** Layer `@supports (color: contrast-color(red))` where appropriate while keeping JS-computed CSS variables on `:root` / shell container as the deterministic baseline.

### Motion Specification
- Wrap customer portals in `<MotionConfig reducedMotion="user">`.
- **Directional Step Slides:** Track `direction: 1 | -1` (`forward` / `back`) inside `AnimatePresence mode="wait"` with subtle `x: direction * 16`, `opacity: 0 -> 1`, `duration: 0.2`, `ease: [0.2, 0.8, 0.2, 1]` (matching tenant `service-desk.tsx` restraint—never spring-bouncing).
- **Tab / Stage Pills:** Use Framer `layoutId="portal-active-pill"` for segmented tabs (`Phone / Email`, `Walk-In / Appointment`) and progress highlight.
- **Urgency Micro-Indicators:** Only `CALLED` / `Now Serving` badges pulse, wrapped strictly in `motion-safe:animate-pulse` (zero continuous `animate-bounce`).

### Complete Edge-Case Matrix

| Edge Case | Target UX & Technical Handling |
|---|---|
| **Loading (Initial / Slots / Status)** | Layout-matched `<Skeleton />` matching final card dimensions (`<= 0.1` CLS); button loading keeps width via `<Button loading>`. |
| **Slot Taken (`409` / Race)** | Preserve all inputs, clear `idempotencyKey`, refetch `/slots`, highlight collision notice with **2–3 nearest open slots** tappable in 1 click. |
| **Location Closed / Queue Paused** | Disable or clearly warn on closed locations before advancing; show calm amber `"Queue Temporarily Paused — Your spot #N is held"` banner on live tracker. |
| **Queue Full / Daily Cap Reached** | Catch `QUEUE_FULL` / `QUEUE_BLOCKED` cleanly; immediately offer `"Book an appointment for tomorrow / later"` CTA preserving user contact details. |
| **Invalid / Not Found Phone** | Inline validation on `blur` (not while typing); uniform anti-enumeration message on `POST /public-visit/lookup`; zero-dead-end suggestions (check country code, switch to email, or book now). |
| **Offline / Pocket Wake** | Listen to `visibilitychange === 'visible'` & `online`; immediately fetch REST snapshot, reconnect WS/SSE with full-jitter exponential backoff, pause background `presence` heartbeats, and render honest `Live • Xs ago` vs `Offline / Reconnecting` + manual Refresh button. |
| **Cancelled / No-Show / Missed** | Clear calm summary showing reason/timestamp + 1-tap tenant-aware **"Book a New Visit"** (to `/booking`, never marketing `/`) and **"Find Another Ticket"** links. |
| **Geofence Denied / Outside Radius** | Check permissions cleanly; show clear distance + `"Please enable Location Services or ask reception to check you in"` without locking the UI. |
| **Region Blocked (`operatingCountries`)** | Render branded `CustomerPortalShell` notice (dark-mode safe!) with branch contact info and lookup escape link. |
| **Payment Abandoned / Redirected** | Guard hosted redirects (`Stripe` 3DS / `Paystack`) with `isRedirectingToGateway` so `pagehide` only abandons genuine back/tab-close exits; display retry/pay-at-counter fallback on `redirect_status=failed`. |

---

## 7. Phased Implementation Roadmap

### Phase 1: Design System Foundation, White-Label Theme Engine & Shell Unification (`Frontend-Only`)
- **Create:** `frontend/src/lib/brand-theme.ts` (OKLab/WCAG contrast engine), `frontend/src/lib/currency.ts`, `frontend/src/lib/portal-routes.ts`.
- **Modify:**
  - `frontend/src/components/customer/CustomerPortalShell.tsx` (fix `#1571FF` default, `portal.whiteLabelEnabled`, logo contrast surface, `>= 44px` header buttons, `z-40` footer, `<MotionConfig reducedMotion="user">`).
  - `frontend/src/components/ui/choice-card.tsx`, `frontend/src/styles/globals.css` (fix `16px` `.PhoneInputInput` font size).
  - `frontend/src/components/TenantSupportFooter.tsx`, `frontend/src/components/CookieConsent.tsx` (z-index & custom-domain `/cookies` guard), `frontend/src/lib/calendarExport.ts`, `frontend/src/pages/api/manifest.ts`, `frontend/src/components/booking/BookingErrorBoundary.tsx`.
- **Risk:** Low. Pure CSS-token and wrapper upgrades; verify no tenant dashboard regressions on `.PhoneInputInput` sizing.

### Phase 2: Booking, Express Walk-In & Kiosk Flow Overhaul (`Frontend-Only` + `Optional Backend`)
- **Create:** `frontend/src/components/booking/SlotAndDetailsStep.tsx`, `frontend/src/components/customer/OtpVerifyForm.tsx`.
- **Modify:**
  - `frontend/src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx` (decompose 2,696-line monolith into `<= 4` logical screens, 14-day horizontal strip + Morning/Afternoon/Evening chips, pass `providerId` to dates/slots, fix `CHECKIN` payment timing, `currentQueue?.formConfig` bug, `409` slot recovery, `createdVisits` persistence, hosted redirect `pagehide` guard, remove dead state/listeners).
  - `frontend/src/components/booking/LocationStep.tsx`, `ServiceStep.tsx`, `ContactStep.tsx` (fix nested `<Field>` label, `44px` guest stepper, `globalIntakeForm` options), `PaymentStep.tsx` (brand-aware Stripe Elements, error alerts, generic Paystack copy).
  - `frontend/src/pages/kiosk/[tenantId].tsx` (fix email-mode service picker, reset dirty state, add subdomain support), `frontend/src/pages/book/[tenantId]/index.tsx` (SSR redirect + retry UI).
- **Optional Backend Enhancement:** `GET /service/:id/slots` & `claimSlot()` enforcing `assignedStaffId`; `POST /tenant-payments/public/intent` tax alignment.
- **Risk:** Medium. Touching booking state/payment redirects requires thorough Stripe/Paystack + walk-in/appointment E2E checks.

### Phase 3: Resilient Live Monitoring, Check-In & Phone Lookup (`Frontend-Only` + `Recommended Backend`)
- **Create:** `frontend/src/hooks/useResilientVisitSync.ts`, `frontend/src/components/customer/LiveStageTracker.tsx`, `frontend/src/components/customer/PhoneLookupForm.tsx`.
- **Modify:**
  - `frontend/src/pages/customer/status/[id].tsx` (wrap in `CustomerPortalShell`, `LiveStageTracker`, `Dialog` QR modal, fix `FORM` `field.id||name` + required validation, `ORDER` currency + `44px` buttons, remove `maximum-scale=1`, fix 404 & `/` dead ends).
  - `frontend/src/pages/_tenant/[subdomain]/booking/status.tsx` (use `CustomerPortalShell` + `TicketPass`, fix `whiteLabeling` badge rule, `Last-Event-ID` SSE reconnect, move `CustomerLiveAlertsBar` across active tickets, fix `/booking` path).
  - `frontend/src/pages/_tenant/[subdomain]/checkin/index.tsx` (use `PhoneLookupForm`/`OtpVerifyForm`, fix `/booking` links, stale `sessionStorage`, live confirmed state progression).
  - `frontend/src/pages/customer/lookup.tsx`, `frontend/src/hooks/useTicketTracker.ts`, `frontend/src/components/CustomerLiveAlertsBar.tsx`, `frontend/src/pages/form/[token]/[stepId].tsx` (fix field key mismatch!).
- **Recommended Backend Enhancement (Security & Check-in):** Fix `POST /public-visit/:accessToken/confirm` geofence + `CHECKED_IN` transition; lock `reschedulePublicVisit` with `claimSlot()`; stop accepting `Visit.id` in place of `accessToken`; secure `confirm-counter-payment` / `abandon-pending-payment` & OTP bypass.
- **Risk:** Medium-High if backend `Visit.id -> accessToken` tightening ships simultaneously—must audit all WhatsApp/Email templates first to guarantee they always send `visit.accessToken`.

### Phase 4: Post-Booking Digital Pass, TV/Display Polish & Follow-Up (`Frontend-Only`)
- **Modify:**
  - `frontend/src/components/ticket/TicketPass.tsx` (`--brand`/`--brand-fg`, fix `CALLED` tone vs `StatusBadge`, TZ-safe `format`), `frontend/src/pages/public/ticket/[id].tsx`, `frontend/src/pages/customer/confirmation/[tokenId].tsx`.
  - `frontend/src/components/customer/RescheduleModal.tsx` (branch TZ date list, availability dots, skeletons), `frontend/src/pages/_tenant/[subdomain]/pay/[paymentId].tsx` (wrap in `CustomerPortalShell`, tracker back link, currency helper).
  - `frontend/src/pages/tv/[tenantId].tsx` (visual `MASKED_NAME` masking, non-blocking audio bar, white-label fallback without `<Logo />`, `375px` responsive QR card), `frontend/src/pages/public/display/[id].tsx` (error UI).
  - Add clean offscreen `<TicketPass />` PNG snapshot + Google Calendar URL export + customer cancel reason modal.
- **Risk:** Low. Isolated visual & post-booking polish.

---

## 8. QA & Browser Verification Checklist (For Phase 2 Execution)

### Automated Build & Type Gates
- [x] `cd frontend && npx tsc --noEmit` — zero TypeScript errors across `src/`
- [x] Scoped ESLint on all Wave 1–4 touched/created frontend files (`booking/[[...slug]].tsx`, `PaymentStep.tsx`, customer/ticket/hook/lib files) — zero errors (4 unused-var warnings remain in `src/lib/api.ts`; untouched legacy files such as `worker/index.ts` excluded from wave lint gate)
- [x] `cd frontend && npm run test:unit` — all 37 unit tests green (`brand-theme.spec.ts`, `currency-and-routes.spec.ts`, `resilient-sync.spec.ts`, `journey-stage.spec.ts`)
- [x] `cd frontend && npm run build` — production Next.js standalone + PWA build succeeds

### Interactive Mobile (`375×812`) & Desktop (`1440×900`) Browser Verification
- [x] **Booking Happy Paths (375×812 & 1440×900):** Verified across `verify-wave2` + `verify-wave4` (multi-branch walk-in join, scheduled appointment + slot selection, express QR entry, custom domain `X-Forwarded-Host` isolation + `/t/[subdomain]` prefix preservation, `font-size >= 16px`, `>= 44px` tap targets, and `CookieConsent` footer clearance).
- [x] **White-Label & Contrast Stress Matrix:** Verified across unit tests (`37/37`) + `verify-wave1`/`verify-wave4` across light & dark modes and extreme hex colors (`#FACC15`, `#FDE047`, `#14B8A6`, `#06B6D4`, `#F59E0B`, `#0F172A`, `#09090B`, `#1571FF`), plus zero `"Qmova"` leaks when white-labeling is active.
- [x] **Live Tracker & Pocket-Wake Resilience:** Verified across `verify-wave3` (offline -> online + `visibilitychange` hidden -> visible resync, `Live` -> `Reconnecting…` shift, `Waiting` -> amber `Up Next` -> emerald `Now Serving` -> `Completed` feedback + Google Review CTA) AND `verify-real-stack.mjs` against real NestJS Socket.IO (`Live • Just updated`), Postgres, Redis, and `RescheduleModal` availability dots (`reschedule-available-dates` `200`, `10` green dots).
- [x] **Check-In, Lookup & Edge Cases:** Verified across `verify-wave3` + `verify-wave4` (`/checkin` OTP + geofence denied handling, `/customer/lookup` zero-dead-end flow + subdomain clearing, `409` slot collision recovery without wiping contact fields, `form/[token]/[stepId]` field `id !== name` submission, `/kiosk/[tenantId]` email-mode service picker, and `/tv/[tenantId]` `MASKED_NAME` visual redaction) + `verify-real-stack.mjs` real `/login` (`201` -> `/super-admin`) and real Redis OTP rate limiting (`5× 201` + `429`).

