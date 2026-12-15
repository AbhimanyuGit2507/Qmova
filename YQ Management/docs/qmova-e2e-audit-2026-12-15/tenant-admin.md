# Tenant admin / staff audit (area: `tenant-admin`)

Tenant: **Audit Salon Admin** (`9a0a6b80-4ce3-4ef2-86b7-7d59acdd99ca`, subdomain `audit-salon-admin`, Beauty › Hair Salon, ZA, Africa/Johannesburg).
Users: owner `audit.salon.owner@example.com`, manager `audit.salon.manager@example.com` (scoped to North), staff `audit.salon.staff@example.com` (North, Haircut + Beard Trim). Password for all: `AuditPass123!`.
Branches: North (Haircut R150 with 7 stages, Beard Trim R80), South (Hair Colour R400). The plan was granted as Plus (complimentary, 1 month) through super admin, because the free trial allows only 1 location.
Browser: headless Chromium with TZ Asia/Calcutta (IST, +05:30). This matters for the timezone bugs below.
Screenshots are in `/tmp/claude-1000/s/584708433108/scratchpad/audit/tenant/shots/`. Network and console log: `/tmp/claude-1000/s/584708433108/scratchpad/audit/tenant/net.log`. No backend 5xx errors occurred during the session.

## 1. Coverage

