# 05 — Enterprise UI/UX, Design System & Flows Audit (Qmova)

**Persona:** VP of Product Design & Enterprise Design Systems Director
**Method:** Static, code-first review of `frontend/src` (Next.js Pages Router, Tailwind v4). No app or browser was run. Every rendered-appearance claim is inferred from className strings, CSS and markup, and is cited `path:start-end`. Paths are relative to `frontend/`.
**Benchmarks:** Linear, Stripe Dashboard, Apple, Cal.com, Attio, Square.
**Date:** 2026-12-04

---

## 0. Executive Summary

Qmova has real product depth: a three-pane live service desk, a journey canvas built on xyflow, a branded booking wizard with tenant colours, a TV display, a kiosk, and a configurable staff desk. The **visual layer is not enterprise-grade**, and the **design system exists in name only**:

- **No working primitive layer.** Five shadcn primitives ship (`src/components/ui/{button,card,dialog,input,select}.tsx`), yet `Button` is imported in 4 files, `Card` in 3, `Input` in 2, and `Dialog` and `Select` in **0**. Against that sit **1,174 raw `<button>` elements, 480 raw `<input>` and 101 raw `<select>`**. There are **93 hand-rolled `fixed inset-0` overlays in 68 files**, stacked with 17 different arbitrary z-indices up to `z-[9999]` and `z-[1050]`.
- **Tokens are broken at the root.** `globals.css` declares `--color-border` twice (`:70` → `var(--border)`, then `:96` → `#E4E4E7`) and `--color-background` twice (`:50` → `var(--background)`, then `:119` → `#fbf8ff`). Because the block is `@theme inline` (`:44`), the `.dark` overrides of `--color-on-surface` (`:219`) are not used by the generated utilities. The visible symptom is **9,795 `dark:` overrides across 163 files**: every component re-specifies its dark colour by hand.
- **The type scale is partly fictional.** 221 usages of `text-headline-lg / text-headline-md / text-body-md / text-label-caps` (and similar) point to `--text-*` tokens that **do not exist** in any stylesheet (`grep -- '--text-' globals.css` returns nothing). The onboarding H1s (`onboarding/index.tsx:1424, 1449, 1506, 1615`) therefore get no size class of their own; their size depends on inheritance (UNVERIFIED in a browser). `_document.tsx:10` loads Plus Jakarta Sans and Geist Mono at **400/600/700 only**, so 867 `font-medium`, 115 `font-extrabold` and 167 `font-black` usages fall back to the nearest loaded weight. The hierarchy collapses into regular and bold.
- **A heavy "AI-generated SaaS" fingerprint.** 143 gradients, 163 `backdrop-blur`, about 71 large filter blurs, 125 glow shadows, 582 `rounded-2xl`, 139 `rounded-3xl`, 69 arbitrary large radii (up to `rounded-[42px]`), 120 `animate-pulse`, and **186 emoji in 52 TSX files**. Even the **Billing settings** page has 23 blur instances and 13 glow shadows (`components/settings/billing.tsx:348, 464-465, 482, 593, 608`).
- **Micro-type epidemic.** There are **1,127 instances of `text-[9px]`, `text-[10px]` or `text-[11px]`**, plus 2,155 `text-xs`. The TV display, viewed from across a room, uses `text-[10px]` labels (`tv/[tenantId].tsx:781, 832, 840`) and `text-[9px]` badges (`:998`).
- **Four visual dialects.** Marketing and auth use a forced-dark neon style (`index.tsx:88`, `register.tsx:150-176`). Onboarding uses white glassmorphism (`onboarding/index.tsx:1406`, `backdrop-blur-3xl rounded-[2.5rem]`). The tenant app uses light M3-style tokens (`AdminLayout.tsx:410`). Customer pages use slate, gray and indigo with a default brand of `#4f46e5` (six files), which is **not** the product primary `#1571FF` (`globals.css:15`).
- **Compliance-critical copy.** The customer payment step promises "**Satisfaction & Booking Guarantee** … held under official banking **escrow** … full refunds are **processed automatically**" (`components/booking/PaymentStep.tsx:268-276, 514-527`). This directly contradicts the case-by-case, support-email refund policy. SMS is promised to tenants in at least 9 UI locations, including the onboarding tour (`DashboardTour.tsx:26`) and a "Fallback SMS ($0.035)" channel column in the notification matrix (`CommunicationMatrixTab.tsx:388-391`).

**Verdict: B, a strangler-fig redesign.** A new token and primitive layer plus v2 shells, delivered first to Customer Booking (the revenue-facing surface) and then to the Core Workbench. Effort is about 38 person-weeks to reach a visual ceiling of about 8.5/10, against about 26 person-weeks for a 6/10 ceiling under option A and about 80 person-weeks with high regression risk under option C.

**Overall score: 3.6 / 10.** Tenant 4.5 · Customer 4.0 · Marketing/Onboarding 3.5 · Design System 2.5.

---

## 1. Visual Craft, Typography & Design System Critique

### 1.1 Fonts and font loading

| Finding | Evidence |
|---|---|
| UI font is **Plus Jakarta Sans** (a geometric display-ish grotesk with proportional figures by default); mono is **Geist Mono**. | `globals.css:52-54` (`--font-sans: "Plus Jakarta Sans"`, `--font-mono: "Geist Mono"`), `:154-162` (nine `--font-*` aliases that all point to the same two families) |
| Fonts come from a render-blocking third-party `<link>`, not a self-hosted optimised font pipeline. Weights loaded: **400, 600, 700 only**. | `_document.tsx:10`: `family=Plus+Jakarta+Sans:wght@400;600;700&family=Geist+Mono:wght@400;600;700` |
| A second, full variable **icon font** (Material Symbols, all weight and fill axes) loads on every page, including marketing. | `_document.tsx:9`: `Material+Symbols+Outlined:wght,FILL@100..700,0..1` |
| Weight usage does not match the loaded files: `font-medium` ×867, `font-extrabold` ×115 and `font-black` ×167 all fall back to the nearest loaded weight. Hierarchy flattens into two weights. The `font-black font-mono` ticket numbers (`customer/status/[id].tsx:674`, `customer/confirmation/[tokenId].tsx:399, 549, 621, 735`, `tv/[tenantId].tsx:721`) render no heavier than 700. | repo-wide counts; `_document.tsx:10` |
| Nine "semantic" font-family tokens (`font-body-md`, `font-headline-lg`, `font-label-caps`…) change only the family, never size or line-height. The nominal "label-caps" style is Geist Mono, so uppercase micro-labels switch typeface mid-UI (`AdminLayout.tsx:558, 639, 686`). | `globals.css:154-162` |

**Diagnosis:** Plus Jakarta Sans suits marketing display type. For dense operational tables, queues and timers it is a weak choice: wide letterforms, proportional digits, and only two effective weights. Linear uses Inter Display/Inter; Stripe uses its own sans with true tabular figures; Cal.com uses Cal Sans for display only and Inter for UI. Qmova inverts that pattern by using the display face for everything.

### 1.2 Type scale, hierarchy, line-height

- **Phantom tokens.** `text-headline-lg` ×12, `text-headline-md` ×23, `text-headline-sm` ×18, `text-body-lg` ×12, `text-body-md` ×56, `text-body-sm` ×39, `text-label-caps` ×60 and `text-data-mono-lg` ×1 have no backing `--text-*` definitions. The CSS directory contains only `globals.css` and `index.css`, and there is no `tailwind.config.*`. Statically, Tailwind v4 emits no font-size for these classes. Example: `<h1 className="font-headline-lg text-headline-lg text-on-surface …">Welcome to Qmova</h1>` (`onboarding/index.tsx:1424`). The page title in the app header is `font-headline-sm text-headline-sm font-semibold text-primary` (`AdminLayout.tsx:522-528`), so it is sized only by inheritance.
- **Uncontrolled scale.** 21 distinct arbitrary px sizes are in use: 524× `text-[10px]`, 514× `text-[11px]`, 85× `text-[9px]`, 4× `text-[8px]`, plus `12.5px`, `13px`, `15px`, `17px`, `19px`, `22px` and others. Combined with the 13-step Tailwind scale, that is about 34 font sizes in production. A Linear-class product uses about 7.
- **Line-height** is almost never declared; it falls back to Tailwind defaults. Long-form copy uses `leading-relaxed` haphazardly (`AdminLayout.tsx:1252`), while dense rows mix `text-[10px]` badges with `text-base` names on one baseline (`service-desk.tsx:2528-2586`).
- **Hierarchy inversions:**
  - The app header page title is **brand blue** (`text-primary`, `AdminLayout.tsx:522`), so the title competes with primary CTAs.
  - The location switcher is a **solid primary button** (`bg-primary text-on-primary … h-[38px]`, `AdminLayout.tsx:676-682`). It is the loudest element in the chrome.
  - In the service-desk card, the position chip (`font-mono text-base md:text-lg font-black … bg-primary`, `service-desk.tsx:2528-2533`) outweighs the customer's name (`font-semibold text-sm`, `:2534`).

### 1.3 Tabular numerals for times, queues and money

- `tabular-nums` appears **11 times in 7 files**. One good instance is the TV clock (`tv/[tenantId].tsx:616`, `font-mono font-black text-2xl tracking-tight tabular-nums`).
- Live operational times are set in **proportional** Plus Jakarta. The waiting pill concatenates "Slot: … • Waiting: 12m • Est. Wait: ~8m • Est. Finish: ~10:42" in a single `text-xs` span (`service-desk.tsx:2655-2676`), so values jitter every tick.
- Money is formatted three different ways:
  1. A correct `Intl.NumberFormat` helper exists (`lib/invoicePdf.ts:27-36`) but is used only in the tenant People page (`people/index.tsx:862, 912`).
  2. Customer surfaces hand-roll symbol maps that return `'$'` for every unknown currency, **including INR** (`components/booking/ServiceStep.tsx:15-22`, `PaymentStep.tsx:28-35`, `booking/[[...slug]].tsx:1146, 1500, 1550, 1916, 1960, 2094`).
  3. The order step hard-codes `ZAR` (`customer/status/[id].tsx:1085, 1136`).
- The pay-link page formats every currency with the `en-ZA` locale (`_tenant/[subdomain]/pay/[paymentId].tsx:110`), so a GB or US customer sees South African grouping and decimal conventions.
- Dates use hard-coded `'en-US'` (month-first) **26 times in 13 files**, including the customer status pass (`customer/status/[id].tsx:741-747`) and the appointments header (`appointments/index.tsx:254`). That is wrong for ZA, IN and GB, three of the four target markets. Another 107 `toLocale*String([])` / `()` calls follow the browser locale, so formatting is inconsistent even within one page.