| Page / modal / flow | Result | Evidence |
|---|---|---|
| /register + email OTP | Works | OTP read from Redis; redirected to /onboarding |
| Login (always asks for email OTP) | Works | `User.otpCode` required on every password login |
| Onboarding, 3 steps | Partly | Works, but "Your name" is asked again, no location fields, 1 offering only, and a stale plan modal appears afterwards (B3) |
| First-run modals (plan gate, welcome x2, plan, tour) | Partly | 4 stacked layers; "Step 1 of 2" label shown with 3 dots |
| Locations list, branch page (`/settings/branch`), create-location modal | Works | Renamed to North (persisted); South created; trial is capped at 1 location |
| Offerings list + new offering | Works | 2 services created; `/dashboard/offerings/new` is slow on first compile |
| Offering editor tabs (Basics & Payments, Visit Flow, Booking Page & Catalog, Availability & Rules + Advanced) | Works | Buffer 0 changed to 5, persisted after reload |
| Service desk: walk-in quick form + "More details" | Works | Q001–Q003 and Q004 created |
| Service desk: Start modal (sheet) | Partly | Visit started, but the modal stays open (B8) |
| Card Start (kanban) | Works | Starts with no modal; inconsistent with the sheet path |
| Stage advance (Next: …), skip, collection "Redeem 1" | Works | 1 click per stage, no confirmation |
| Payment gate modal, Record payment (cash), billing-tab Cash, View invoice | Works | `BookingPayment` SUCCEEDED/CASH; INV-2026-0001/0002 |
| Cancel visit modal (8 reasons + typed CANCEL) | Works | Q003 CANCELLED with reason |
| Scanner modal, manual token lookup | Works | Q001 lookup returned "Access Granted"; ambiguous across branches (UX) |
| Call next (queue picker) | Works | Toast "Announcing … WhatsApp is not connected"; card shows no "called" state |
| Book appointment from the desk (CreateVisitModal) | Works | Slots in branch timezone; stored 08:00Z for 10:00 SAST |
| Schedule: day / week / month views | Partly | Renders in browser timezone (B5); month cells clip without "+N more" |
| Schedule: New Appointment slots | **Broken** | Every slot shows "Invalid Date" (B4) |
| Recurring series (custom time) + preview | Partly | 4 created, but at the wrong time (B5) and with a duplicate customer (B6) |
| Block time | Partly | Created, but the time is in browser timezone and a service is required |
| Appointment click (sheet) | Partly | `GET /visits/<appointmentId>` returns 404; sheet shows "#TKT-a263" and offers Start |
| Waitlist button | Not tested | Hidden in month view; not reached |
| Analytics: Today/Week/Month/Year/All Time/Custom, Export CSV | Works | CSV download `qmova-analytics-custom.csv` |
| Customers: timeline, Details, Reviews tab, Unique Visitors, drawer | Works | Drawer shows visits, notes, export/erase |
| Customers: Add Customer | **Broken (product)** | Opens the walk-in modal ("Add to Waiting"); there is no way to create a CRM-only record |
| Merge duplicates | Works | 2 Rita records merged into 1 (with typed confirm) |
| Payments: tabs, location/service/status/method filters, search, details | Works | South=0, North=2, EFT=0, "Harry"=1 |
| Inbox, new-conversation modal | Works (UI) | WhatsApp is not connected, so sending was not tested |
| Setup guide | Works | 4/6 steps done |
| Display picker | Works | Links point to `audit-salon-admin.localhost:3001/tv/...` (env) |
| Quick check-in `/dashboard/scan` | Works | Same UI as the scanner |
| `/dashboard/journeys`, `/dashboard/queues` | Redirect | To offerings / service desk (these pages no longer exist) |
| Journey canvas: add all 8 stage types | Works | All saved (`CHECK_IN`, SERVICE, FORM, COLLECTION, WAITING_PERIOD, NOTIFICATION, ORDER, CHECKPOINT + CHECK_OUT) |
| Stage inspector: outcomes, notifications, channels, waterfall | Works | outcomeOptions ["Good","Retouch"]; notificationRules saved (resolver now translates `waterfallCondition`) |
| Edge inspector (label/condition) | **Broken** | "Save connection" is silently dropped on linear edges (B7) |
| Canvas layout | Partly | New nodes overlap until you press Auto align; canvas is embedded in a short card |
| Publish / Pause | Works | `isActive` f, then t |
| Apply template (+ "Replace all stages?" confirm) | Works | Beard Trim now has 8 steps; applying a template auto-republished the paused flow |
| Flow-level PaymentSettings drawer | Not found | Payment policy now lives in the Basics & Payments tab |
| Settings: workspace identity | Works | Support email persisted |
| Settings: Customer Experience | Works | Welcome title persisted |
| Settings: QR & Links | Renders | — |
| Settings: personal | Works | City persisted |
| Settings: resources | Works | "Chair 1" persisted |
| Settings: SLA | Works | "Audit SLA" persisted |
| Settings: team, members, roles, SSO, security | Render | Invites tested (see RBAC); SSO and security not changed |
| Settings: integrations — channels, matrix, templates, delivery logs, announcements, Google | Render | Matrix toggle autosaves and persists (7 switches; the 64-grid is gone) |
| Settings: integrations — webhooks | Works | `https://example.com/audit-hook` persisted |
| Settings: payments & invoicing | Works | Prefix INV changed to ASA, persisted; Stripe/Paystack not touched |
| Settings: billing & usage + plan picker | Works | Picker opened; nothing was paid |
| Settings: developer API keys | Gated | "API Access Not Available" on Plus |
| Invite MANAGER (scoped to North) and STAFF via the invite modal | Works | Codes 552E483E / DBA3A9CB |
| Accept invite (`/register?inviteCode=` → OTP → onboarding "Join workspace") | Partly | Joins correctly, but a throw-away "My Company" tenant is created first (B10) |
| Manager sidebar and page gating | Works | Nav shows Service Desk and My Desk only; settings, analytics, payments, schedule and the South offering all redirect |
| Manager list APIs (`/visits?locationId=South`, `/service-flows/by-service/South`, `/appointments?South`) | Works | 403 |
| Manager/staff **by-id** visit APIs on a South visit | **Broken** | 200/201 (B1) |
| Staff lands on My-Desk; nav = My Desk + Personal | Works | — |
| Staff View Builder: presets, editor, assign | Partly | Duplicate staff rows; first row writes the wrong key (B9) |
| My-Desk: Call → Start → widgets → Complete | Partly | Call works; Start leaves stale UI until reload; Complete hits a 402 dead end (B11) |
| My-Desk widgets: clinical notes, prescription, custom notes, schedule, history, queue | Works | POST clinical-note 201, prescription 201, PATCH notes 200 |
| `/staff-desk/<deskToken>` | **Broken** | Redirects to /login (B12) |
| Mobile 390×844: service desk | Partly | Kanban scrolls sideways; Waiting column off-screen |
| Mobile 390×844: settings, offering editor | Not reviewed | Screenshots taken; not reviewed in detail |

## 2. Bugs

### P0
- **B1 — Branch scope bypass on visit by-id routes.** A manager scoped to North, and North-only staff, can read and change a South visit.
  - Repro: as the manager, `GET /visits/a1542248-…` (Sam South) returned 200. `PATCH /visits/:id {notes}` returned 200. `POST /visits/:id/start` returned 201: the visit really moved to IN_SERVICE. `POST /visits/:id/announce` returned 201.
  - Staff gets the same results: GET 200 and PATCH 200.
  - List endpoints (`/visits?locationId=`) are correctly 403. The by-id handlers in `backend/src/visit/visit.controller.ts:79` (`@Get(':id')`), `:84` (`@Patch(':id')`), `:104` (`start`) and `:113` (`announce`) have no `@BranchScoped` or ownership check. Any visit UUID (QR codes and sockets expose them) lets a user act across branches.
- **B2 — Slot picker in Schedule › New Appointment shows "Invalid Date" for every slot.** `/service/:id/slots` returns objects `{time, localTime, displayTime}`, but `frontend/src/components/modals/CreateAppointmentModal.tsx:536-551` treats each slot as a string (`new Date(slot)`, `key={slot}`, `setScheduledTime(slot)`). The only workaround is "Custom Time", which has the timezone bug below. Booking from the Schedule page is effectively broken.

### P1
- **B3 — Stale plan gate after onboarding.** Right after "Go to my dashboard", PlanGateModal ("Get Started with Qmova") opens because `['billing-subscription']` was cached as null before the tenant existed (`hooks/usePlan.ts`, staleTime 60s). Clicking "Start Free Trial" fails with `400 Workspace already has an active subscription`. The modal disappears after a reload.
- **B5 — Schedule uses the browser timezone, not the branch timezone.**
  - An appointment booked from the desk at 10:00 SAST (stored 08:00Z) shows at **1:30–2:15 PM** in the day view.
  - "Custom time 10:00" for South was stored as 04:30Z (06:30 SAST, before opening hours).
  - Block time 12:00 was stored as 06:30Z.
  - The desk booking modal uses branch time, so the two surfaces disagree.
- **B6 — Recurring series creates a duplicate customer.** After the series was created, the duplicates banner showed Rita twice, with the same phone, and 0 vs 4 appointments.
- **B7 — Edge label/condition edits are lost.** `saveEdge` in `frontend/src/components/offering/VisitFlowTab.tsx:144-160` only maps over existing `transitions`. Linear flows have none, so "Save connection" changes nothing. The Save bar stays "All changes saved", and `FlowStepTransition` stays empty.
- **B8 — Start Service modal stays open after a successful manual start** from the visit sheet. The visit was IN_SERVICE, and the modal returned to its idle state with the Start button still shown.
- **B9 — Staff View Builder lists each staff member twice** (user row + staff row). Assigning via the first row writes `assignments[userId]`, but `pages/dashboard/my-desk.tsx:43` reads `assignments[staffId]`, so the staff member still sees "Default Layout". Only the second row works.
- **B10 — Invite acceptance creates an orphan tenant.** `registerUser` always creates a "My Company" tenant (`backend/src/auth/auth.service.ts:402`). The invited manager was OWNER of tenant `79a90635…` until "Join workspace". That tenant still exists.
- **B11 — My-Desk dead ends.**
  - After "Start service" the card stays "Called" with the Start button until the page is reloaded (the DB was already IN_SERVICE).
  - "Complete service" on a counter-paid service returns 402 and shows only a red toast. My-Desk has no record-payment or complete-unpaid path, so staff cannot finish a paid visit.
- **B12 — `/staff-desk/<deskToken>` redirects to /login,** while Staff View Builder shows "Desk link active".
- **B13 — Customers › "Add Customer" opens the walk-in modal.** It queues the person; you cannot add a CRM contact without creating a visit.
- **B14 — `GET /visit?limit=200` returns 404 on every dashboard page.** The path should be `/visits`. It is in `frontend/src/hooks/usePlan.ts:84`, so the token-usage fallback never works and every page logs a console error.
- **B15 — Owner name is not stored in `User.name`.** It lives only in `personalSettings.fullName`. As a result, "Who provides it" shows **"Unnamed"** in `components/offering/OfferingStudio.tsx:299`, My-Desk shows the email, and the avatar shows "AU" for all users.
- **B16 — Staff can read `/users` (all team emails) and `/customers` (all customers with phones),** including other branches' customers.