### 1.4 Spacing rhythm, borders, elevation

- **Spacing tokens exist but are bypassed.** `--spacing-gutter: 24px`, `--spacing-margin-desktop: 40px` and `--spacing-header-h: 64px` (`globals.css:148-153`) are used in the shell (`px-gutter`, `h-header-h`, `p-margin-desktop`). Pages then add their own padding on top. Example: `queues/index.tsx:101` adds `p-4 sm:p-6 lg:p-8` inside the shell's `md:p-margin-desktop` (`AdminLayout.tsx:1087`), so the effective desktop inset is **72px**. The service desk opts out (`noPadding`) and uses `p-3 md:p-3.5` (`service-desk.tsx:1762`), so page gutters vary from 12px to 72px.
- **Borders double-specified.** `border-border dark:border-dark-border` appears 641 times. Because `--color-border` is pinned to `#E4E4E7` (`globals.css:96`), it never flips in dark mode on its own.
- **Elevation has no scale.** Usage counts: `shadow-sm` 515, `shadow-xs` 132, `shadow-md` 118, `shadow-lg` 93, `shadow-xl` 68, `shadow-2xl` 135, plus 78 `shadow-[0_0_…]` glows and 47 coloured shadows (`shadow-indigo-500/20`, and so on). Popovers in one header use three different elevations: the portal menu is `shadow-lg shadow-black/5` (`AdminLayout.tsx:556`), the tenant switcher `shadow-xl shadow-black/10` (`:635`), and the profile menu `rounded-2xl shadow-2xl shadow-black/20` (`:730`).
- **Radius has no scale.** Usage counts: `rounded-xl` 1,435, `rounded-full` 852, `rounded-lg` 799, `rounded-2xl` 582, `rounded-3xl` 139, `rounded-md` 113. Arbitrary values include `rounded-[24px]` ×35, `[2rem]`, `[2.5rem]`, `[28px]`, `[30px]`, `[32px]`, `[40px]` and `[42px]`. `--radius: 0.75rem` (`globals.css:32`, commented "Larger radius for a modern feel") makes the derived `--radius-3xl` 26.4px and `--radius-4xl` 31.2px. That is consumer-app softness, not enterprise precision.

### 1.5 Colour semantics, dark/light consistency

- **Three neutral families are mixed:** `zinc` 7,197, `gray` 2,891 and `slate` 306 literal uses, plus the M3-style token set (`text-on-surface` 1,432, `text-on-surface-variant` 611). The booking wizard is `gray-*` (`booking/[[...slug]].tsx:1012-1062`), the status pass is `slate-*` (`customer/status/[id].tsx:562-640`), and the app shell is `zinc-*` plus tokens. These neutrals carry different blue and purple undertones; together they read as "assembled".
- **Three page canvases:** `--background` zinc-50 oklch (`globals.css:9`), `--color-background: #fbf8ff` (lavender, `:119`) and `--color-canvas: #FAFAFA` (`:134`). The `<body>` gets `bg-canvas` (`_document.tsx:12`) while the base layer `@apply bg-background`.
- **The brand colour is outnumbered.** The product primary is `#1571FF` (`globals.css:15, 93`). The literal accent families are emerald 1,664, **indigo 1,499**, amber 1,368, sky 558, blue 390 and purple 182, against 1,004 token uses of `bg-primary` / `text-primary`. Avatars use `from-indigo-600 to-purple-600` (`AdminLayout.tsx:720`) and `from-indigo-600 via-purple-600 to-pink-500` (`:736`). The trial card uses `from-indigo-500 to-purple-600` (`:945`). Customer surfaces default to `#4f46e5` indigo (`kiosk/[tenantId].tsx:119`, `checkin/index.tsx:72`, `booking/[[...slug]].tsx:516`, `booking/status.tsx:379`, `status/[tokenId].tsx:130`, `pay/[paymentId].tsx:67`).
- **Primary CTAs fall short of AA.** White on `#1571FF` is about **4.3:1** by computation, below 4.5:1 for normal-size text, and it is used on `text-sm` and `text-xs` buttons (`service-desk.tsx:1831`, `AdminLayout.tsx:678`).
- **The status palette is decorative, not semantic.** In one service-desk card, a priority level is indigo (`:2571`), a payment "Counter" chip is blue (`:2620`), an appointment accent is sky (`:2515`), and a walk-in accent is emerald (`:2521`). The customer status pass marks SCHEDULED in **purple** (`customer/status/[id].tsx:688-689, 730`).
- **Dark mode is a manual second skin.** There are 9,795 `dark:` classes and 204 `dark:bg-dark-canvas/card/surface`. ThemeProvider applies the class in a `useEffect` with no pre-paint script (`ThemeProvider.tsx:46-55`), so dark-preference users see a light flash on load. `next-themes` is installed but unused.

### 1.6 Icon consistency

Two icon systems are interleaved:

- **Material Symbols** (157 uses in 29 files, including the whole AdminLayout sidebar and header, e.g. `AdminLayout.tsx:915`).
- **lucide-react** (178 files, including SettingsLayout's tab icons at `SettingsLayout.tsx:19-25`).

The settings header renders a Material `arrow_back` (`AdminLayout.tsx:475`) next to lucide `User` and `Building` icons at `strokeWidth={1.5}`. Stroke weight, optical size and corner style differ inside one 56px header row. Billing and Payments share the same `CreditCard` icon (`SettingsLayout.tsx:21, 25`). Emoji act as a third icon set: `⏱️ ⚡ 💰` in the hero pill (`index.tsx:150`), `🚨 ⚠️` in triage badges (`service-desk.tsx:2546, 2553, 2585`), `⚠` in onboarding (`onboarding/index.tsx:1470`), `✓` in staff channel status (`VisitNotificationControlCard.tsx:77`).

### 1.7 Empty, loading and error states

- **Loading:** `Loader2` ×290 and `animate-spin` ×261, against skeletons in **2 files** (`Skeleton|skeleton` 4 matches). The queue list does have a skeleton (`queues/index.tsx` loading block), but most surfaces flash a centred spinner. `/dashboard` itself renders `null` while redirecting (`dashboard/index.tsx:5-27`), and `/dashboard/settings` shows a spinner while it redirects to Personal (`settings/index.tsx:8-17`).
- **Empty states:** each is bespoke. The queue empty state (`queues/index.tsx:144-161`) is reasonable copy-wise, but its icon tile (`w-16 h-16 … rounded-full`) differs from the My Desk empty state (`CurrentTicketWidget.tsx:152-160`, `w-12 h-12`), and neither shares a component.
- **Errors:** inline red boxes with five different recipes. Examples: `bg-red-50 … p-3 rounded-lg` (`ServiceStep`), `bg-red-50 dark:bg-red-950/30 p-4 rounded-xl border` (`booking/[[...slug]].tsx:2410-2414`), `bg-red-500/10 border border-red-500/20 text-red-500` (`AdminLayout.tsx:1089`). People's refund uses `window.confirm` (`people/index.tsx:2379`), a browser-native dialog inside a premium product.

### 1.8 "AI-generated SaaS" fingerprint (quantified)

| Effect | Occurrences | Files | Worst offenders |
|---|---:|---:|---|
| Gradients (`bg-gradient-to-*`, `bg-linear-to-*`, `linear-/radial-gradient`) | 143 | ~55 | `settings/billing.tsx` 7, `index.tsx` 4, `customer/status` 6, `tv` 6 |
| `backdrop-blur-*` | 163 | 92 | `settings/billing.tsx` 13, `confirmation` 8, `public/display` 6, `MatrixCalendar` 6 |
| Large filter blurs (`blur-[100-150px]`, `blur-3xl`) | ~71 | ~35 | `index.tsx` 14 orbs (`:214-215, 352-353, 402-403, 424-425, 474-475`), `onboarding` 3 pulsing orbs (`:1397-1399`) |
| Glow shadows (`shadow-[0_0_…]`, coloured shadows) | 125 | ~45 | `settings/billing.tsx` 13, `index.tsx` 9, `pricing` 9 |
| `rounded-2xl` / `rounded-3xl` / large arbitrary radii | 582 / 139 / 69 | 137 / 49 / 33 | `customer/status` 29+6, `confirmation` 28+14 |
| `animate-pulse` | 120 | 58 | "Active Station" (`my-desk.tsx:86`), ESI badges (`service-desk.tsx:2545-2552`), IN_SERVICE chip (`customer/status/[id].tsx:687`) |
| Emoji in UI strings | 186 | 52 | hero, triage, toasts |
| Sparkles icon | 101 | 42 | "AI Fast-Track" (`onboarding/index.tsx:1513-1524`), "No Gateway Account Needed" badge (`settings/payments.tsx:385`) |

That is roughly **1,350 decorative-effect occurrences in 92,347 TSX lines, about 14.6 per 1,000 lines**. A Linear- or Stripe-calibre codebase would sit below 1. The global stylesheet ships `.glass-ui` (`globals.css:320`), `.gradient-text` (`:336`), `.glow-text` (`:352`), `.noise-overlay` (`:343`), `.iso-card` 3D tilt (`:309-318`), `animate-blob` and `aurora` keyframes (`:163-168`), which together make up the standard template kit. The sidebar trial card loads a **remote decorative texture** from a third-party pattern site (`AdminLayout.tsx:946`), and the marketing hero uses **randomised stock avatars** under "Trusted by 500+ modern venues" (`index.tsx:196-201`).

### 1.9 What makes pages feel cluttered, generic or inconsistent

1. **Everything is emphasised.** One waiting card (`service-desk.tsx:2500-2730`) carries a 1px coloured accent bar with a glow (`:2520`), a filled position chip, a name, up to four status chips (ESI, WhatsApp failed, Paid/Due/Counter), a ticket chip, a waiting pill with up to four concatenated facts, an Overdue or Delayed badge, a "People before them" row, and an action. That is **11+ visual signals per row**. Linear's issue row has about 5.
2. **Chrome competes with content.** The header carries a brand-blue title, a bordered "View Live Portal ↗" button, a WhatsApp indicator, a solid-blue location button and a gradient avatar (`AdminLayout.tsx:516-726`). The sidebar's middle area stacks a promo card (gradient trial card, setup card, or plan card) **inside the nav scroll region** (`:922-1052`).
3. **There is no quiet surface.** Even settings pages animate in (`SettingsLayout.tsx:79-90`, `y: 12`, 250ms per tab) and glow (billing).
4. **There are four dialects with no unifying grammar** (see §0), so moving between surfaces feels like moving between products.

---

## 2. Information Architecture, Navigation & Site Structure

### 2.1 Sidebar: actual nav items (`AdminLayout.tsx:248-279, 352-359`)

| Role | Items, in order |
|---|---|
| OWNER / ADMIN / SUPER_ADMIN (`:248-256`) | `{industry.navLabel}` (service desk), **Quick Check-In**, **Analytics**, **Queues**, **Journeys**, **Schedule**, **Customers & History**, **WhatsApp Inbox** |
| Other non-STAFF roles (`:257-266`) | `{industry.navLabel}`, Quick Check-In, WhatsApp Inbox, Schedule, Journeys, Queues, Customers & History, Analytics (**different order**) |
| STAFF (`:352-354`) | My Desk |
| Bottom (`:276-279`, `:357-358`) | Super Admin (conditional), Settings → `/dashboard/settings/workspace`; for STAFF, Personal Settings |

**Problems:**

- **Role-dependent ordering.** The same eight items appear in two different orders, so muscle memory and training material break across roles.
- **No Home or Overview.** `/dashboard` is a client redirect that renders `null` (`dashboard/index.tsx:5-27`). An owner of a 12-branch enterprise has no cross-location landing page.
- **Overlapping objects.** "Queues" are auto-generated from Services (`queues/index.tsx:161`: "No queues have been auto-generated yet. Create a service…"), yet Queues is top-level while Services is buried at Settings → Operations → Services. Journeys (flows) are top-level while their payment configuration lives inside the canvas (`journeys/[id].tsx:1147-1170, 1249-1560`). "Quick Check-In" shares `pageId: 'service-desk'` with the desk (`:249-250`) and is really an action, not a destination.
- **Channel-named nav.** "WhatsApp Inbox" (`:256`) names a channel, not a job, even though SES email is a first-class channel.
- **Labels mix nouns and phrases:** "Schedule" (calendar), "Customers & History", "Quick Check-In".
- **Collapsed sidebar** keeps 44px icon targets (`:906`) but shows labels only as `title` tooltips.

### 2.2 Settings tabs

Header tabs (`SettingsLayout.tsx:18-26`): **Personal · Workspace · Billing · Team & Staff · Operations · Integrations · Payments**. They render as a second header row (`AdminLayout.tsx:489-512`), which grows the fixed header to 108px (`:1086`, `pt-[108px]`). Each page then adds **another** tab row:

| Page | Sub-tabs | Issues |
|---|---|---|
| Workspace (`settings/workspace.tsx:17-53`) | Identity · Customer View · **Info** | "Info" renders **QR codes** (`:53`), so the label hides the content. Tab state is not in the URL. |
| Operations (`settings/operations.tsx:32-72`) | Locations · Services · Resources | URL-synced (good). A legacy redirect sends `?tab=providers` to Team (`:16-20`), a sign of past IA churn. |
| Integrations (`settings/integrations.tsx:17-25`) | Channels & Providers · Communication Matrix · Omnichannel Templates · Delivery Intelligence & Logs · AI Announcements · Webhooks · Google | 7 tabs styled `text-xs font-bold` (`:58`), while Workspace and Operations use `text-sm font-medium`. The page title reads "Integrations & Communications" and the subtitle exposes "lifecycle matrix routing, cost waterfall guardrails" (`:89-92`), which is internal jargon. |
| Team (`settings/team.tsx:13-16`) | Team Members · Staff View Builder · Roles & Permissions · Security & Access | Security sits under Team. A separate `settings/staff-view.tsx` route also exists, a duplicate entry. |
| SLA (`settings/sla.tsx`) | (none) | **Orphaned:** a full page with no nav link anywhere. |

Entry points are inconsistent: the sidebar's Settings link opens Workspace (`AdminLayout.tsx:278`), `/dashboard/settings` redirects to **Personal** (`settings/index.tsx:9`), and the profile menu offers both (`AdminLayout.tsx:781-818`). Click depth to edit notification rules is **Settings → Integrations → Communication Matrix → an 18-row × 5-checkbox grid** (`CommunicationMatrixTab.tsx:380-445`): three navigation levels and about 90 toggles shown at once, each row labelled with internal IDs (`OP_13`).

### 2.3 Simple vs Advanced mode

There is **no global Simple/Advanced mode in `AdminLayout.tsx`**. A repo-wide search finds only two local toggles: `ServiceModal.tsx:18, 317-330` and the journey step editor (`journeys/[id].tsx:613, 1717-1744`). Both are segmented controls styled `bg-gray-100/50 … text-xs font-bold` (gray neutral, unlike the app's zinc). Progressive disclosure is therefore per-form, not per-tenant. A solo barber sees the same Queues, Journeys, Analytics, Resources, SLA and Roles surface as a 20-branch bank.

### 2.4 Workspace and location switcher

- The **location switcher** (`AdminLayout.tsx:675-716`) is a 110px-truncated (`max-w-[110px]`) solid primary button in the top-right, hidden below `sm` (`hidden sm:block`, `:675`). **Mobile users cannot switch location.** The menu has no search, no grouping by region and no counts. "All Locations" exists for executives (`:688-695`), but no page offers an all-locations comparison view.
- The **workspace (tenant) switcher** exists only for super-admins, as an indigo pill (`:622-673`). Multi-tenant franchise owners (one person, several workspaces) have no switcher.
- Linear and Attio put the workspace switcher at the **top of the sidebar** and scope everything beneath it. Qmova splits scope across the sidebar logo, the header location button, a per-page location filter in Inbox (`inbox.tsx:616-640`), and a location chip in the service desk.

### 2.5 Marketing → Register → Onboarding → Dashboard flow

| # | Gate | Evidence |
|---|---|---|
| 1 | Home hero, CTA "Start 14-Day Free Trial". **No mobile nav:** links and Sign In/Up are `hidden md:flex` with no hamburger. | `index.tsx:98, 106`; `grep mobileMenu` returns 0 for `index.tsx`, `pricing/index.tsx` and `features/index.tsx` |
| 2 | Register: 4 fields (name, email, password, confirm) | `register.tsx:237-298` |
| 3 | Register: 6-digit email OTP | `register.tsx:353-368` |
| 4 | Onboarding 0: Create vs Join choice | `onboarding/index.tsx:1421-1442` |
| 5 | Onboarding 1: name, company, phone, **full IANA timezone list** (about 400 options) | `:1445-1499`, `:1489` |
| 6 | Onboarding 2: multi-location builder plus "AI Fast-Track" | `:1503-1611` |
| 7 | Onboarding 3: **Choose your plan (before any value is seen)** | `:1612-1690` |
| 8 | Onboarding 5: provisioning / checkout | `:1691-1741` |
| 9 | Onboarding 6: third-party calendar/business-profile connect | `:1742-1794` |
| 10 | Onboarding 7: Connect WhatsApp | `:1795-1870` |
| 11 | Onboarding 8: "You're all set!" plus **500-piece confetti** | `:1402, 1871-1892` |
| 12 | `/dashboard` blank redirect → service desk | `dashboard/index.tsx` |
| 13 | Modal 1: Welcome | `AdminLayout.tsx:421-430` |
| 14 | Modal 2: Plan Welcome | `:433-435` |
| 15 | Modal 3: Legal policies, **scroll-gated checkbox** | `:438-440, 1186-1337` |
| 16 | Dashboard tour (3 steps) | `:445`, `DashboardTour.tsx` |
| (+) | QueueMigrationModal if unlinked queues exist; sidebar Setup Guide card with 8 tasks | `AdminLayout.tsx:1103-1114, 922-934`; `setup-guide.tsx:43-110` |

That is **about 16 gates before the first operable screen**. Cal.com reaches a working booking link in about 4. Further problems in this flow:

- Legal acceptance comes *after* account creation and onboarding, and its "summary" is boilerplate that contradicts a B2B SaaS: "Permission is granted to temporarily use the materials … for **personal, non-commercial transitory viewing only**" (`AdminLayout.tsx:1265`) and "subscribe to our newsletter, respond to a survey" (`:1281`).
- The policy checkbox is a hidden `<input type="checkbox" className="hidden">` with a `div` drawn in its place (`:1299-1308`), which is not keyboard accessible.
- `OnboardingChecklist.tsx` is **orphaned** (no importer) and tells users to "Create your first queue" before "Add a service" (`:39-53`), contradicting the auto-generation model.
- The tour says "Click here to create a new queue" (`DashboardTour.tsx:19-21`), but the Queues page has no create button (`queues/index.tsx:108-120` offers only "Print QR").

### 2.6 Target Enterprise Site Map & Navigation Architecture

**Shell principles:**
- Workspace and location scope sit at the **top of the sidebar**, as a single "Scope" control.
- The sidebar is grouped, with an operations-first top group.
- ⌘K is the universal accelerator for routes, entities and actions.
- One settings shell uses **left vertical grouped navigation** and no nested tab rows.
- Progressive disclosure is driven by a **tenant complexity profile** (Solo / Team / Multi-site / Enterprise), derived automatically from location and staff counts and overridable by the owner.

```
┌ Scope switcher  [Workspace ▾]  [Location: All ▾]          (sidebar top; searchable; grouped by region)
│
├ OPERATE
│   Today              /app/today            (Live floor: lanes = queues per service; replaces Service Desk + Queues list)
│   Calendar           /app/calendar         (day/week/month, resources as columns; replaces Schedule)
│   My Desk            /app/desk             (STAFF default; also available to managers)
│   Inbox              /app/inbox            (all channels: WhatsApp + Email; channel is a filter, not the name)
│
├ CUSTOMERS
│   Customers          /app/customers        (CRM list → profile with Visits, Payments, Messages, Forms tabs)
│   Payments           /app/payments         (ledger, refunds workflow, pay links; moved out of "Customers & History")
│   Reviews            /app/reviews          (Team+ profile only)
│
├ INSIGHTS
│   Overview           /app/overview         (Multi-site+: cross-location KPIs; Solo: hidden, KPIs live on Today)
│   Reports            /app/reports          (current Analytics)
│
├ BUILD  (collapsed group for Solo)
│   Services & Pricing /app/services         (services own their queue + journey; queues are not a separate object)
│   Journeys           /app/journeys         (flow canvas)
│   Booking Page       /app/booking-page     (theme, questions, preview; live phone-frame preview)
│   Displays & Kiosks  /app/displays         (TV, kiosk, check-in QR; launch + pair devices)
│
└ Settings  ⚙        /settings/*            (bottom; opens settings shell)
```

**Settings (left nav, grouped):**

| Group | Pages | Visible for |
|---|---|---|
| Account | Profile, Notifications, Security (MFA) | All |
| Organization | General & Branding, Locations, Hours & Holidays (incl. block-offs), Team, Roles & Permissions (Team+), Audit Log (Multi-site+) | Admin |
| Operations | Resources & Rooms (Team+), SLA & Wait Targets (Multi-site+), Booking Rules (lead time, cancellation window), Intake Questions | Admin |
| Messaging | Channels (WhatsApp, Email, Web Push), Templates, Notification Rules (plain-language rules, not a cost matrix), Delivery Log | Admin |
| Payments | Providers (Paystack, Ozow, Stripe), Tax, Invoices, **Refund handling** (case-by-case support routing copy) | Owner |
| Plan & Billing | Plan, Invoices, Usage | Owner |
| Developers | Webhooks, API Keys, Connected Apps (Enterprise) | Owner |

**Progressive disclosure rules:**
- **Solo (1 location, ≤3 staff):** no scope switcher, BUILD collapsed to "Services & Booking Page", no Roles, SLA, Resources, Audit or Overview. Today shows KPIs inline.
- **Team:** adds Roles, Resources and Reviews.
- **Multi-site (≥2 locations):** adds the scope switcher, Overview, SLA and location-level permissions.
- **Enterprise:** adds location groups and regions, Audit Log, SSO, Developers, and data-residency notes.
- **Nothing is deleted between tiers. Features appear as complexity grows**, and ⌘K always finds hidden items with a "Enable in Settings" affordance.

**Funnel target (≤6 gates):** Register (email plus third-party sign-in, terms checkbox inline) → Business basics (name, country (which sets currency, phone and date locale), one location) → Pick a template (vertical plus first 3 services) → **Live booking page preview with "Copy link"** → Today (empty-state coach marks) → plan selection deferred to day 10 of the trial, or to the first paid feature.

---

## 3. Page-by-Page UX Audit (Tenant)

Cognitive load (CL) is rated 1–5, where 5 means overwhelming. Click depth is counted from the sidebar.

### 3.1 Landing & Pricing

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| No mobile nav at all (`index.tsx:98-121`, `hidden md:flex`). The hero pill uses emoji (`:150`). The headline "Smart Queue Management. Empty your waiting room in minutes." (`:155-158`) positions Qmova as a *queue tool*, which undersells the wedge (custom booking plus walk-in flow, SMB to enterprise). 14 blur orbs, gradient text (`:157`), random stock avatars with an unverified "500+ venues" claim (`:196-201`), and named competitor comparisons in FAQ copy (`:44, :568`). Pricing toggles **ZAR or USD only** (`pricing/index.tsx:78, 237, 244`); IN and GB are absent. Pricing, features and home each re-implement the nav instead of using `MarketingLayout` (13 other pages do). CL 3. | Benefit claims ("3 minutes", "80% lower cost", "zero hardware") are repeated 4–5 times (`:150, :171-185, :254-277`) while product truth (an actual UI screenshot of the desk or booking flow) is shown only as tilted marketing renders with `drop-shadow-[0_0_50px…]`. There is no logo wall of real customers, no security or compliance page link in the hero, and no enterprise path above the fold. | A light, calm, Stripe-style page: an H1 naming the wedge ("Online booking and walk-ins, one flow"), a real product screenshot in a 1px-bordered frame, three proof points, and a vertical switcher (clinic, salon, branch). Pricing has a country selector (ZA, US, IN, GB, Global) driving currency and payment rails, a feature matrix and an Enterprise "Talk to sales" column. Shared `MarketingLayout` with a mobile sheet nav. |

### 3.2 Register / Onboarding

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| About 16 gates (§2.5). Plan choice before value (`onboarding/index.tsx:1612`). Glass card `bg-white/70 backdrop-blur-3xl rounded-[2.5rem]` (`:1406`) over three pulsing blur orbs (`:1397-1399`). H1 size tokens are undefined (`:1424`). Hard-coded hexes `#0284C7` and `#7C3AED` (`:1427-1436`) are off-palette. The phone placeholder is ZA-formatted "71 234 5678" for every country (`:1483`). The timezone field is a raw IANA list (`:1489`) instead of being derived from country. Primary buttons switch to `bg-zinc-950` (`:1495`), a third primary style. CL 4. | Too many concerns are front-loaded: locations, services, AI blueprint, plan, external integrations and WhatsApp all come before the user sees their booking page. Post-onboarding modals then repeat "welcome" twice and add legal acceptance. | A 3-step, full-width (not card) flow with a persistent right-side **live preview** of the tenant booking page that updates as they type, Cal.com-style. Country drives currency, phone format, date locale and payment provider defaults. Integrations become post-activation checklist items on Today. Terms acceptance is an inline checkbox at register. No confetti. |

### 3.3 Daily Workbench: Service Desk (`service-desk.tsx`, 4,782 lines)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| A three-column shell (`:1743`; pipeline `w-64…xl:w-80` `:1762`; pool `flex-1` `:2209`; detail `md:w-80 lg:w-96 xl:w-[420px]` `:3116`). The **detail panel is `hidden md:flex`** (`:3116`) and there is no mobile drawer alternative, so a phone user can see the queue but not the visit detail. Pending approvals render as a **stacked-card fan** with transform, scale and opacity per index (`:1785-1799`). Only the top card is actionable and the rest are `pointerEvents: none`, so the backlog is hidden. ESI triage badges pulse with emoji (`:2543-2575`). Cards carry 11+ signals (§1.9). The detail panel stacks **15+ sections** in one scroll: identity, delivery and resend, payment gate, overdue alert, schedule, wait and finish, service, collection, order items, stage timer, actions, provider, notes, form responses, payment builder, structured payments, and a resizable WhatsApp chat (`:3118-4248`). CL 5. | Primary actions (Start, Complete, Call next) sit around section 6 (`:3642`) beneath informational blocks, so they move vertically as content above them changes. Waiting facts are concatenated prose (`:2665-2676`) rather than columns, so they cannot be scanned. Paid, Due and Counter are colour chips with no consistent position. "Currently Serving" uses Geist-Mono caps (`:1856`) while the "Pending" header uses `text-outline` caps (`:1781`), two label recipes within 80 lines. | **Today: a split-pane workbench.** Left: lanes (per service or queue) with live counts and an SLA dot, 260px. Centre: a **dense table** with fixed columns (Pos `tabular`, Ticket `mono`, Customer, Service, Waited `tabular`, ETA, Pay state icon, Flags) in 40px rows; one accent per row maximum. Right: a **master-detail sheet** (420px; full-screen route under 1024px) with a **sticky action footer** (Call / Start / Complete / More ▾), header facts in a 2×3 key-value grid, and collapsible sections (Payment, Order, Notes, Form, Messages). Approvals become a badge-counted inbox list, not a fan. Keyboard: J/K to move, Enter to open, C to call, S to start, X to complete. |

### 3.4 Daily Workbench: My Desk (`my-desk.tsx`, `components/my-desk/*`)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| A comparatively calm widget grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 … auto-rows-[minmax(320px,auto)]`, `my-desk.tsx:136`). The header carries a pulsing "Active Station" pill (`:85-86`) and an indigo icon tile (`:79`), and shows the raw role enum in mono (`({user.role})`). The CurrentTicket widget uses **four different button colours** for its actions: emerald, indigo, amber and indigo again (`CurrentTicketWidget.tsx:239-268`). The ticket number is `text-2xl font-black` (`:179`), which falls back to 700. "Refresh Desk" is a manual button on a socket-driven app. CL 2. | The 320px minimum row height forces whitespace in small widgets. Widget chrome (`p-6 bg-white rounded-xl shadow-sm border`) is repeated inline in each widget instead of a shared `Panel`. | Keep the widget concept. Standardise a `Panel` primitive (header, body, footer, with consistent 16px padding) and use one primary action colour (brand) plus neutral secondaries. Show the ticket in `TicketNumber` (mono, tabular, 32/36). Replace the pulse with a static status dot. Drop the manual refresh in favour of a "Live" connection indicator. |

### 3.5 Appointments / Calendar (`appointments/index.tsx`, `MatrixCalendar.tsx`)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| Day, week and month toggle (`appointments/index.tsx:20, 334-341`). The date label is hard-coded `'en-US'` (`:254`). The calendar uses `backdrop-blur-sm` on sticky headers (`MatrixCalendar.tsx:863, 869`), a gradient "now" line with a glow dot (`:908-911`), and **four distinct hatched `repeating-linear-gradient` patterns** for closed, blocked and buffer states (`:387, 416, 1084, 1103, 1125, 1152`). 21 sub-12px text instances. Clicking an item opens the separate `VisitDrawer` (`appointments/index.tsx:681-683`), which is **a different visit-detail implementation** from the service desk's inline panel. CL 3. | The legend for the hatch patterns relies on colour plus texture with `text-[10px]` labels (`:1106, 1128`). The day view fetches a different data model from week and month (`:87-109`), which risks visual disagreement between views. | A Cal.com / Square Appointments-style resource calendar: columns are staff or rooms, 15-minute grid, one neutral hatch for unavailable time, a brand-tinted block for booked time, and a 2px solid now-line with no glow. A shared **VisitSheet** is used by Calendar, Today and Inbox. Locale-aware dates come from the tenant country. |

### 3.6 Queues (`queues/index.tsx`, `queues/[id]`)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| Visually one of the calmest pages: a divided list in a `rounded-2xl` card (`:126-206`). It is conceptually redundant, though: queues are auto-generated from services (`:161`). The only header action is "Print QR" (`:108-120`). The per-row action is "Manage" with a settings icon (`:198-202`), so a top-level nav item leads to a settings list. CL 2. | The row reports "N linked services" and "N active tokens" but no live wait, SLA state or served-today count, so it carries no operational value at a glance. | Remove Queues as a top-level item. Queue configuration lives on the Service detail (Build → Services). Live queue state lives as lanes on Today. Bulk QR printing moves to Displays & Kiosks. |

### 3.7 Journeys Builder (`journeys/index.tsx`, `journeys/[id].tsx`, 3,256 lines)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| An xyflow canvas with a 420px side panel (`:1581-1600`). The canvas sub-header holds Fit View, a Summary dropdown, and a **payment-timing quick toggle** (`:1115-1170`), plus a collapsible payment settings panel with three rows of conditional options (`:1249-1560`). The step editor's **Advanced** mode reveals seven more sections: Location, Staff Instructions, Outcomes, Multi-Channel Notifications & Waterfall Policy, Collection entitlement, Order/Menu items manager, and Scheduling (`:1991-2955`). 59 sub-12px text instances. A custom "sleek slider track" replaces native scrolling (`:383-392`). CL 5. | Payment policy, notification policy and catalog management (order items) are all *journey-step* properties here and *also* settings elsewhere (Payments, Integrations → Matrix). There are multiple sources of truth for the same rule, and the canvas is not where an owner expects to manage a menu. | The canvas shows only flow (steps, transitions, conditions). The step inspector has tabs (Basics · Customer · Staff · Rules) with ≤8 fields each. Payment and notification rules **reference** central policies ("Uses: Default deposit policy ▾") instead of re-implementing them. Catalog items move to Build → Services & Pricing. Template gallery on the empty state. |

### 3.8 Inbox (`inbox.tsx`, 1,525 lines)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| A reasonable three-pane layout: list `md:w-80 lg:w-96` (`:602`), thread (`:934`), and an inspector toggle (`:1063`). A per-page location filter dropdown (`:616-640`) duplicates the global switcher. The thread header crowds a history sync, a bot/human toggle, call, profile and inspector into one row (`:1004-1063`). The 24-hour WhatsApp window banner is amber and persistent (`:1068-1072`). The nav calls it "WhatsApp Inbox" despite email being supported. Visit detail uses `VisitDrawer` (`:1518`). CL 3. | Avatar colours are hashed from name (`:856, 961`), which adds a rainbow to a list that should be neutral. 25 sub-12px instances. | An Attio / Front-style inbox: list with channel icon, unread dot and SLA timer; thread with a composer that shows channel and template picker; right inspector with customer, current visit and quick actions. The 24-hour window becomes a composer-level state ("Template required"). Rename to **Inbox**. |

### 3.9 People / CRM (`people/index.tsx`, 2,421 lines)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| A segmented control mixes four unrelated objects: **Timeline · Reviews & Ratings · Unique Visitors · Payments** (`:715-800`). Payments (revenue KPIs, ledger, invoice download, **one-click Refund via `window.confirm`**, `:2364-2387`) lives under "Customers & History". CL 4. | A finance ledger, a review moderation queue and a customer directory share one header, filter bar and table frame. Users must learn which filters apply to which mode. Status options use an arrow glyph (`↩ Refunded`, `:1456`). | Split into **Customers** (directory → profile with Visits, Payments, Messages, Forms tabs), **Payments** (ledger, refunds as a reviewed workflow with reason, amount and audit trail, aligned with the case-by-case policy), and **Reviews**. Use a shared DataTable with saved views, column chooser and CSV export. |

### 3.10 Analytics (`analytics.tsx`)

| Current UX Failure | Content Distribution Critique | Enterprise-Grade Target Layout |
|---|---|---|
| Six KPI tiles `grid-cols-2 md:grid-cols-3 xl:grid-cols-6` in `font-mono text-3xl font-bold` (`:329-381`), an area chart (`:420`), a peak-hours heatmap, an operator leaderboard, reviews and service performance. This is a decent base. The KPI label style (`text-xs uppercase tracking-wider font-semibold`) is fine. Tiles animate in with framer variants. The "Total Visits" badge is purple (`:331`). The page has no location comparison. CL 2–3. | It sits as an equal sibling of operational pages; for Solo users this is noise, for enterprise it is too shallow (no per-location breakdown, no SLA attainment, no drill-down). | Reports with tabs (Overview · Flow & Wait · Staff · Revenue · Feedback), a global date and location scope, comparison mode (location vs location, period vs period), and KPI tiles using `Stat` (tabular, delta vs prior period, sparkline). |

### 3.11 Settings: Workspace, Operations, Integrations, Payments, Team, Billing

| Surface | Current UX Failure | Content Distribution Critique | Enterprise Target |
|---|---|---|---|
| Shell | Two stacked tab rows plus page H1 plus a page-level tab row means **three navigation tiers** before content (`AdminLayout.tsx:464-512`, `SettingsLayout.tsx:66-77`, page tabs). A 250ms slide animation plays on each tab change (`SettingsLayout.tsx:79-90`). | Settings pages are wide and unbounded (`w-full mx-auto px-4…`), so forms stretch across 1,400px. | Left grouped nav (220px), content `max-w-[720px]`, section cards with title, description and fields, a **sticky Save bar** on dirty state, and no animation. |
| Workspace | "Info" tab = QR codes (`settings/workspace.tsx:38-53`). | Identity and Customer View are split although both are "branding". | Org → General & Branding (with live booking-page preview). QR moves to Displays. |
| Operations | URL-synced tabs (good); Locations/Services/Resources editors are large in-page editors (`LocationInPageEditor.tsx` 865 lines, `ServiceInPageEditor.tsx` 1,502 lines). The service editor asks for "Escalation WhatsApp / SMS Numbers" (`ServiceInPageEditor.tsx:1244`). | Services, the most-edited object, is three clicks deep (Settings → Operations → Services). | Services is promoted to Build → Services & Pricing with a list → detail sheet. |
| Integrations | 7 tabs. The Communication Matrix exposes **per-message unit costs in USD** to tenants ("Email SES ($0.0001)", "WhatsApp ($0.0095)", "Fallback SMS ($0.035)", `CommunicationMatrixTab.tsx:380-391`) and internal event IDs (`OP_13`, `:131`). | This is engineering configuration surfaced as product UI. | Messaging → Notification Rules as plain-language rows ("When a customer is 2 positions away → WhatsApp, then Web Push"); costs shown only on the Usage page in the tenant currency. |
| Payments | Gradient hero card (`settings/payments.tsx:215`); "No Gateway Account Needed" Sparkles badge (`:385`); an "Escrow & Fallback" label (`:280`). Ozow, which pricing advertises for ZA (`pricing/index.tsx:237`), has **no mention** in tenant payment settings (Paystack 18, Stripe 27, Ozow 0 matches). | Copy promises settlement mechanics ("deposited directly … daily", `:387`). | Payments → Providers as a list of cards (Paystack, Ozow, Stripe) with connection state, settlement currency and test or live badge. Tax, Invoices and Refund handling are separate pages. |
| Team | Security & Access sits under Team (`settings/team.tsx:16`). | Mixes people management and auth policy. | Org → Team; Account → Security (personal MFA); Org → Security policies (Enterprise). |
| Billing | The most decorated page in the app: 23 blurs, 13 glows, 16 large radii, a Crown icon with an amber drop-shadow (`settings/billing.tsx:348, 464-465, 482, 593, 608`). | Billing should be the most sober page; here it reads like an upsell landing page. | A Stripe Billing-style page: current plan row, usage meters, invoice table, payment method, cancel and downgrade link, in plain neutral surfaces. |

---

## 4. Page-by-Page UX Audit (Customer & Display)

### 4.1 Online Booking Wizard (`_tenant/[subdomain]/booking/[[...slug]].tsx`, 2,597 lines; `components/booking/*`)

**Step map** (from `goToStep` / `setStep` and the render branches):

1. Location (`:1095-1105`, skipped if direct)
2. Services (`:1107-1137`)
3. Per-service details: date, slot and intake form, repeated per selected service (`:1138-1845`)
4. Contact, step 3.5 (`:1848-1882`)
5. Review, step 4 (`:1884+`)
6. Payment, step 4.5, if paid (`:2223+`)
7. OTP, step 5 (`:2377-2430`)
8. "Boarding Passes", step 6 (`:2433+`)

**Steps to book** (single location, one paid service): **6 screens plus OTP, about 12–14 taps or fields** (select service, Continue, pick date, pick slot, intake fields, Continue, name, phone or email, Continue, Confirm, pay, 6-digit code). Cal.com takes 3 screens and about 5 interactions (slot → details → confirm), with verification by email link after booking.

| Dimension | Finding | Evidence |
|---|---|---|
| Progress | No global stepper. Step 3 shows "Step {i} of {N}", meaning *service i of N selected*, which reads as the wizard total. | `:1141` |
| Thumb zone | **No sticky bottom CTA anywhere** in customer flows (grep for `sticky bottom-0` / `fixed bottom-0` returns 0). Primary buttons sit at the end of long forms (`ServiceStep` `w-full py-4` at form end). The back control is a tiny text arrow `←` in the top-left corner (`:1015-1024`), the hardest reach zone on a phone. | `ServiceStep.tsx` submit; `[[...slug]].tsx:1015-1024` |
| Merchant branding | Good: tenant logo or initials plus name in the header (`:1027-1048`) and `primaryColor` driving accents. Bad: the default brand is indigo `#4f46e5` (`:516`), not neutral. When branding is disabled, the platform logo appears (`:1028-1032`). Inline `<style>` re-skins the phone input and date picker per render (`:979-1009`). | — |
| Trust cues | Payment step: fake text-chip card logos "VISA / MC / DISCOVER / AMEX" (`PaymentStep.tsx:600-611`), "PCI-DSS Level 1 Compliant", "256-Bit Encrypted", "Refundable Terms" (`:615-626`), and two **guarantee boxes promising escrow and automatic refunds** (`:268-276, 514-527`). The first is a policy contradiction; the others are unverifiable claims that erode credibility with enterprise buyers. | cited |
| Currency and phone | The phone uses `react-phone-number-input` with `defaultCountry` (`ContactStep.tsx`, good). Currency symbols return `'$'` for INR (`ServiceStep.tsx:15-22`, `:1146`). | cited |
| First impression | `bg-slate-50` page plus `gray-*` components plus a `rounded-3xl shadow-lg` boarding pass (`:2457`). The "Boarding Passes" metaphor is charming, but the heading is `text-xl` while the review heading is `text-2xl font-bold` (`:1887`), so heading sizes vary step to step. ContactStep mixes label recipes: `uppercase tracking-wider font-semibold` vs `font-medium` (`ContactStep.tsx` labels). | cited |
| Error state | `BookingErrorBoundary` offers "Pay at counter" recovery (`:1064-1088`), which is a good pattern. | cited |

**Target:** a single-column `max-w-[440px]` layout with a brand header (56px), a **3-dot stepper** (Service · Time · Details), a **sticky bottom action bar** with safe-area padding showing a price summary and CTA, slot chips in a 3-column grid with 44px touch targets, inline OTP only when the phone is new (or a magic link after booking), and one neutral trust line ("Payments processed by Paystack / Stripe. Refunds are handled by {merchant} per their policy.").

### 4.2 Checkout / Pay Links (`PaymentStep.tsx`, `_tenant/[subdomain]/pay/[paymentId].tsx`)

- **Pay link:** a raw `<img>` logo at `h-16` (`pay/[paymentId].tsx:79`), branding read from `tenant.uiConfig.primaryColor` (`:67`) while every other surface reads `tenant.branding.primaryColor`, so **two branding sources**. The amount is formatted `en-ZA` for every currency (`:110`). The success state is `text-3xl font-black` (`:97`).
- **PaymentStep:** about 1,076 lines with three provider variants. The guarantee box uses a gradient (`:515`), and the comment at `:514` cites a third-party consumer app as its style reference. That is the "copied UI" smell in code.
- **Target:** a Stripe Checkout-grade pay page with a merchant header, line items, a total in `MoneyText` (Intl with the customer locale), one provider element, a neutral footer, and a receipt email confirmation state.

### 4.3 Live Ticket Status Pass

There are **six** customer-facing ticket and status surfaces, each with its own design:

1. `customer/status/[id].tsx` (1,812 lines)
2. `customer/confirmation/[tokenId].tsx` (975)
3. `_tenant/[subdomain]/status/[tokenId].tsx` (702)
4. `_tenant/[subdomain]/booking/status.tsx` (1,007)
5. `public/ticket/[id].tsx` (221)
6. booking step 6 "Boarding Passes"

Findings on `customer/status/[id].tsx`:

- `maximum-scale=1` **disables pinch-zoom** (`:565`; also `confirmation:440`, `tv:529`), which is an accessibility regression.
- **Ignores tenant brand colour.** The ticket is always `text-indigo-600` (`:674`), the fallback avatar is an indigo-to-purple gradient (`:586`), and the order step hard-codes `primaryColor="#4f46e5"` (`:1223`).
- Shows raw enums: `{currentState?.replace('_', ' ')}` replaces only the first underscore and displays uppercase states (`:695`). The header chip uses `replace(/_/g,' ')` (`:608`), so the two are inconsistent.
- The serving state uses `animate-bounce` and a gradient with a 2px emerald border (`:715-725`). The scheduled state is purple (`:730`). The date format is `'en-US'` (`:741-747`).
- 66 sub-12px instances, e.g. `text-[10px] sm:text-[11px]` labels (`:671`).

`customer/confirmation/[tokenId].tsx` adds two 500px `blur-[150px]` orbs (`:444-445`), `backdrop-blur-xl` cards (`:543, 615, 649, 731, 772, 892, 904, 917`), glow icon tiles (`:524, 604, 720, 760, 879`) and `text-[9px]` meta (`:365, 397, 827, 893-912`).

**Target:** **one** `TicketPass` route (`/t/{ticket}`) whose hero is the ticket number (mono, tabular, 56/60), position and ETA (tabular, 32/36), and one status line in plain language. The brand bar uses the tenant colour, actions live in a sticky bottom bar (Directions · Add to calendar · Cancel), and there is no blur, glow or bounce. The other five routes redirect to it.

### 4.4 Dynamic Journey Steps (Form / Order / Pay / Collection)

- **Form** (`form/[token]/[stepId].tsx`, 286 lines): clean and plain (`gray-900`, `px-6 py-8 sm:p-10`, `:129-131`), but light-only (no dark classes in key blocks) and with **no tenant branding** in the snippets read. Success copy is "Thank You!" (`:105`) and error copy is "Oops!" (`:93`), a casual tone.
- **Order:** embedded in the status pass. The total is hard-coded "ZAR" (`customer/status/[id].tsx:1085, 1136`) and set in `text-[11px] font-mono` (`:1084`).
- **Pay:** reuses PaymentStep (inherits the guarantee copy).
- **Collection:** progress lives in the staff panel (`service-desk.tsx:3435-3478`); the customer-side view is UNVERIFIED.
- **Target:** a `JourneyStepShell` (brand header, step title, progress "Step 2 of 4 in your visit", content, sticky action) shared by Form, Order, Pay and Collection, with `MoneyText` everywhere.

### 4.5 Self-Serve Check-In (`_tenant/[subdomain]/checkin/index.tsx`)

- The flow is choose → find booking → enter code. It is functional and simple.
- The headings use `text-gray-900` (`:248, 280, 336`), the code field is `text-3xl font-bold tracking-[0.5em]` (`:348`), and the brand is applied via `${primaryColor}20` tints (`:232-233`).
- The page is **light-only**, and the back button is a `p-1` icon with a hit area of about 24px (`:228`).
- **Target:** reuse the customer shell, use a 44px minimum back target, and add a QR-scan-first option.

### 4.6 Kiosk (`kiosk/[tenantId].tsx`)

- A kiosk (typically a 15–32" portrait touchscreen) renders a **phone-sized card**: `max-w-lg … p-7 sm:p-8 rounded-3xl shadow-xl` (`:176`).
- Service choices are `p-3 … text-xs font-bold` buttons (`:216`), which are too small for public touch, and the input is `text-sm` (`py-3`).
- The keypad is decent (`text-2xl py-4`, about 64px keys), but the overall composition wastes about 70% of the screen.
- The confirmation ticket number is `text-5xl font-black font-mono` (`:136`).
- **Target:** a full-bleed 1080×1920 layout with 96px service tiles, 28px labels, an attract screen with the tenant logo, an inactivity reset, and a printed-or-WhatsApp ticket choice.

### 4.7 TV Display (`tv/[tenantId].tsx`, `public/display/[id].tsx`)

- **TV:** a dark composition with a `rounded-2xl … backdrop-blur-md` header (`:571`), amber spotlight glow (`:654-659`), and a `text-9xl font-black font-mono … drop-shadow-[0_0_30px…]` called number (`:721`). This is good emphasis, but the glow blooms on real TVs. Secondary text is `text-[10px]`, `text-[11px]` and `text-[9px]` (`:584, 641, 674, 781, 832, 840, 925, 997-998`), **illegible beyond about 1.5m**. A marquee ticker (`:534`) plus edge gradients (`:1030-1031`) add motion noise. Privacy masking exists (`:147-148`, good).
- **public/display:** shows the **full `customerName`** (`:233`) with no masking, which is a privacy risk on public screens. The ETA is computed as `~{waiting.length * 5}m` (`:207`), a fabricated estimate presented as data.
- **Target:** a 16:9 grid with three zones (Now Serving, large; Next Up list; Info and QR). Size with `clamp()` and a viewport-based scale (minimum 28px for any text at 1080p), use no blur or glow, show masked names by default, and source ETA from the same engine as the status pass.

---

## 5. Enterprise Design System Blueprint (Actionable Spec)

### 5.1 Font pairing and type scale

- **UI and data:** **Inter** (variable, `opsz`), self-hosted through the framework's font optimiser. Enable `font-feature-settings: "cv11","ss01"`, and use `"tnum"` on numeric utilities. Load weights **400, 500 and 600** (700 for display only).
- **Mono (tickets, IDs, codes):** **Geist Mono** 500/600, already in use, so continuity is preserved.
- **Marketing display (optional):** keep **Plus Jakarta Sans 600/700** for marketing H1/H2 *only*.
- Remove the Material Symbols font. Standardise on **lucide** at `size-4` (16) and `size-5` (20) with `strokeWidth=1.75`.

| Token | Size / Line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `text-caption` | 12 / 16 | 500 | 0 | meta, table secondary (the floor; nothing below 12px in app UI) |
| `text-body-sm` | 13 / 20 | 400 | 0 | dense tables, inspector fields |
| `text-body` | 14 / 20 | 400 | 0 | default app body |
| `text-body-lg` | 16 / 24 | 400 | 0 | customer-facing body (also prevents iOS input zoom) |
| `text-label` | 12 / 16 | 500 | 0.01em | form labels (sentence case, **not** uppercase) |
| `text-overline` | 11 / 16 | 600 | 0.06em | section eyebrows only, max one per panel |
| `text-title-sm` | 16 / 24 | 600 | -0.005em | panel titles |
| `text-title` | 18 / 28 | 600 | -0.01em | sheet and dialog titles |
| `text-h2` | 20 / 28 | 600 | -0.015em | page section |
| `text-h1` | 24 / 32 | 600 | -0.02em | page title (app) |
| `text-display` | 32 / 40 | 600 | -0.02em | customer hero |
| `text-marketing-1` | 56 / 60 (clamp 36→56) | 700 | -0.03em | marketing H1 |
| `num-sm` | 13 / 20 | 500 | 0, `tnum` | timers in rows |
| `num` | 14 / 20 | 500 | 0, `tnum` | money, counts |
| `num-lg` | 28 / 32 | 600 | -0.01em, `tnum` | KPI stat |
| `ticket` | Geist Mono 32 / 36 | 600 | 0.02em | ticket in app and pass |
| `ticket-xl` | Geist Mono clamp(64px, 10vw, 200px) / 1 | 600 | 0.02em | TV and kiosk called number |

Define these as `--text-*` with `--text-*--line-height` in `@theme` (not `inline`), so the existing `text-headline-*` usages can alias to them during migration.

### 5.2 Colour and surface tokens (light / dark)

Use **CSS variables in `:root` and `.dark`, referenced from a non-inline `@theme`**, so a single class flips the theme and per-component `dark:` utilities become unnecessary.

| Token | Light | Dark | Notes |
|---|---|---|---|
| `--bg-canvas` | `#FAFAFA` | `#0A0A0B` | app background |
| `--bg-surface` | `#FFFFFF` | `#111113` | cards, panels, sheets |
| `--bg-subtle` | `#F4F4F5` | `#18181B` | table header, hover, inputs |
| `--bg-muted` | `#E4E4E7` | `#27272A` | selected row, segmented track |
| `--border-default` | `#E4E4E7` | `#27272A` | **1px everywhere** |
| `--border-strong` | `#D4D4D8` | `#3F3F46` | inputs, focusable |
| `--fg-primary` | `#09090B` | `#FAFAFA` | |
| `--fg-secondary` | `#52525B` | `#A1A1AA` | |
| `--fg-tertiary` | `#71717A` | `#71717A` | meta, ≥12px only |
| `--accent` | `#0B63E5` | `#3B82F6` | product brand; about 5.3:1 on white (AA), replacing `#1571FF` (about 4.3:1) for text and CTA fills |
| `--accent-hover` | `#0A56C7` | `#60A5FA` | |
| `--accent-subtle` | `#EFF5FF` | `#0B1E3D` | selected nav, focus fill |
| `--focus-ring` | `0 0 0 2px var(--bg-surface), 0 0 0 4px #0B63E5` | same with dark surface | **visible focus on every interactive element** (today: 10 `focus-visible:` in the whole app) |
| `--success-fg / -bg / -border` | `#15803D / #F0FDF4 / #BBF7D0` | `#4ADE80 / #052E16 / #14532D` | paid, served, connected |
| `--warning-fg / -bg / -border` | `#B45309 / #FFFBEB / #FDE68A` | `#FBBF24 / #2A1A04 / #78350F` | due, delayed |
| `--danger-fg / -bg / -border` | `#B91C1C / #FEF2F2 / #FECACA` | `#F87171 / #2A0A0A / #7F1D1D` | overdue, failed, destructive |
| `--info-fg / -bg / -border` | `= accent` | `= accent` | scheduled, appointment (not purple) |
| `--brand-tenant` | runtime | runtime | **customer surfaces only**; with computed `--brand-tenant-fg` (white or black by WCAG contrast) |

**Elevation:** `--shadow-0: none`; `--shadow-1: 0 1px 2px rgb(0 0 0 / .05)` (cards, rarely); `--shadow-popover: 0 4px 16px -4px rgb(0 0 0 / .12), 0 0 0 1px var(--border-default)`; `--shadow-modal: 0 24px 48px -12px rgb(0 0 0 / .25)`. **Glow shadows are banned.**

**Radius:** `--radius-sm: 4px` (badges), `--radius-md: 6px` (inputs, buttons), `--radius-lg: 8px` (cards, popovers), `--radius-xl: 12px` (sheets, dialogs, customer cards). `rounded-full` is reserved for avatars, status dots and pills. Remove the `2xl`, `3xl` and `4xl` tokens.

**Effects policy:**
- `backdrop-blur` only on the modal scrim (≤4px).
- Gradients only on the marketing hero (one per page) and never in the app.
- `animate-pulse` only on skeletons.
- Live status uses a static dot plus text.
- Emoji are banned from UI strings.

**Lint guard:** an ESLint or Stylelint rule rejects `text-[<12px]`, `rounded-[`, `shadow-[0_0`, `blur-[`, raw hex values in className strings, and `dark:` on token-backed colours.

### 5.3 Layout shells

1. **AppShell:**
   - Sidebar 240px, or 56px collapsed. The top holds the Scope switcher (workspace and location, searchable).
   - Grouped nav per §2.6; bottom holds Settings, Help and the user menu.
   - Top bar 48px with breadcrumb, a page-level actions slot, a ⌘K trigger showing a `Kbd` hint, and a connection indicator.
   - No promo cards in nav. Plan state is a single 1-line banner above content when actionable.
2. **Workbench (split pane):** `grid-cols-[260px_minmax(0,1fr)_420px]`. Panes are resizable (persisted). The detail pane is a `Sheet` under 1280px and a full-screen route under 768px. A sticky action footer sits in the detail pane. Keyboard map documented in ⌘K.
3. **Command palette:**
   - cmdk with groups: Navigate (all routes), Customers (search), Tickets (by number), Actions (New walk-in, New appointment, Pause queue, Open TV display), Settings (deep links).
   - Today it lists **2 routes** (`GlobalCommandPalette.tsx:69-84`) and is undiscoverable. Separately, `GlobalSearchModal.tsx` exists unused.
4. **Master-detail drawer:** one `VisitSheet` (480px) and one `CustomerSheet` (560px), used by Today, Calendar, Inbox and Customers. This replaces the inline service-desk panel (about 1,600 lines) and the separate `VisitDrawer.tsx` (1,101 lines).
5. **Settings shell:** left nav 220px (grouped), content `max-w-[720px]`, `SettingsSection` (title, description, fields), a sticky `SaveBar` on dirty state, and danger-zone sections at the bottom.
6. **Customer shell:** `max-w-[440px]` column, 56px brand header, `Stepper`, content, a sticky `ActionBar` with `pb-[env(safe-area-inset-bottom)]`, and a footer with the merchant policy link. Never disable zoom.
7. **Display shells:** `TVLayout` (16:9, clamp-scaled, three zones) and `KioskLayout` (portrait, 96px touch tiles, attract and reset).

### 5.4 Component primitives standard

**Library basis:** keep **shadcn on Base UI**. `components.json` already sets `style: "base-nova"` and `@base-ui/react` is installed. Add **TanStack Table** (data grid), **React Hook Form plus Zod** (forms), **sonner** (toasts, already present), **cmdk** (present), **Recharts** (present; theme it through tokens) and **xyflow** (present; theme its nodes through tokens).

**Primitives (v2 package `@/ui`):**

| Category | Components |
|---|---|
| Actions | Button (primary, secondary, ghost, destructive, link; sizes sm 28, md 32, lg 40; customer lg 48), IconButton, ButtonGroup, SplitButton, Kbd |
| Inputs | Input, Textarea, NumberInput, MoneyInput (currency-aware), PhoneInput (country-aware wrapper), Select, Combobox, MultiSelect, DatePicker, TimeSlotPicker, Checkbox, Radio, Switch, SegmentedControl, OTPInput, FileUpload, ColorPicker (tenant brand, with contrast check) |
| Form | FormField (label, hint, error, required), FormSection, SaveBar |
| Navigation | Sidebar, NavItem, ScopeSwitcher, Breadcrumb, Tabs (underline; one style), Stepper, Pagination, CommandPalette |
| Overlays | Dialog, AlertDialog (replacing `window.confirm`), Sheet, Popover, DropdownMenu, ContextMenu, Tooltip, HoverCard |
| Data display | DataTable, KeyValueList, Stat (KPI with delta), Badge (neutral, info, success, warning, danger; one size), StatusDot, Avatar (neutral initials, no gradients), Timeline, EmptyState (icon, title, body, action), Skeleton |
| Domain | TicketNumber, MoneyText (Intl and tenant locale), DateTimeText (tenant tz and locale), Duration / LiveTimer (tabular), QueuePositionBadge, ChannelIcon (WhatsApp, Email, Push), PaymentStateBadge, BrandHeader (customer), TicketPass |
| Feedback | Toast, Banner (page-level), Callout (inline), ProgressBar, Spinner (button-internal only) |
| Layout | AppShell, PageHeader (title, description, actions), Panel, SplitPane, SettingsShell, CustomerShell, TVLayout, KioskLayout |

**Adoption gates:** CI fails a PR that adds a raw `<button>`, `<input>`, `<select>` or `fixed inset-0` outside `@/ui`, and a Storybook-style visual test runs for each primitive in light, dark and brand-tenant themes.

---

## 6. THE BIG VERDICT: Upgrade Existing UI vs Clean-Sheet Redesign

**Baseline facts that drive effort:**
- 92,347 TSX lines.
- The top six page files (service-desk 4,782, journeys/[id] 3,256, booking 2,597, people 2,421, onboarding 1,957, customer/status 1,812) total **16,825 lines**, written as monoliths with inline JSX for every state.
- The design primitives are effectively unused (§0).
- Dark mode is implemented as 9,795 per-class overrides.
- Visit detail is implemented twice; ticket status six times.

| Criterion | **A. Surgical DS + page-by-page refactor** | **B. Strangler-fig: new DS + v2 shells/pages alongside, Booking and Workbench first** | **C. Full clean-sheet rebuild** |
|---|---|---|---|
| Scope | Fix tokens in `globals.css`; codemod className strings (sizes, radii, shadows, colours); swap in primitives inside existing monolith files | New `@/ui` package plus token layer; new shells; rebuild **Customer Booking and TicketPass** (v2 routes behind tenant flag), then **Today workbench plus VisitSheet**, then Settings shell; legacy pages progressively re-skinned via tokens | New frontend app, new IA, all routes rebuilt, cut-over |
| Engineering effort | **~26 person-weeks** (tokens and codemod 4; primitives 5; page refactors of 40+ surfaces at ~0.4 pw avg 17) | **~38 person-weeks**: DS, tokens and lint 6; AppShell, ⌘K and Settings shell 5; Customer Booking, Pay and TicketPass v2 9; Today workbench and VisitSheet v2 10; Calendar, Inbox and Customers re-host on VisitSheet 5; Kiosk and TV v2 3 | **~80 person-weeks** (all of B plus Journeys canvas, People, Analytics, Settings ×7, onboarding, marketing, super-admin, parity QA) |
| Regression risk | **Medium-high:** edits inside 4,782-line files with inline state logic; every className change is a behaviour-adjacent diff; no isolation | **Low-medium:** v2 routes isolated, flag-gated per tenant, old routes untouched until parity; shared API hooks reused | **High:** feature-parity gaps (journeys, payments, OTP, sockets), long freeze, and a big-bang cut-over |
| Time-to-market (first visible win) | 3–4 weeks (tokens fix dark mode and type immediately) | **6–7 weeks:** Booking v2 live for pilot tenants; **14–16 weeks:** Today v2 | 6–8 months before anything ships |
| Visual ceiling | **~6/10**: monolith structure keeps 11-signal cards and 15-section panels; IA unchanged | **~8.5/10**: new shells enable the target IA, split-pane workbench and one TicketPass | ~9/10 in theory; realistically 8–8.5 after parity compromises |
| IA change possible? | Minimal (nav relabel only) | **Yes, incrementally** (new nav ships with AppShell; legacy pages mount inside it) | Yes |
| Business continuity | High | **High** | Low (feature freeze) |

**Recommendation: B, unambiguously.**

- A cannot fix what most damages perceived quality: the IA, the 16-gate funnel, the 15-section visit panel, the six ticket pages and the fan-stacked approvals. Those are **structure**, not paint. A lifts the score from about 3.6 to about 5.5–6.
- C spends about twice B's budget to reach roughly the same ceiling, with a 6–8 month dark period in which competitors keep shipping.
- B front-loads the two surfaces that carry revenue and retention: **customer booking** (every tenant's end customer sees it; it currently contains the refund-guarantee violation) and the **daily workbench** (where operators spend 6–8 hours a day).

**B sequencing:**
1. **Weeks 0–6:** fix tokens (global, so dark mode and type get better everywhere immediately); `@/ui` primitives; lint guards. Hotfix the compliance copy (SMS and refund) in week 1, independent of the redesign.
2. **Weeks 4–10:** CustomerShell, Booking v2, Pay v2 and TicketPass v2 for pilot tenants; redirect the five legacy status routes.
3. **Weeks 8–16:** AppShell with the new IA and ⌘K; Today workbench and VisitSheet; Calendar and Inbox adopt VisitSheet.
4. **Weeks 14–22:** Settings shell plus regrouped settings; Kiosk and TV v2; onboarding reduced to 3 steps.
5. **Afterwards:** Journeys inspector, Customers and Payments split, and Reports, re-hosted on the new primitives.

---

## 7. Calibrated UI/UX & Design Craft Score

| Area | Score | Rationale |
|---|---:|---|
| **Tenant UI** | **4.5 / 10** | Real operational depth and a usable 3-pane desk and inbox; Queues and Analytics are reasonably calm. Undercut by 11-signal rows, a 15-section detail panel, a stacked-card approval fan, no mobile visit detail, two visit-detail implementations, three-tier settings navigation, orphaned and mislabelled settings, a 2-item ⌘K, and pervasive `text-[10px]`. |
| **Customer UI** | **4.0 / 10** | Strengths: tenant branding hooks, a good phone input and pay-at-counter recovery. Weaknesses: about 7 screens to book, no sticky CTA, an ambiguous stepper, six divergent status pages, a non-tenant indigo default, zoom disabled, en-US dates and `$` for INR, a 10px TV caption and a phone-sized kiosk. The refund-guarantee and escrow copy is an outright policy contradiction. |
| **Marketing / Onboarding** | **3.5 / 10** | A template neon aesthetic (14 blur orbs, gradient text, emoji), no mobile nav, stock avatars with an unverified claim, a queue-tool positioning that misses the wedge, ZAR/USD-only pricing, about 16 gates before first value, plan selection before value, boilerplate non-commercial ToS summary, and confetti. |
| **Design System** | **2.5 / 10** | Five primitives with near-zero adoption, duplicate and dead tokens, an undefined type scale, two of five weights loaded, three neutral families, two icon fonts plus emoji, 9,795 manual dark overrides, 17 arbitrary z-indices, and no lint or visual tests. |
| **Overall (weighted: Tenant 35%, Customer 30%, Mkt/Onb 15%, DS 20%)** | **3.6 / 10** | To enterprise buyers this "looks amateur" at the visual layer, despite competent functional scope. |

---

## Appendix A: SMS copy violations (SMS is intentionally excluded)

| # | Location | Copy / UI | Severity |
|---|---|---|---|
| 1 | `components/DashboardTour.tsx:26` | "connect your WhatsApp … so your customers get real-time **SMS** updates." | High (onboarding promise) |
| 2 | `components/modals/CancelBookingModal.tsx:150` | "notified of this cancellation via WhatsApp and/or **SMS**" | High |
| 3 | `components/NotificationsModal.tsx:75` | "Automated **SMS** & WhatsApp ticket messaging is not connected" | Medium |
| 4 | `components/settings/communications/CommunicationMatrixTab.tsx:131-136, 388-391, 436-442` | OP_13 `sms: true`, "Surgical WhatsApp + **SMS** Fallback."; column header "**Fallback SMS** ($0.035)"; per-row SMS checkbox | High (configurable channel UI) |
| 5 | `components/settings/communications/DeliveryAnalyticsTab.tsx:152` | `<option value="SMS">Fallback SMS</option>` | Medium |
| 6 | `components/settings/operations/ServiceInPageEditor.tsx:1244` | "Escalation WhatsApp / **SMS** Numbers" | Medium |
| 7 | `components/VisitNotificationControlCard.tsx:77` | `'SMS ✓'` delivery status chip | Low (staff-facing) |
| 8 | `pages/book-demo/index.tsx:231` | "Implement automated WhatsApp & **SMS** arrival notifications" | Medium (marketing) |
| 9 | `pages/changelog/index.tsx:41` | "Failover **SMS** Integration: automatic fallback to [third-party SMS provider]…" | High (public changelog) |

Not violations: `pages/index.tsx:612` (SMS framed as a competitor drawback), `pages/changelog/index.tsx:39` ("Zero-Carrier SMS Fees", a benefit framing), `LocationModal.tsx:185` and `ServiceModal.tsx:295` (`sms: false` payload, not UI). Super-admin SMS testers (`super-admin/communication/index.tsx:260, 413`; `super-admin/system-control/index.tsx:402`) are internal-only but should be renamed for consistency.

## Appendix B: Refund-policy contradictions (policy: case by case via support email)

| # | Location | Copy | Severity |
|---|---|---|---|
| 1 | `components/booking/PaymentStep.tsx:268-276` | "**Satisfaction & Booking Guarantee** — Your payment is held under official banking **escrow** … full refunds are **processed automatically**." | **Critical** (customer-facing, legal exposure) |
| 2 | `components/booking/PaymentStep.tsx:514-527` | "**Booking & Satisfaction Guarantee** … cancellations under policy terms are **refunded automatically** to your original payment method." | **Critical** |
| 3 | `components/booking/PaymentStep.tsx:624` | "Refundable Terms" trust chip | High |
| 4 | `pages/changelog/index.tsx:53` | "enforce deposits … with **automatic refund** on compliant cancellation" | High (public) |
| 5 | `components/settings/payments.tsx:280` | "Escrow & Fallback" label | Medium (implies held-funds model) |
| 6 | `components/modals/CancelVisitModal.tsx:149-152`; `components/VisitDrawer.tsx:989-992` | "Customer will be notified that their refund is being processed." | Medium (implies refund commitment on staff flag) |
| 7 | `components/TermsModal.tsx:167` | "No Prorated Refunds: Paid subscription fees are non-refundable once billed." | Medium (absolute stance; reconcile with case-by-case wording) |

## Audit Coverage (files read or inspected)

**Read in substantive part (≥ key render sections):** `src/styles/globals.css` (full), `src/index.css`, `src/pages/_document.tsx`, `src/pages/_app.tsx`, `components.json`, `src/components/ThemeProvider.tsx`, `src/components/AdminLayout.tsx` (lines 200–1337), `src/components/SettingsLayout.tsx`, `src/components/GlobalCommandPalette.tsx`, `src/components/ui/button.tsx`, `src/pages/index.tsx` (1–420 plus targeted), `src/pages/dashboard/index.tsx`, `src/pages/dashboard/service-desk.tsx` (1737–1890, 2207–2300, 2500–2720, 2997–3126 plus section map), `src/pages/dashboard/my-desk.tsx` (60–187), `src/pages/dashboard/queues/index.tsx` (80–238), `src/pages/dashboard/settings/{workspace,operations,integrations,index}.tsx`, `src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx` (960–1140, 1140–1175, 1841–1900, 2223–2240, 2377–2470 plus step map), `src/components/booking/{PaymentStep,ServiceStep,ContactStep}.tsx` (key sections), `src/pages/customer/status/[id].tsx` (561–760 plus targeted), `src/pages/onboarding/index.tsx` (1371–1524, 1612–1640, 1691–1705 plus step map), `src/components/settings/communications/CommunicationMatrixTab.tsx` (128–140, 380–445), `src/lib/invoicePdf.ts` (27–36).

**Inspected by targeted grep and line reads:** `pricing/index.tsx`, `features/index.tsx`, `for/[vertical].tsx`, `login.tsx`, `register.tsx`, `MarketingLayout.tsx`, `Footer.tsx`, `Logo.tsx`, `DashboardTour.tsx`, `OnboardingChecklist.tsx`, `dashboard/setup-guide.tsx`, `appointments/index.tsx`, `MatrixCalendar.tsx`, `journeys/[id].tsx`, `inbox.tsx`, `people/index.tsx`, `analytics.tsx`, `VisitDrawer.tsx`, `CustomerDrawer.tsx`, `components/my-desk/widgets/CurrentTicketWidget.tsx`, `settings/team.tsx`, `settings/sla.tsx`, `settings/payments.tsx` (page), `components/settings/{billing,payments,workspace}.tsx`, `DeliveryAnalyticsTab.tsx`, `ServiceInPageEditor.tsx`, `CancelBookingModal.tsx`, `CancelVisitModal.tsx`, `NotificationsModal.tsx`, `VisitNotificationControlCard.tsx`, `TermsModal.tsx`, `AcceptPoliciesModal.tsx`, `book-demo/index.tsx`, `changelog/index.tsx`, `contact/index.tsx`, `status/index.tsx`, `customer/confirmation/[tokenId].tsx`, `_tenant/[subdomain]/status/[tokenId].tsx`, `_tenant/[subdomain]/booking/status.tsx`, `_tenant/[subdomain]/pay/[paymentId].tsx`, `_tenant/[subdomain]/checkin/index.tsx`, `kiosk/[tenantId].tsx`, `tv/[tenantId].tsx`, `public/display/[id].tsx`, `public/ticket/[id].tsx`, `form/[token]/[stepId].tsx`, `TicketLiveTracker.tsx`, `AppProviders.tsx`, `package.json`, `postcss.config.mjs`, `generate_css.js` (header only).

**Repo-wide quantitative scans** (all `src/**/*.tsx`): gradients, blur, backdrop-blur, glow shadows, radii, shadow scale, z-index, font weights, arbitrary text sizes, Tailwind text scale, palette families, token adoption, primitive imports, raw elements, overlays, skeletons and spinners, locale and currency, SMS and refund copy, emoji, aria-label and focus-visible, brand casing ("QMova" ×31 vs "Qmova" ×186).

## UNVERIFIED

- **Rendered appearance.** No browser was run. The effective font-size of elements using undefined `text-headline-*`, `text-body-*` and `text-label-caps` tokens, the faux-bold and fallback rendering of unloaded weights, and the light-to-dark flash are inferred from static CSS and Tailwind v4 semantics.
- **The `@theme inline` dark-override ineffectiveness** for `--color-on-surface` and its siblings is inferred from Tailwind v4 inline-theme behaviour, not observed.
- **Contrast ratios** (about 4.3:1 for white on `#1571FF`, and so on) are hand-computed from hex values, not measured.
- `about/index.tsx`, `trust/index.tsx`, `security/index.tsx`, `terms/index.tsx`, `privacy/index.tsx` and `refund-policy/index.tsx` were scanned by grep only; their MDX content source was **not opened**, so the refund-policy page body copy is UNVERIFIED against the case-by-case policy.
- `join.tsx`, `staff-desk/*`, `queues/[id]/index.tsx`, `journeys/index.tsx`, `settings/{personal,billing,staff-view}.tsx` (page shells), `components/queue/*`, most of `components/modals/*` (except those cited), and `components/settings/{experience,security,whatsapp,chatbot,google-business,staff,StaffViewBuilder,FlowBuilder}.tsx`: not read beyond counts.
- Exact sub-step count and slot-picker ergonomics inside booking step 3 (lines 1175–1840 not fully read); OTP trigger conditions.
- Customer-side Collection step UI; whether the service-desk waiting card offers enough quick actions to compensate for the hidden mobile detail panel.
- Mobile rendering of the sidebar drawer, settings tab overflow and tables below 768px.
- Whether `GlobalSearchModal.tsx` and `OnboardingChecklist.tsx` are reachable through dynamic imports (static search found no importers).
- Super-admin surfaces (out of scope except where SMS copy surfaced).