### P2
- Appointment click calls `GET /visits/<appointmentId>` and gets 404. The sheet shows "#TKT-a263" and offers "Start" on a future booking.
- Ticket numbers collide across branches (Q001 North and Q001 South) on the All Locations board, which has no branch label, and in the scanner lookup.
- "Served by: Audit Owner" appears on visits that were never served or were cancelled.
- A cancelled visit sheet still shows "EST. WAIT Ready now / EST. FINISH ~07:07 PM".
- Defaults ignore the tenant's country: phone country "International/+1" in walk-in and appointment modals; support phone "+91"; new location timezone Asia/Calcutta; tax default 18% with a "GST number" label for a ZA tenant (should be VAT 15%).
- Invite modal placeholders say "Dr. Sarah Smith / General Physician" in a salon workspace. Industry templates list Healthcare first, not filtered by industry.
- The Haircut starter flow has 7 stages, including "Allergy / Patch Test", which is DEFERRED on a walk-in. That is too heavy for a haircut. The kanban label "Stage 6/7" disagreed with stepOrder 7 and the "Stages 1/7 done" count.
- The "Walk-ins open · Pause" one-click toggle sits next to "Walk-In" and has no confirmation; it is easy to pause by accident.
- A toast covers the sheet's primary footer button.
- Journey canvas nodes overlap until Auto align. The condition field is free text instead of a dropdown of the previous stage's outcomes. A Form stage can be saved with 0 questions.
- Applying a template auto-publishes a paused flow.
- Subdomain availability check logs a console 404 error for every keystroke result.
- Month view clips extra events.
- The mobile kanban hides the Waiting column off-screen.

## 3. UX / product notes
- **Click counts:**
  - Walk-in to done on the service desk (single-stage, cash): Walk-In → fill → Add (3) + Start (1) + Complete → Record Payment Now → Cash → Confirm (4) = about **8 actions**.
  - Multi-stage Haircut: 1 click per stage, plus payment (3) and Complete (1).
  - My-Desk: Call → Start → Complete = 3 clicks, but blocked by payment (B11).
  - Cancel visit: 6 interactions, including typing CANCEL.
- **Start is inconsistent:** the kanban card starts with 1 click, while the visit sheet opens a scan/override modal.
- **Name asked 3 times:** register, onboarding, and the invite join screen. The invite also does not pre-fill the name the owner typed.
- **Default manager pages:** `service-desk, queues, check-in`. The latter two routes no longer exist, so a manager gets only Service Desk: no Schedule, Customers or Payments unless the owner opts in.
- **Free trial limits:** 1 location, which conflicts with marketing of multi-branch. A 2-branch business must pay (Plus, R2,499) to even try branches.
- **Settings are now well grouped:**
  - Settings index → Workspace / Branch / Organization.
  - The comms matrix went from 64 checkboxes to 7 switches.
  - Channels & Providers is still a long developer-centric page.
- **Visual consistency:** the dashboard uses a consistent DS. Exceptions: the onboarding/marketing light theme, the invite-modal emoji icons (🎫🔢📷), and the Staff View Builder colour pickers.

## 4. Ratings (1–10)
- **Settings clarity/organisation — 7:** clear Workspace/Branch/Organization grouping, and saves persisted on every section tried. Channels/announcements are still dense, and locale defaults are wrong.
- **Configuration depth vs simplicity — 6:** very deep (stages, outcomes, waterfall, SLA, fees). But a salon's first Haircut ships with 7 stages incl. a patch test, and the offering editor has about 40 controls.
- **Permissions model correctness — 3:** page gating and list scoping work and TenantPayments is now guarded. But branch scope is bypassable on visit by-id routes (B1), staff can read all users and customers, and the invite flow creates orphan tenants.
- **My-Desk usability — 5:** presets and widgets work and saves succeed. But the stale state after Start, the payment dead end, the broken preset assignment via the first row, and the dead desk link block real use.
- **Service-desk efficiency — 6:** kanban, 1-click stage advance and an inline cash path are good. About 8 actions per paid walk-in, an inconsistent Start, the modal not closing, and colliding ticket IDs hurt.
- **Journey builder usability — 5:** all 8 types add and save, and templates plus publish/pause work. Edge conditions don't save, nodes overlap, the canvas is cramped, and the condition is free text.
- **Visual consistency — 7:** coherent dashboard DS. Toasts overlap actions, the mobile kanban is weak, the onboarding and invite-modal styles differ, and calendar month cells clip.
- **Business abstraction fit for SMBs — 5:** salon vocabulary is mostly right. But clinical placeholders, GST/18% for ZA, a heavy default flow, a 1-location trial and "Add Customer" queueing people show it is not tuned for a small salon.

## Not tested / limits
- WhatsApp, email and Google sending (not connected).
- Stripe/Paystack (forbidden by the safety rules).
- SSO save (would change login).
- API keys (plan-gated).
- The waitlist sidebar.
- Customer-side views of the stage notifications.
- Detailed mobile review beyond the service desk.

Data side effects:
- Sam South (South) was put IN_SERVICE by the manager probe (B1).
- The orphan tenant `79a90635-5c57-4895-af52-0353d27251ae` ("My Company") was left behind by the invite flow.
