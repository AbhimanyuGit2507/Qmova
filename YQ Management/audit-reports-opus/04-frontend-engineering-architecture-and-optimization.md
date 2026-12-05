# Qmova Frontend Engineering, Architecture and Optimization Audit

**Persona:** Principal Frontend Architect and Web Performance Engineer
**Scope:** `frontend/` (Next.js 16.2.10 Pages Router with `--webpack`, React 19.2.4, React Query 5, Tailwind v4)
**Method:** Code-first static reading plus read-only shell metrics (`wc`, `grep`, `git ls-files`) and one read-only type check (`tsc --noEmit --incremental false`). No build, no lint, no dev server, and no source changes.
**Rule set:** Every claim cites `path:start-end` (paths relative to `frontend/`). Anything I did not open is marked `UNVERIFIED`.

---

## 0. Executive Summary

Qmova's frontend works and ships a lot of features. It is not engineered as a platform. It is about 96k lines (`find src -name '*.ts*' | xargs cat | wc -l` gives 96,213) of page-level scripts. Data fetching, socket wiring, persistence, URL resolution, payment-return handling and step machines are all rewritten inline, page by page. There is no domain layer. There is no query-key factory. There is one central fetch helper, but four other ways to reach the backend sit beside it. Twenty-two files exceed 1,000 lines. The type system is switched off in practice: there are 486 `AnyFixMe` occurrences plus 713 raw `any` matches, and `typescript.ignoreBuildErrors: true` is set. Real-time sync uses at least seven independent socket clients with inconsistent event vocabularies. On top of the sockets it runs interval polling and focus refetch.

The conversion-critical customer surface (tenant booking, check-in and status) is the most worrying part:

- The booking page statically bundles code that can never run: a socket client, a step-6 "boarding pass" branch and a QR modal.
- Tenant logos on booking and status pages go through `next/image`, but the image config allow-lists only an avatar placeholder host.
- The status-pass experience exists in **four** separate implementations, and they disagree on query keys, socket protocol and polling cadence.
- The PWA precaches 227 JS chunks on the first visit of a low-end Android phone on 3G.
- Fonts and an icon font load render-blocking from an external CDN on every route.

**Score: 3.5 / 10 (structural flaws).**
**Verdict:** salvageable through an in-place **strangler refactor**, not a clean-sheet rebuild. The infrastructure seams (`lib/api.ts`, the contexts, `usePlan`, `useTicketTracker`, the booking step components, the middleware's tenant resolution) are worth keeping and hardening. The page monoliths are not.

---

## 1. Framework, Routing and Site Structure Engineering Audit

### 1.1 Route inventory and the SSR/CSR split

- **87 route modules** sit under `src/pages` (`find src/pages -name '*.ts*' | wc -l`). There is also a stray `src/pages/onboarding/index.tsx.patch` (165 lines). It is **tracked in git** (`git ls-files` lists it) and contains a unified diff that adds plan queries and a checkout mutation to onboarding. A patch file inside `pages/` is source-control debris.
- **`getServerSideProps`: 7 files:** `blog/index`, `blog/[slug]`, `pricing/index`, `_tenant/[subdomain]/booking/[[...slug]]`, `_tenant/[subdomain]/checkin/index`, `_tenant/[subdomain]/index`, `_tenant/[subdomain]/status/[tokenId]`.
- **`getStaticProps`/`getStaticPaths`: 9 files:** cookies, data-request, `docs/[[...slug]]`, `for/[vertical]`, privacy, refund-policy, security, terms, trust.
- **`getInitialProps`: 0.** Everything else (about 71 routes) is pure CSR behind `useEffect` or `useQuery` spinners. That includes **every** dashboard route and, critically, these customer routes: `_tenant/[subdomain]/booking/status.tsx`, `customer/status/[id].tsx`, `customer/confirmation/[tokenId].tsx` and `public/ticket/[id].tsx`.

The split is inverted relative to need. Marketing legal pages are SSG, which is fine. But the customer status pages, which users open from a WhatsApp link on a cold 3G connection, render a blank spinner until JS boots:

- `customer/status/[id].tsx:269-276` renders `Loading your status...`.
- `booking/status.tsx:383-389` renders a spinner.
- `public/ticket/[id].tsx:26-32` renders a spinner.

Only after the spinner does the page fetch the tenant **client side**. For example, `booking/status.tsx:142-151` fetches `/tenant/public/${subdomain}` inside `useQuery`, even though the sibling `[tokenId]` page fetches the same thing in `getServerSideProps` at `status/[tokenId].tsx:111-123`.

The SSR in the booking page is itself a **serial waterfall** with **no cache headers**. `booking/[[...slug]].tsx:88-114` fetches the tenant, and only then fetches services and queues in parallel. No `context.res.setHeader('Cache-Control', ...)` is set anywhere in that function. Every booking page view therefore costs two sequential backend round trips before TTFB, with nothing cached at the CDN.

### 1.2 Multi-tenant middleware (`src/middleware.ts`, 304 lines)

The middleware resolves the tenant in this order: subdomain against a base-domain list, then a generic fallback for hostnames with three or more labels, then `/t/[subdomain]` path rewrites to `/_tenant/[subdomain]/...`. Engineering findings:

1. **Trusts `x-forwarded-host` blindly** (`middleware.ts:32`). On any deployment that does not strip this header at the edge, a client can choose its own tenant context. On the default hosting that is likely harmless; on the `output: 'standalone'` Docker path (`next.config.ts:30`, `Dockerfile`) it is a tenant-spoofing vector. `UNVERIFIED`: whether the ingress strips the header.
2. **Hardcoded production domains**, including a `[parent brand]` domain, are baked into routing logic at `middleware.ts:51-52`, `middleware.ts:162`, `middleware.ts:187` and `middleware.ts:276`. They are duplicated again at `lib/api.ts:118-123` and `lib/api.ts:169`. Domain configuration lives in at least three files.
3. **Generic three-label fallback** (`middleware.ts:77-83`). Any `x.y.z` host that is not in `SYSTEM_SUBDOMAINS` (`www`, `api` and one self-hosted gateway prefix, `middleware.ts:6-10`) becomes a tenant. Preview deployment URLs and custom staging hosts will therefore be treated as tenants.
4. **`/_next/data` rewrite block is probably dead code** (`middleware.ts:91-113`). Next normalises `_next/data` URLs to page paths before middleware sees `req.nextUrl.pathname` (default `skipMiddlewareUrlNormalize: false`). `UNVERIFIED` for Next 16 specifically, but the branch looks unreachable.
5. **Network call inside middleware on a hot path.** For `/booking/<slug>` on the apex domain, middleware calls `fetch(${backendUrl}/tenant/public/${candidateTenant})` (`middleware.ts:164-179`) before redirecting. Every `/super-admin/*` request, including client-side navigations, also calls `/auth/me` (`middleware.ts:274-301`).
6. **The super-admin gate fails open.** On a backend exception it logs and falls through to `return response` (`middleware.ts:298-303`). It also falls through on any non-401/403 status such as 500 or 502. Super-admin pages then render with only the client-side check. That is a security fail-open written as resilience.
7. **Token in the query string becomes a JS-readable cookie.** `?token=` on **any** path is written to a `token` cookie with no `httpOnly` and no `secure` (`middleware.ts:251-261`). `lib/api.ts:65-72` (`getCookieToken`) then reads that cookie from `document.cookie`. This contradicts the comment at `lib/api.ts:24-29`, which claims HttpOnly cookies and XSS hardening.
8. **`globalPaths` prefix matching is coarse** (`middleware.ts:201-232`). `startsWith('/for')` also matches `/form`, which is intended here but accidental in general. `/status` is not global, so a system status page under a tenant subdomain is rewritten to `/_tenant/x/status`. The only route under that folder is `status/[tokenId].tsx`, so the result is a 404.

### 1.3 API proxy (`src/pages/api/[...path].ts`, 88 lines)

**No client code calls it.** `grep -rnE "['\"\`]/api/" src` (excluding `pages/api`) returns zero hits. `fetchApi` calls the backend origin directly through `getBackendUrl()` (`lib/api.ts:106-170`, `lib/api.ts:208`). The proxy is a dead but publicly reachable relay. `vercel.json:4-11` additionally sets `Access-Control-Allow-Origin: *` on `/api/(.*)`.

Defects, if anyone does start using it:

| Concern | Evidence | Effect |
|---|---|---|
| Header forwarding | `[...path].ts:20-23` spreads **all** inbound headers, including `cookie`, `authorization`, `connection` and `x-forwarded-*`, and only overrides `host` | Hop-by-hop headers are forwarded. No `x-forwarded-for` is appended, so the backend loses the client IP. Cookies leak to whatever `BACKEND_URL` resolves to. |
| Compression | `[...path].ts:33-38` strips `content-encoding` but pipes the raw (still compressed) bytes (`41-43`) | Any gzip or brotli backend response arrives corrupted. |
| Body handling | No `export const config = { api: { bodyParser: false } }`. The body is re-serialised with `JSON.stringify` (`78-80`). | Multipart uploads (logo upload at `components/settings/experience.tsx:114-121`) cannot pass through. The default 1 MB parser limit applies. |
| Content-Length | `delete options.headers['content-length']` runs **after** `transport.request(options)` has already been created (`[...path].ts:29` vs `81-83`) | The mutation is ineffective. A re-serialised body can disagree with the forwarded `Content-Length`. |
| Streaming and SSE | Chunked `res.write` (`41-43`) would stream, but `proxyReq.setTimeout(30000)` (`68-76`) kills idle streams | SSE survives only if backend heartbeats arrive within 30 s. `UNVERIFIED`: the backend heartbeat interval. |
| Error leakage | `res.status(503).json({ ..., error: err.message })` (`61`) | Internal hostnames and errno codes are exposed. |

There is also dead or stub API surface: `api/hello.ts` (Next boilerplate returning a placeholder name) and `api/manifest.ts`. The dynamic per-tenant manifest is never referenced, because `_document.tsx:7` links the static `/manifest.json`. `api/keep-alive.ts:26-27` pings a self-hosted messaging gateway with an API key from the env. It is a free-tier wake-up hack living in the frontend deployable.

### 1.4 Duplicate route families

| Family | Files | Lines | Notes |
|---|---|---|---|
| TV display | `tv/[tenantId].tsx` and `_tenant/[subdomain]/tv/[tenantId].tsx` | 1049 + 11 | The tenant copy is a clean re-export (`_tenant/.../tv/[tenantId].tsx:11`). **Acceptable.** |
| Booking entry | `book/[tenantId]/index.tsx` and `_tenant/[subdomain]/booking/[[...slug]].tsx` and `_tenant/[subdomain]/index.tsx` | 38 + 2597 + 23 | `book/[tenantId]` is a **client-side** redirect that fetches the tenant and then `router.replace('/_tenant/${t.subdomain}/booking')` (`book/[tenantId]/index.tsx:11-24`). It leaks the internal `_tenant` path into the address bar and costs a full JS boot plus a round trip before the redirect. It should be a `getServerSideProps` redirect, as `_tenant/[subdomain]/index.tsx:1-18` already does. |
| Status pass | `customer/status/[id].tsx` (1812), `_tenant/[subdomain]/status/[tokenId].tsx` (702), `_tenant/[subdomain]/booking/status.tsx` (1007), `public/ticket/[id].tsx` (221), plus the near-twin `customer/confirmation/[tokenId].tsx` (975) | **4,717** | Five pages render "your visit status", each with its own fetch, real-time and polling strategy (Section 3.4). `TicketStatusView.tsx` **does not exist anywhere** in `src/` (`grep -rln TicketStatusView src` returns nothing; no file matches `*TicketStatus*`). The shared view component was never extracted. |
| Staff desk | `staff-desk/[token].tsx` (44) | | Now only a redirect to `/dashboard/my-desk` based on role (`staff-desk/[token].tsx:8-20`), but `lib/api.ts:186-193` still carries kiosk-token logic keyed to `/staff-desk`. That is a dead branch. |

### 1.5 Stay on Pages Router or migrate to App Router?

**Recommendation: stay on Pages Router now. Do not start a full migration. Consider a selective App Router island only for `/_tenant/*` customer routes, and only after a domain layer exists.**

Reasoning:

- The bottleneck is not the router. It is the absence of a data and domain layer: no query-key factory, no typed API client, four status implementations. Migrating 87 pages to RSC while 1,199 `any`-level escape hatches and 4,782-line client components exist would multiply the work. Every monolith is a stateful client component (`service-desk.tsx` has 42 `useState` occurrences) that would just become `'use client'` with no gain.
- Most of the performance wins are available in Pages Router today: `next/dynamic` for jspdf, the card-payment SDK, socket.io and the date picker; deleting dead code; server-rendering the status shell; adding CDN cache headers to the booking `getServerSideProps`.
- Where App Router **would** pay: the tenant booking and status shells are mostly static, tenant-branded content with a small interactive core. RSC plus streaming would cut client JS meaningfully on low-end Android. Both routers coexist in Next 16, so a strangler move of `/_tenant/*` into `app/` is viable. Do it **after** the status pass is unified into one component and the booking flow is split into a typed state machine. Otherwise you migrate the mess.
- Velocity impact: a full migration now would cost roughly one to two engineer-quarters with no customer-visible upside. A selective island later costs a few weeks and is self-contained.

---

## 2. Component Sprawl and Code Quality Autopsy

### 2.1 Monolith metrics

Counts are token occurrences from `grep -o` per file, and include the one import mention, so subtract 1 for the import. `AnyFM` is `AnyFixMe`; `anyT` matches `: any` or `as any`.

| File | Lines | useState | useEffect | useQuery | useMutation | useMemo | useCallback | AnyFM | anyT | Inline components |
|---|---|---|---|---|---|---|---|---|---|---|
| `pages/dashboard/service-desk.tsx` | 4782 | 42 | 14 | 7 | 3 | 4 | 0 | 75 | 46 | `InlineNotes` (:93), `ItineraryProgress` (:156) |
| `pages/dashboard/journeys/[id].tsx` | 3256 | 26 | 4 | 7 | 6 | 2 | 2 | 0 | 35 | `InfoTip` (:45), `FieldLabel` (:66), `JourneyWalkthroughSlider` (:83) |
| `pages/_tenant/[subdomain]/booking/[[...slug]].tsx` | 2597 | 33 | 15 | 0 | 0 | 3 | 3 | 17 | 63 | none (all inline JSX) |
| `pages/dashboard/people/index.tsx` | 2421 | 17 | 2 | 7 | 3 | 8 | 0 | 0 | 35 | none |
| `pages/super-admin/tenants/[id].tsx` | 2178 | 27 | 5 | 5 | **14** | 0 | 0 | 0 | 38 | `LimitRow` (:22), `FeatureToggleRow` (:102, props typed `any`) |
| `pages/onboarding/index.tsx` | 1957 | 33 | 12 | 6 | 5 | 5 | 2 | 6 | 29 | `LocationCard` (:88), `PlanMeter` (:734) |
| `components/ScannerInterface.tsx` | 1823 | 20 | 7 | 0 | 0 | 0 | 15 | 16 | 21 | none |
| `pages/customer/status/[id].tsx` | 1812 | 16 | 4 | 2 | 0 | 0 | 2 | 0 | 12 | none |
| `pages/dashboard/inbox.tsx` | 1525 | 20 | 7 | 4 | 4 | 10 | 1 | 32 | 0 | none |
| `components/settings/operations/ServiceInPageEditor.tsx` | 1502 | 38 | 4 | 6 | 2 | 1 | 0 | 1 | 7 | none |
| `components/settings/billing.tsx` | 1442 | 16 | 3 | 4 | 6 | 4 | 0 | 6 | 4 | none |
| `components/modals/ServiceModal.tsx` | 1340 | 35 | 3 | 5 | 2 | 0 | 0 | 10 | 4 | none |
| `components/MatrixCalendar.tsx` | 1340 | 5 | 3 | 0 | 0 | 0 | 2 | 22 | 8 | none |
| `components/AdminLayout.tsx` | 1336 | 18 | 10 | 4 | 0 | 0 | 0 | 15 | 1 | none |
| `components/VisitDrawer.tsx` | 1101 | 16 | 3 | 0 | 4 | 0 | 0 | 1 | 10 | none |
| `components/settings/FlowBuilder.tsx` | 1094 | 4 | 6 | 0 | 0 | 3 | 8 | 0 | 32 | none |
| `components/booking/PaymentStep.tsx` | 1076 | 13 | 4 | 0 | 0 | 2 | 2 | 0 | 7 | `PaymentStepInternal` (:717) |
| `pages/tv/[tenantId].tsx` | 1049 | 18 | 8 | 0 | 0 | 0 | 5 | 9 | 0 | none |
| `pages/_tenant/[subdomain]/booking/status.tsx` | 1007 | 16 | 4 | 2 | 0 | 0 | 0 | 11 | 0 | none |
| `pages/customer/confirmation/[tokenId].tsx` | 975 | 8 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | none |

- **22 files** in `src/` exceed 1,000 lines.
- **`React.memo` or `memo(` usage: 0** across the whole codebase.
- In `booking/[[...slug]].tsx` the step-3 render branch alone spans `:1138-1848` (about 710 lines of JSX inside one conditional). Step 4 spans `:1884-2223`.
- `service-desk.tsx` has imports scattered mid-file (`:73-91`, then `:355-358`, after 300 lines of component code). That is a symptom of append-only editing.

### 2.2 Duplicated logic across pages (proven)

- **Visit status fetch:** `/public-visit/${token}` is fetched in five places under five different mechanisms:
  - `customer/status/[id].tsx:102-117` uses raw `fetch` with its own base-URL resolution.
  - `status/[tokenId].tsx:132-136` uses `fetchApi` under key `['token-status', id]`.
  - `customer/confirmation/[tokenId].tsx:60-66` (key `['token', id]`).
  - `public/ticket/[id].tsx:18-24` (key `['public-visit', id]`).
  - `booking/[[...slug]].tsx:561-572`, an imperative loop into `useState`.
- **Socket subscription per visit:** separate `io()` setups exist in `customer/status/[id].tsx:221-266`, `status/[tokenId].tsx:160-201`, `customer/confirmation/[tokenId].tsx:69-113` and `booking/[[...slug]].tsx:557-580`.
- **Secondary payment provider return verification** is implemented four times. Files containing `paystack/verify`: `components/booking/PaymentStep.tsx`, `components/settings/payments.tsx`, `customer/status/[id].tsx:188-216` and `booking/[[...slug]].tsx:297-318`.
- **Branding resolution:** `const isBrandingEnabled = ...` is recomputed three times (`booking/[[...slug]].tsx:515-517`, `booking/status.tsx:378-380`, `status/[tokenId].tsx:129-130`), and each copy hardcodes the `#4f46e5` fallback.
- **Token persistence:** `booking/[[...slug]].tsx:149-187` writes `qmova_active_tokens`, `qmova_active_tokens_${sub}` and the `qmova_session` cookie. `booking/status.tsx:18-83` re-implements reading and writing the same three stores with different helpers (`getStoredTokens`, `persistTokens`).
- **Theme toggling:** `booking/status.tsx:119-139` bypasses the app's `ThemeProvider` and mutates `document.documentElement.classList` and `localStorage('theme')` directly. That gives two sources of truth for theme.
- **Country detection:** `detectCountryCode()` is called from six files.
- **Dead duplicate `ApiError`:** `lib/api-error.ts:1-11` duplicates `lib/api.ts:3-13`, and `lib/api-error.ts` is imported by nobody.

### 2.3 Missing domain hooks and primitives

There is **no** `useVisitStatus(token)`, `useVisitRealtime(visitId)`, `useTenantPublic(subdomain)`, `useBookingFlow()`, `useServices(locationId)`, or query-key factory. The existing hooks are partly dead:

- `hooks/useQueueSocket.ts` (118 lines) has **zero importers**. It is also internally wrong: it runs a manual exponential reconnect at `:57-81` on top of socket.io's built-in reconnection at `:44-46`, so both fire on `transport close`. It reads a third URL source, `NEXT_PUBLIC_WS_URL` (`:4`).
- `hooks/useShareInvite.ts` has **zero importers**.
- `hooks/usePlan.ts` (305 lines, 12 importers) and `hooks/useTicketTracker.ts` (197 lines) are the only real domain hooks, and they are reasonably shaped.

### 2.4 Prop drilling and Context misuse

Prop drilling is not the main issue; **context over-breadth** is:

- `AuthProvider`, `LocationProvider`, `SocketProvider` and `TrackingProvider` wrap **every** page, including anonymous customer booking pages (`components/AppProviders.tsx:76-99`).
- `AuthProvider` calls `/auth/me` **on every route change**, because its effect depends on `router.pathname` (`AuthContext.tsx:26-70`). On anonymous customer pages that is a guaranteed 401 round trip on 3G for each navigation.
- The `AuthContext` value object `{ user, loading, logout, refetch }` is created fresh on every render (`AuthContext.tsx:123`). `logout` and `refetch` are not memoised, so every consumer re-renders whenever `AuthProvider` re-renders.
- `TrackingProvider` POSTs `/audit/log` on each page view (`TrackingProvider.tsx:28-38` in file numbering, `:19-54` block). Its effect depends on `trackAction`, which changes with `router.pathname`, so the "initial load" branch re-fires on every route change. Combined with the `routeChangeComplete` handler, each navigation logs **two** page views with different `url` shapes (relative versus `window.location.href`), and the 5-second de-dup key does not collapse them.
- `setApiRouter(router)` is called **during render** (`AppProviders.tsx:20-23`). That is a module-level side effect in render.

### 2.5 Fragile `useEffect` chains (examples with proof)

1. **Booking submit is triggered by effect.** `booking/[[...slug]].tsx:809-813` runs `triggerJoinSequence()` whenever `step === 5 && !otpSent && !loading`. `handleConfirm` (`:736-743`) *also* calls `goToStep(5)` and then `triggerJoinSequence()` directly. Double submission is prevented only by `isTriggeringRef` (`:745-749`). Any path that resets `loading` while `step === 5` re-submits the booking.
2. **Step guards fight restore logic.** `:498-511` contains two effects that coerce `step`. One of them resets any value not in `[1,2,3,3.5,4,4.5,5]`, while the render tree still has a `step === 6` branch (`:2433`). Session restore (`:321-413`) sets step, location and service in one effect with a `hasAutoSelected` latch.
3. **Stale closure with missing deps.** `:657-670` calls `fetchAvailableDates`, which closes over `availableDatesMap`, with deps limited to `[currentServiceId, currentDetails.joinMode, currentService?.dateSelectionType]`.
4. **Server state mirrored into local state.** `service-desk.tsx:908-917` copies `visits` into `selectedVisit` through an effect. `onboarding/index.tsx:1055-1068` mirrors `cachedQrQuery.data` and `whatsappStatus` into `qrCode` state. These are textbook derived-state effects.
5. **Location context ping-pong.** `LocationContext.tsx` has three interdependent effects (file lines `51-64`, `66-81`, `84-92`) that read and write `activeLocationId` and `localStorage`. Two of them write `activeLocationId` from different sources on the same render cycle.
6. **Status countdown hack.** `status/[tokenId].tsx:216-220` uses the dependency `[ewtSeconds > 0]`, a boolean expression in the deps array, to avoid re-creating the interval.

### 2.6 Type safety and lint hygiene

- **`AnyFixMe` is a global `any` alias** (`types/global.d.ts:1-5`), used **486** times. Raw `: any`, `as any`, `<any>` and `any[]` add **713** more. That is about **1,199 explicit escape hatches**. Because the alias hides the `any` keyword, `@typescript-eslint/no-explicit-any` cannot see 486 of them. It is a lint bypass presented as a TODO.
- `types/api.ts` is one line: `export * from '<shared workspace package>'`. The "typed interfaces" promised in `global.d.ts:2-3` were never written on the frontend side.
- **`tsc --noEmit` passes with 0 errors** (my run, exit 0). Yet `next.config.ts:48-50` sets `typescript: { ignoreBuildErrors: true }`. The safety net is switched off for no reason. Remove it today.
- **`eslint-disable`: 11 total.** Three are `react-hooks/exhaustive-deps`, six are `react-hooks/set-state-in-effect` (including a file-wide disable at `booking/status.tsx:2`), and two are `no-explicit-any`. The count is low because the `AnyFixMe` alias and `.catch(() => [])` swallowing make most rule violations invisible, not because the code is clean.
- `eslint.config.mjs:24` turns `@typescript-eslint/no-unused-vars` off in favour of `unused-imports`, which is a reasonable choice.
- **108 `console.*` calls** in `src/`.
- **Tests:** 4 Playwright specs, 1,044 lines total, in `tests/e2e/`. **0 unit or component tests** exist in `src/`.

---

## 3. State Management, Caching and Real-Time Architecture

### 3.1 React Query key hygiene

- **462 `queryKey:` declarations**, **93 distinct first-segment keys**, and **no key factory** (`grep "queryKeys|keyFactory|Keys = {"` returns nothing).
- **Same endpoint, different keys:**
  - `/tenant/me` is cached under `['tenant','me']` in about 20 files (for example `LocationContext.tsx` file line 28, `AdminLayout.tsx:139`, `service-desk.tsx:950`, `hooks/useIndustry.ts:18`). It is *also* cached under `['tenant-me']` in `journeys/[id].tsx:639` and `setup-guide.tsx:130`. Invalidations of `['tenant','me']` (for example `settings/experience.tsx:108`) do not refresh the journeys or setup-guide copies.
  - `/public-visit/:token` lives under `['visit-status']`, `['token-status']`, `['token']`, `['public-visit']`, plus ad-hoc state (Section 2.2).
- **Same key, different query functions:** `['tenant','me']` is defined with `.catch(() => null)` in `AdminLayout.tsx:139-141`, `service-desk.tsx:950-952` and `useIndustry.ts:18-20`. It is defined *without* the catch in `settings/experience.tsx:52-54` and `inbox.tsx:301-304`, and with differing `staleTime` (`useIndustry` 5 min, `inbox` 60 s, others 0). Whichever observer mounts first decides the error semantics for everyone.
- **Invalidations that hit nothing:**
  - `service-desk.tsx:121` invalidates `['visits-today']`, but the query is `['visits','today',...]` (`:900-901`).
  - `['service-desk-visits']` is invalidated **9 times** (`:821, :1308, :1404, :1545, :1558, :1602, :1633, :4674`, and others) but **no query defines that key** anywhere in `src/` (the grep finds only invalidations).
- **Volume without discipline:** 281 `invalidateQueries` calls, 5 `setQueryData` calls, **0 `onMutate` calls**. There are **no optimistic updates anywhere**. For a live service desk where staff click "call next" dozens of times an hour, every action waits for a full refetch of all of today's visits.

### 3.2 `QueryClient` defaults

`AppProviders.tsx:45` creates `new QueryClient()` with **no defaults**. That means `staleTime: 0`, `refetchOnWindowFocus: true` and `retry: 3` for queries.

- `fetchApi` itself retries twice on network errors (`lib/api.ts:74-104`). A failing GET can therefore be attempted up to 3 × 4 = **12 times** before the UI shows an error.
- `fetchWithRetry` also retries on `TypeError` for **non-idempotent POSTs** (`lib/api.ts:89-101`). Only `join-multiple` carries an `Idempotency-Key` (`booking/[[...slug]].tsx:872-876`). The complete, cancel and manual-payment calls in `service-desk.tsx` (`:1395-1397`, `:1586`, `:4519`) do not.
- `fetchApi` **overwrites the caller's `signal`** with its own 30 s controller (`lib/api.ts:204-213`). React Query cancellation is not wired, and `AuthContext`'s 5-second abort (`AuthContext.tsx:37-40`) is silently ignored. The "retry on AbortError" branch (`lib/api.ts:92`) retries with an already-aborted signal, so it is a no-op loop.
- With `staleTime: 0` and about 20 observers of `['tenant','me']`, every dashboard navigation that mounts a new observer refetches `/tenant/me`.

### 3.3 Context providers

| Provider | File | Assessment |
|---|---|---|
| `AuthProvider` | `AuthContext.tsx:21-133` | Hand-rolled fetch-in-effect instead of `useQuery`. Refetches per pathname. The value is unmemoised. `user` is typed `AnyFixMe`. It blocks protected routes behind a hardcoded black spinner (`:124-127`). It listens for a `storage` event on `qmover_auth_token` (`:72-92`), a key that `AuthStorage` now purges and never sets (`lib/api.ts:31-39`), so cross-tab logout detection is **dead**. |
| `LocationProvider` | `LocationContext.tsx` (106 lines) | Derives allowed locations correctly with `useMemo`, then runs three effects for persistence and defaulting (Section 2.5). Uses `any` for locations. |
| `SocketProvider` | `SocketProvider.tsx` (83 lines) | Lazy `import('socket.io-client')` (file line 30), which is good. Re-joins the tenant room on every connect (file lines 49-54), which is good. It does **not** invalidate queries on reconnect, so events missed during a disconnect are lost until the next focus refetch. Its `baseUrl` logic (file lines 32-34) prefers `NEXT_PUBLIC_API_URL` over `getBackendUrl()`, the reverse of `fetchApi`. |
| `UIProvider` | `UIContext.tsx` (78 lines) | Clean, memoised value, throws outside its provider. **The best-written context in the codebase.** |
| `ThemeProvider` | `ThemeProvider.tsx` (60 lines) | Hand-rolled even though `next-themes` is a dependency (`package.json`). It initialises to `'light'` and applies the stored theme in `useEffect` (file lines 20 and 44-53) with no blocking script in `_document`, so dark-mode users get a light flash (FOUC) on every hard load. |
| `TrackingProvider` | `TrackingProvider.tsx` (61 lines) | Double page-view logging (Section 2.4). Fires on anonymous customer pages too. |

### 3.4 `localStorage` and `sessionStorage` sprawl

- **95** `localStorage` calls.
- **24 distinct static keys**, plus at least 4 dynamic-key families (`FeatureNudge.tsx:38-46`, `OnboardingChecklist.tsx:82-94`, `PlanWelcomeModal.tsx:79-88`, `StaffWelcomeModal.tsx:55`). The static keys span **three naming prefixes**: `qmova_*`, `qmover_*`, and a legacy `[parent]_*` prefix (for example `*_has_seen_tour`, `*_notifs_read`, `*_flow_positions_v5_${id}`).
- There are four "policies accepted" variants: `qmova_policies_accepted_v1`, `_v2`, `_${user.id}` and `_${userId}`.
- **6 `sessionStorage` keys**, including both `booking_state_${tenant.id}` and a legacy `bookingState` that is still read (`booking/[[...slug]].tsx:329`) and cleared (`:916`).
- **8 `document.cookie` writes.** These include visit access tokens in a non-HttpOnly `qmova_session` cookie (`booking/[[...slug]].tsx:163`, `booking/status.tsx:25-29`) and in the URL query `?tokens=` (`booking/[[...slug]].tsx:171-186`). Access tokens in URLs are visible in history, logs and referrers.
- There is no storage abstraction, no versioning strategy and no cleanup on logout beyond the auth keys.

### 3.5 Real-time: WebSocket, SSE and polling

**Seven separate socket clients** call `io(...)`: `SocketProvider.tsx` (file line 36), `useQueueSocket.ts:42` (dead), `customer/confirmation/[tokenId].tsx:74`, `customer/status/[id].tsx:229`, `tv/[tenantId].tsx:381`, `booking/[[...slug]].tsx:559` and `status/[tokenId].tsx:164`. There is **one SSE client** (`booking/status.tsx:247-315`).

They are configured inconsistently:

| Client | URL source | Reconnect policy | Room protocol | Extra polling |
|---|---|---|---|---|
| SocketProvider | `NEXT_PUBLIC_API_URL` or `getBackendUrl()` | Infinity attempts, 1–5 s | `joinTenantRoom` | none |
| customer/status | `NEXT_PUBLIC_API_URL` or `getBackendUrl()` | 10 attempts | `subscribeToVisit` | **15 s `setInterval`** (`:256-259`), plus focus refetch, plus a 15 s presence heartbeat through `useTicketTracker` |
| customer/confirmation | `getBackendUrl()` | 10 attempts | `subscribeToVisit` | **10 s `setInterval`** (`:103-106`) |
| _tenant/status | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BACKEND_URL` or **localhost** | default | `joinQueueRoom`, `joinVisitRoom` and `subscribeToVisit` | none |
| booking page | `NEXT_PUBLIC_API_URL` or **localhost** (`:518`) | default | **none**: listens to global events with no room join (`:575-578`) | n/a (dead, see 5.1) |
| TV | `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_API_URL` or localhost | Infinity | `joinTenantRoom` from an **anonymous public page** (`tv/[tenantId].tsx:388-393`) | 7 s rotation interval |
| public/ticket | none | n/a | n/a | **10 s `refetchInterval` only** (`public/ticket/[id].tsx:23`) |

Specific defects:

- **The event vocabulary is not agreed between frontend and backend.** `service-desk.tsx:1040-1062` subscribes to 19 event names, including both `VISIT_CALLED` and `visit_called`, and both `VISIT_UPDATED` and `visit_updated`. The TV page binds both cases (`tv/[tenantId].tsx:474-477`). Each event triggers **three** un-debounced invalidations (`service-desk.tsx:1029-1038`). A burst of 10 events therefore causes 30 refetches of today's full visit list. This is a frontend workaround forced by an inconsistent backend emit contract.
- **Double sources of truth:** sockets push, intervals poll, focus refetches, and SSE streams. None of them is designated authoritative, and none reconciles a missed-event window on reconnect.
- **Three base-URL strategies** (`getBackendUrl()`, which deliberately ignores `localhost` values at `lib/api.ts:133-138`; `NEXT_PUBLIC_API_URL`, which `next.config.ts:52` defaults to `http://localhost:3000`; and `NEXT_PUBLIC_WS_URL`) plus raw literals. If the env is missing in production, `fetchApi` self-heals from the hostname, but raw `fetch` call sites hit `localhost:3000`. Those sites are the booking slot and date fetches (`booking/[[...slug]].tsx:615-632, 644`), the status SSE (`booking/status.tsx:16, 275`) and the TV page (`tv/[tenantId].tsx:254`). That breaks customer booking silently.
- **SSE reconnect** (`booking/status.tsx:296-307`) relies on browser auto-retry plus a full reconnect on every `visibilitychange`, with no backoff and no last-event-id. The initial REST call and the stream race to set `visits`.
- **35 raw `fetch(` call sites in 18 files** bypass `fetchApi` (no auth header, no error normalisation). Example: `customer/status/[id].tsx:153-169` cancels an appointment with raw `fetch` and **never checks `res.ok`**, so a 4xx shows "Appointment cancelled".

### 3.6 Error boundaries

- **Root `ErrorBoundary`** (`components/ErrorBoundary.tsx:16-191`): detects chunk errors and auto-reloads after 3 s (`:37-51`). There is no reload-loop guard, so a persistently missing chunk reloads forever. It does **not report to Sentry**. `grep Sentry|captureException src` returns nothing, and there is no `instrumentation.ts`. The Sentry configs exist (`sentry.client.config.ts`), but `next.config.ts:69-75` uses placeholder `org: "your-sentry-org"` and `project: "your-sentry-project"`, so source-map upload cannot work. `tracesSampleRate: 1` (`sentry.client.config.ts:6`) would sample 100% of transactions if it did initialise. `UNVERIFIED`: whether the client SDK actually initialises under Next 16 with the webpack builder and no `instrumentation-client.ts`.
- A `BookingErrorBoundary` wraps the booking steps (`booking/[[...slug]].tsx:22`, closed at about `:2552`). That is the only feature-level boundary found.
- About 100 queries use `.catch(() => [])` or `.catch(() => null)` inside `queryFn` (for example `service-desk.tsx:903-906, 1002, 1008-1010, 1015, 1021`). Errors become empty lists, React Query's `isError` is never true, and the UI shows "no visits" during an outage.

---

## 4. Styling System and Asset Architecture

### 4.1 Tailwind v4 setup and token layer

- `postcss.config.mjs:1-7` uses only `@tailwindcss/postcss`. There is no `tailwind.config.*`, and `components.json:6-9` declares `config: ""` with CSS at `src/styles/globals.css` (632 lines).
- `globals.css:1-6` imports tailwind, typography, `tw-animate-css` and `shadcn/tailwind.css`, and declares the class-based `dark` variant.
- **The token layer is self-contradictory.** Inside one `@theme inline` block (`globals.css:44-168`), the shadcn semantic tokens are first mapped to CSS variables:
  - `--color-background: var(--background)` at `:50`
  - `--color-border: var(--border)` at `:70`
  - `--color-secondary: var(--secondary)` at `:77`
  - `--color-primary: var(--primary)` at `:79`
  - `--color-card: var(--card)` at `:83`

  They are then **redeclared as fixed hex** by a pasted "design system" block:
  - `--color-primary: #1571FF` at `:93`
  - `--color-border: #E4E4E7` at `:96`
  - `--color-secondary: #006c4a` at `:102`
  - `--color-card: #FFFFFF` at `:104`
  - `--color-background: #fbf8ff` at `:119`

  The later declaration wins, with these consequences:
  - `bg-card` (used by `components/ui/card.tsx:9`) is **always white, even in dark mode**. The `.dark { --card: ... }` override at `:186-224` is bypassed.
  - `bg-background` (used by `ui/input.tsx:10`, `ui/select.tsx:17` and the outline variant of `ui/button.tsx:13`) is always `#fbf8ff`.
  - `bg-secondary` in `ui/button.tsx:15` renders **dark green `#006c4a`** with `text-secondary-foreground` (zinc 900). That is a near-invisible label, while its hover state computes from `var(--secondary)` (zinc), so it visibly jumps.

  The shadcn primitives are therefore broken by the global token file. This explains why most code avoids them and hand-writes `dark:` variants.
- `generate_css.js` (97 lines, tracked in git) is a one-off converter from a Tailwind v3 `theme.extend.colors` object (`generate_css.js:1-40`) into the v4 tokens above. It is the origin of the duplicate block and should be deleted.
- `src/index.css` (27 lines of date-picker CSS) is **imported by nothing**, so it is dead. The booking page re-inlines about 35 lines of date-picker and phone-input CSS through a `<style>` tag in `<Head>` on every render (`booking/[[...slug]].tsx:981-1014`).

### 4.2 Dark and light architecture

Dark mode is implemented **per element** rather than through tokens:

- **9,786 `dark:` variant usages.**
- **17,934 hardcoded Tailwind palette colour utilities**: zinc 7,270, gray 2,915, indigo 1,812, emerald 1,731, amber 1,456, sky 624, red 614, blue 421, rose 348, slate 306, purple 235, orange 87.
- **5,333 semantic-token utilities** (`bg-primary`, `text-on-surface`, `bg-card` and similar).
- **171 arbitrary hex classes** (`bg-[#0a0a0a]` and similar) and **186 hex string literals** in TS/TSX.

The brand primary token is `#1571FF` (`globals.css:93`), but there are **1,675 `*-indigo-*` usages**, and every customer page falls back to `#4f46e5` (indigo-600) for tenant primary colour (`booking/[[...slug]].tsx:516`, `status/[tokenId].tsx:130`, `booking/status.tsx:379`, `api/manifest.ts:18` in file lines). Tokens exist but are not the system of record. A theme change is a find-and-replace across 160 components.

### 4.3 Fonts and icons

- `_document.tsx:9-10` loads **two render-blocking external stylesheets**: a variable icon font with full `wght 100..700` and `FILL 0..1` axes, and the sans plus mono webfonts (three weights each). They load on **every route, including customer booking**, with no `preconnect`, no `next/font` and no subsetting. On 3G that is an extra DNS, TLS and CSS round trip before first paint, followed by font files.
- `MarketingLayout.tsx:9-17, 52` *additionally* loads a different sans and mono pair through `next/font/google` and applies it with `className`. Marketing pages therefore download two sans families.
- `next/font` is used in exactly **1** file.
- **Two icon systems:** `lucide-react` (178 importing files) and the external ligature icon font (`material-symbols-outlined` used **157** times across **29** files, for example the `icon: "person_off"` strings at `service-desk.tsx:44-71`). Before the font loads, ligature icons render as their literal words (`person_off`), which is a CLS and FOUT source.

### 4.4 Animation and primitive consistency

- `framer-motion` is imported by **39 files** (151 `<motion.*>` elements). It is in the **root bundle** because the global `ErrorBoundary.tsx:3` and `MaintenanceOverlay.tsx:2` import it statically, and both are mounted in `AppProviders.tsx:77, 95`. Every route, including the lightest customer page, pays for framer-motion. `next.config.ts:36-38` lists it in `optimizePackageImports`, which helps tree-shaking but not the base cost of `motion`.
- **Modals:** there are **93 hand-rolled `fixed inset-0` overlays in 68 files**. Only **4 files** use the shadcn/base-ui `ui/dialog` primitive (`billing/DowngradeWarningModal.tsx`, `billing/PlanSelectModal.tsx`, `modals/ConfirmModal.tsx`, `modals/JoinWorkspaceModal.tsx`). `components/Modal.tsx` (31 lines) and `components/AlertDialog.tsx` (57 lines) are generic wrappers with **zero importers**. **Zero files** declare `role="dialog"` or `aria-modal` by hand, so 64 or more modals have no focus trap, no Escape handling standard and no screen-reader semantics. Only 14 use `createPortal`.
- **Primitives adoption:** `ui/button` has 13 importers versus **1,174 raw `<button>`**; `ui/input` has 2 importers versus **480 raw `<input>`**; `ui/select` has **0 importers** versus 101 raw `<select>`; `ui/card` has 3 importers. The shadcn layer is vestigial (Section 4.1 explains why).
- **Duplicate QR libraries:** `qrcode.react` (9 files) and `react-qr-code` (4 files).
- **Unused dependencies:** `driver.js` and `use-sound` have zero importers in `src/` by grep. The `Mermaid` component is wired into MDX (`docs/MDXComponents.tsx:2, 9`) with `securityLevel: 'loose'` (`docs/Mermaid.tsx:13-16`).

---

## 5. Frontend Performance and Optimization Audit

### 5.1 Bundle bloat: heavy libraries and `next/dynamic`

There are only **9 `dynamic()` calls in 5 files**: AdminLayout modals (`AdminLayout.tsx:20-25`), the command palette (`AppProviders.tsx:18`), the analytics chart (`dashboard/analytics.tsx:7`), and `react-qr-code` on two booking pages.

Everything else is static:

| Library | Static import sites (route impact) | Verdict |
|---|---|---|
| **jspdf + jspdf-autotable** | `lib/invoicePdf.ts:1-2`, imported statically by `customer/status/[id].tsx:46`, `customer/confirmation/[tokenId].tsx:33`, `dashboard/people/index.tsx`, `modals/InvoiceModal.tsx` | **Critical:** a PDF engine ships in the first load of customer status pages so that a rarely used "download invoice" button works. Use `await import('../lib/invoicePdf')` on click. |
| **Card-payment SDK** (`PaymentStep.tsx` imports) | `customer/status/[id].tsx:44`, `booking/[[...slug]].tsx:21`, `service-desk.tsx`, `CustomerDossierSidebar.tsx`, `pay/[paymentId].tsx` | Loads on booking step 1 even though payment is step 4.5. Should be dynamic. |
| **socket.io-client** | `booking/[[...slug]].tsx:7`, `status/[tokenId].tsx:12`, `customer/status/[id].tsx:7`, `customer/confirmation/[tokenId].tsx:6`, `tv`, `public/display` | On the booking page the only consumer is **dead code**. `tokens` is only ever set to `[]` (`:2534`), `setStep(6)` is never called, and step 6 is excluded from the `validSteps` guards (`:482, :507`). The effect at `:557-580`, the step-6 branch at `:2433-2550` and `handleCancel` at `:920-933` are unreachable, but the socket library is still in the bundle. |
| **react-datepicker plus CSS** | `booking/[[...slug]].tsx:16-17`, `people`, `analytics`, `ScheduleEditor` | Booking needs it only for appointment mode. Should be dynamic. |
| **react-phone-number-input plus CSS** | `booking/[[...slug]].tsx:9`, `checkin/index.tsx:6-7`, `ContactStep`, `ScannerInterface`, `CreateAppointmentModal`, `PhoneInput` | Ships large country metadata. Needed at the contact step only. |
| **html-to-image** | `booking/status.tsx:12` | Used only on a "download ticket" click (`:105-117`). Should be lazy. |
| **mermaid** | `docs/Mermaid.tsx:2` through `docs/MDXComponents.tsx:2` | Every docs page bundles mermaid (one of the heaviest libraries listed). Should be dynamic with `ssr:false`. `securityLevel: 'loose'` allows HTML in diagrams. |
| **@xyflow/react** | `settings/FlowBuilder.tsx`, statically imported by `journeys/[id].tsx` | Dashboard-only, but loaded with the 3,256-line page even when the builder tab is not open. |
| **emoji-picker-react** | `dashboard/inbox.tsx` (static) | Should open on demand. |
| **html5-qrcode** | `ScannerInterface.tsx` through `ScannerModal` and `dashboard/scan` | Acceptable on the scan route; `ScannerModal` should load it lazily. |
| **recharts** | `charts/VisitsAreaChart` (dynamic, **good**); `super-admin/analytics/index.tsx` (static) | Mixed. |
| **react-confetti** | `onboarding/index.tsx`, `PlanWelcomeModal.tsx` | Cosmetic, should be lazy. |
| **framer-motion** | Root (Section 4.4) plus 37 more files | In `_app`. Use `LazyMotion` with `m.*`, or CSS transitions on customer routes. |

`UNVERIFIED`: actual chunk sizes. There is no production `.next/` build to measure (only `.next/dev` exists), and I was instructed not to build.

### 5.2 Heavy client-only pages and re-render hot spots

- **`service-desk.tsx:456-463`**: `setInterval(() => setActiveServiceTick(t => t + 1), 1000)` re-renders the entire 4,782-line component **every second**. A second 1 s interval runs at `:537`, and a 30 s counter at `:944-946`. With 0 `React.memo` in the codebase, all children re-render too, including the visit pool lists, modals and the chat panel. On a mid-range reception tablet this is a constant CPU drain. The tick should live in a tiny `<ElapsedTimer start=... />` leaf.
- `status/[tokenId].tsx:216-220` runs a 1 s countdown that re-renders the whole status page. `tv/[tenantId].tsx:86` runs a 1 s clock that re-renders the whole TV page.
- **21 `setInterval` sites** in total.
- The booking page keeps 33 `useState` occurrences in one component, so every keystroke in the name or phone fields re-renders all 2,597 lines of JSX. The persistence effect (`:244-261`) also writes `sessionStorage` on every keystroke.

### 5.3 Unpaginated and over-fetching

- `dashboard/people/index.tsx:146-151` fetches `/visits?...&limit=1000`. `:156-163` fetches **the same 1,000 rows again** with `rating=reviewed`, just to compute `.length` for a badge (`:164`).
- `people/index.tsx:166-178` declares `useInfiniteQuery` for customers, but **`fetchNextPage` is never called** (grep finds no `fetchNextPage` or `hasNextPage`). Only the first 100 customers are ever loaded, while the code comment promises "all-time merge". This is a silent correctness bug.
- `service-desk.tsx:900-906` fetches all of today's visits with no pagination and refetches it in full on every socket event (Section 3.5).
- There are only **2 `useInfiniteQuery`** usages and **0 virtualised lists** (no `react-window` or `@tanstack/react-virtual`).

### 5.4 `next/image` versus `<img>`

- 29 `<Image>` usages versus 17 raw `<img>` in 13 files.
- **The tenant logo is broken.** `next.config.ts:40-47` allows `remotePatterns` only for one avatar-placeholder host. Tenant logos are arbitrary URLs. They are uploaded to the backend (`settings/experience.tsx:114-121`) or pasted, including auto-converted file-sharing links (`settings/experience.tsx:448-458`). They are rendered through optimised `next/image` on:
  - `booking/[[...slug]].tsx:1040`
  - `booking/status.tsx:494`
  - `status/[tokenId].tsx:302`
  - `customer/confirmation/[tokenId].tsx:454`
  - `customer/status/[id].tsx:578`

  In development this throws "hostname not configured". In production the image optimiser rejects it, so the logo does not render. Only `tv/[tenantId].tsx:574` passes `unoptimized`. `UNVERIFIED`: whether the backend returns same-origin relative logo URLs for uploads. Pasted external URLs are definitely affected.
- `priority` is set on header logos (`booking/[[...slug]].tsx:1035-1040`), which is correct intent.

### 5.5 PWA and service worker

- `next.config.ts:7-24`: `@ducanh2912/next-pwa` with `register: true` and `skipWaiting: true` (behind a `@ts-expect-error`).
- The **generated** `public/sw.js`, `workbox-*.js`, `worker-*.js` and their `.map` files are **committed to git** (`git ls-files public` lists them). They are not gitignored. The committed SW references a stale build ID (`/_next/static/0tZu-x6AS5b3tPwguAYwZ/_buildManifest.js` in `public/sw.js`), which is noise in every diff.
- **The precache list contains 274 entries, including 227 JS chunks** (`grep -o '{url:"/_next/static/chunks/' public/sw.js | wc -l`). Because the SW registers on every route, a customer who opens a booking link on a low-end Android phone over 3G triggers a background download of **every chunk in the app**: the dashboard, the super-admin area, the PDF engine and the flow builder. This competes for bandwidth with the page they are actually using, and can burn their data. The fix is to precache only the customer shell, or to scope SW registration to `/_tenant/*` and the dashboard, using runtime caching for the rest.
- `public/manifest.json:1-9` has **no `icons`**, so the app is not installable. `public/icons/` **does not exist**, so the push notification `icon` and `badge` paths (`worker/index.ts`, around lines 11-12) return 404.
- The dynamic per-tenant manifest (`api/manifest.ts`) is never linked (Section 1.3).
- `useTicketTracker.ts:41-56` awaits `navigator.serviceWorker.ready`. In development the PWA is disabled (`next.config.ts:9`), so no SW exists and `ready` never resolves, which makes the push opt-in untestable locally.
- The update UX (`AppProviders.tsx:47-74`) is sound in principle, but it races `skipWaiting: true` (`next.config.ts:12`). With auto-skip, the `waiting` toast rarely appears, and clients can run mixed-version chunks. That is the very `ChunkLoadError` path the error boundary then reloads on.

### 5.6 Core Web Vitals risk on low-end Android over 3G/4G (ZA, IN)

Estimates are from static reading. `UNVERIFIED` without a lab run.

| Page | LCP | INP | CLS | Key evidence |
|---|---|---|---|---|
| Tenant booking `/_tenant/[sub]/booking` | **High risk.** SSR waterfall with no CDN cache (`:88-114`), two render-blocking external CSS files (`_document.tsx:9-10`), the root bundle with framer-motion, plus PaymentStep, the payment SDK, react-datepicker, phone-input and socket.io statically | **High.** A 2,597-line single component re-renders per keystroke. `sessionStorage` writes per keystroke (`:244-261`). | **Medium-high.** The geo check runs after hydration through a third-party IP service (`lib/country-codes.ts:169-172`) and can swap the whole page to "Unavailable" (`:263-277`, `:950-958`). The `x-vercel-ip-country`-style edge header is already passed as `ipCountry` (`:108`) but the client still calls out. Icon-font ligature text reflows. Logo images can fail (5.4). |
| Status pass (all four variants) | **High.** CSR-only spinner, then the tenant fetch, then the visit fetch. jspdf and the payment SDK load on `customer/status`. | **Medium.** 1 s countdowns re-render the full page. | Medium |
| Check-in `/_tenant/[sub]/checkin` | Medium. SSR tenant (`checkin/index.tsx:15-28`), but phone-input and framer-motion are static. | Low-medium | Medium. The same post-hydration country detection (`:65-69`). |
| Any first visit | The SW precaches 227 chunks during the session (5.5) | | |

The top three quick wins, all within Pages Router:

1. Make jspdf, the payment SDK, socket.io, react-datepicker, phone-input and html-to-image dynamic, and delete the dead booking step-6 code.
2. Replace the external font and icon-font links with `next/font/local`, subset the icon font, or drop it for lucide.
3. Add `Cache-Control: s-maxage=60, stale-while-revalidate=300` to the booking `getServerSideProps`, server-render the status shell, and restrict the SW precache.

---

## 6. Frontend Over-Engineering vs. Under-Engineering

| # | Over-engineered (complexity without payoff) | Proof |
|---|---|---|
| O1 | A hand-built HTTP proxy with header and stream handling that **no client calls** | `pages/api/[...path].ts:1-88`; no `/api/` references in `src` |
| O2 | A custom reconnect and backoff layer on top of socket.io's own reconnect, in a hook nobody imports | `hooks/useQueueSocket.ts:4-81` |
| O3 | A 19-event subscription list that compensates for an inconsistent emit contract instead of fixing it | `service-desk.tsx:1040-1062` |
| O4 | Triple token persistence (localStorage global, localStorage per tenant, cookie) plus a URL query | `booking/status.tsx:31-83`, `booking/[[...slug]].tsx:149-187` |
| O5 | A custom `ThemeProvider` re-implementing `next-themes`, which is already a dependency, without its FOUC protection | `ThemeProvider.tsx` (file lines 20-53); `package.json` lists `next-themes` |
| O6 | Fractional step numbers (`3.5`, `4.5`) with hand-written history `pushState` and `popstate` sync, plus two corrective guard effects | `booking/[[...slug]].tsx:437-511` |
| O7 | Label-normalisation heuristics for DOB and age synonyms in the submit path | `booking/[[...slug]].tsx:829-855` |
| O8 | A PWA that precaches the entire app for anonymous customers | `public/sw.js` (227 chunk entries); `next.config.ts:7-24` |
| O9 | Middleware performing network I/O per request for redirects and admin checks | `middleware.ts:164-179, 274-301` |

| # | Under-engineered (missing foundation) | Proof |
|---|---|---|
| U1 | No query-key factory; the same endpoint under 2–5 keys; 9 invalidations of a key that does not exist | `service-desk.tsx:121, 821, 1308`; `journeys/[id].tsx:639` vs `LocationContext.tsx` file line 28 |
| U2 | `QueryClient` with zero defaults, stacked on `fetchApi` retries, including non-idempotent POSTs | `AppProviders.tsx:45`; `lib/api.ts:74-104` |
| U3 | Caller `AbortSignal` silently overwritten | `lib/api.ts:204-213` |
| U4 | Errors swallowed into empty arrays in `queryFn` | `service-desk.tsx:903-906, 1002, 1008-1010, 1015, 1021` |
| U5 | No optimistic updates (`onMutate` = 0) on a high-frequency operator console | grep count; `service-desk.tsx:1395-1404` |
| U6 | The type system disabled through an alias (486) plus raw `any` (713) and `ignoreBuildErrors` | `types/global.d.ts:1-5`; `next.config.ts:48-50` |
| U7 | No shared status-pass component across 4 pages totalling 4,717 lines | Section 1.4 |
| U8 | Primitives unused: 93 hand-rolled overlays, 0 `aria-modal`, `ui/select` with 0 importers | Section 4.4 |
| U9 | Global token file breaks the shadcn primitives (duplicate `@theme` keys) | `globals.css:79/93`, `:83/104`, `:77/102`, `:50/119` |
| U10 | No pagination: `limit=1000` twice; infinite query never advances | `people/index.tsx:146-178` |
| U11 | Whole-page 1 s re-render timers with 0 memoisation | `service-desk.tsx:456-463, 537`; `status/[tokenId].tsx:216-220` |
| U12 | Static import of heavy libraries on customer routes | `customer/status/[id].tsx:44-46`; `booking/[[...slug]].tsx:7, 16, 21` |
| U13 | Fail-open super-admin middleware and a JS-readable session cookie | `middleware.ts:251-261, 298-303`; `lib/api.ts:65-72` |
| U14 | Error monitoring not wired: no `captureException`, placeholder org and project | `next.config.ts:69-75`; grep `Sentry` in `src` = 0 |
| U15 | `JSON.stringify` of tenant-controlled strings inside an inline `<script>` without `<` escaping | `booking/[[...slug]].tsx:968-980` (`tenant.name`, service names). A name containing `</script>` breaks out. |
| U16 | Raw HTML blog body rendered unsanitised | `blog/[slug].tsx:160` (`dangerouslySetInnerHTML={{ __html: blog.content }}`) |

---

## 7. Calibrated Frontend Engineering Score

### **3.5 / 10: structural flaws**

**Why not lower (0–2 is "broken"):**

- It type-checks cleanly (`tsc` exit 0, even if hollowed by `any`).
- There is one central `fetchApi` with request IDs, 401 routing and maintenance events (`lib/api.ts:172-282`).
- React Query is used broadly (462 keys).
- The shell-level routing pattern is sane: `getLayout` on 10 pages, and tenant rewrites through middleware.
- Some intentional performance work exists: lazy `socket.io-client` in `SocketProvider`, dynamic AdminLayout modals, dynamic charts, and the idempotency key on booking.
- `UIContext` and `usePlan` are cleanly built.
- Customer booking is at least SSR'd.

**Why not 5–6 ("works but carries debt"):**

- The debt is **structural, not cosmetic**. There is no domain or data layer. Four parallel status implementations disagree on protocol. Three base-URL resolution strategies exist, and some fall back to `localhost` in production paths. The token file breaks the very primitives the project adopted. Type safety is disabled by alias.
- Real-time state has no single source of truth (sockets, polling, SSE and focus refetch all at once), and missed-event recovery is absent.
- The conversion-critical surface carries **provable** defects: dead code shipping in the booking bundle, tenant logos broken by the image config, a 227-chunk precache, render-blocking external fonts, a jspdf payload on status pages, and a silent `localhost` fallback for raw `fetch` call sites.
- The largest operator screen re-renders 4,782 lines every second.
- Error telemetry is effectively absent.

### Salvageability verdict

**Incremental strangler refactor inside the same Next.js app. Not a clean-sheet rebuild.**

A rewrite would throw away a large amount of working, product-specific behaviour (step flows, payment returns, OTP and recovery, plan gating, industry configuration) that is poorly structured but functionally correct in most paths. The router does not need replacing. The defects are local and extractable.

Suggested strangler order:

1. **Foundation (week 1–2):**
   - Remove `ignoreBuildErrors`.
   - Fix the duplicate `@theme` keys in `globals.css`.
   - Set `QueryClient` defaults (`staleTime` 30 s, `retry` 1, no retry for mutations), stop `fetchApi` retrying POSTs, and honour the caller's `signal`.
   - Make one `getBackendUrl()` the only URL source and ban raw `fetch` through lint.
   - Wire Sentry properly.
   - Delete dead code: the API proxy, `hello.ts`, `useQueueSocket`, `useShareInvite`, `Modal.tsx`, `AlertDialog.tsx`, `api-error.ts`, `index.css`, `generate_css.js`, the `.patch` file, the booking step 6 code, and the committed SW artifacts.
2. **Data layer (weeks 2–4):**
   - A `queryKeys` factory plus typed endpoint modules (`api/visits.ts`, `api/tenant.ts` and so on), using the shared workspace package types.
   - A `useVisitRealtime` hook (one socket per tab through `SocketProvider`, room-scoped, invalidating on reconnect, debounced) to replace seven `io()` sites.
   - Agree the event enum with the backend.
3. **Customer surface (weeks 3–6):**
   - One `<VisitStatusView>` consumed by all four status routes. Reduce those routes to redirects plus one canonical page.
   - Split the booking page into `useBookingMachine` (a reducer with named states) plus the existing `LocationStep`, `ServiceStep` and `ContactStep` components and `PaymentStep` (dynamic).
   - Add a server-rendered status shell, local fonts and a scoped SW.
   - Only then consider moving `/_tenant/*` to an App Router island.
4. **Operator surface (ongoing):** carve `service-desk.tsx` into `VisitPool`, `PipelineColumn`, `VisitDetailsPanel` and `ElapsedTimer` leaves, add optimistic mutations for call, start and complete, and migrate hand-rolled modals to `ui/dialog`.

**Reusable assets (keep and harden):**

- `src/lib/api.ts`: `fetchApi`, `getBackendUrl`, `ApiError`, the maintenance events. Fix the retry and signal behaviour; keep the shape.
- `src/components/UIContext.tsx` as is. `LocationContext.tsx` and `SocketProvider.tsx` (concept and lazy import); collapse their effects.
- `src/components/AuthContext.tsx`: keep the API, re-implement it on `useQuery(['auth','me'])`.
- `src/hooks/usePlan.ts`, `src/hooks/useTicketTracker.ts` (web push, wake lock, presence) and `src/hooks/useWhatsapp.ts` (`UNVERIFIED` beyond its refetch config at `:61-78`).
- `src/components/booking/{LocationStep,ServiceStep,ContactStep,PaymentStep,BookingErrorBoundary}.tsx`, the already-extracted step components.
- `src/lib/{calendarExport,country-codes,invoicePdf,utils}.ts`. Load `invoicePdf` lazily, and make `country-codes` prefer the edge geo header over the third-party lookup.
- `src/middleware.ts`: the tenant resolution core at `:28-88` and `:116-124`, after removing the hardcoded domains, the network calls and the fail-open branch.
- `worker/index.ts`: the push and notification-click handlers.
- `components/ui/*` (base-ui based), once the token file is fixed.

---

## Audit Coverage

**Read in full:**
- `src/middleware.ts`, `src/pages/api/[...path].ts`, `src/pages/api/keep-alive.ts`, `src/pages/api/manifest.ts`, `src/pages/api/hello.ts`
- `src/pages/_app.tsx`, `src/pages/_document.tsx`, `src/index.css`
- `src/lib/api.ts`, `src/lib/api-error.ts`, `src/types/global.d.ts` (header), `src/types/api.ts`
- `src/components/AppProviders.tsx`, `ThemeProvider.tsx`, `AuthContext.tsx`, `LocationContext.tsx`, `SocketProvider.tsx`, `UIContext.tsx`, `TrackingProvider.tsx`, `Modal.tsx`
- `src/hooks/useQueueSocket.ts`
- `src/pages/_tenant/[subdomain]/tv/[tenantId].tsx`, `src/pages/book/[tenantId]/index.tsx`, `src/pages/_tenant/[subdomain]/index.tsx`, `src/pages/staff-desk/[token].tsx`
- `next.config.ts`, `postcss.config.mjs`, `vercel.json`, `tsconfig.json`, `eslint.config.mjs`, `components.json`, `sentry.client.config.ts`, `package.json`, `public/manifest.json`

**Read in chunks:**
- `src/pages/_tenant/[subdomain]/booking/[[...slug]].tsx`: 1–1048, 2428–2560, plus targeted greps
- `src/pages/_tenant/[subdomain]/booking/status.tsx`: 1–400
- `src/pages/_tenant/[subdomain]/status/[tokenId].tsx`: 1–260
- `src/pages/customer/status/[id].tsx`: 1–330
- `src/pages/customer/confirmation/[tokenId].tsx`: 60–140
- `src/pages/_tenant/[subdomain]/checkin/index.tsx`: 1–80
- `src/pages/public/ticket/[id].tsx`: 1–70
- `src/pages/dashboard/service-desk.tsx`: 1–92, 359–520, 896–1068, plus a line map of all queries, mutations, sockets and intervals
- `src/pages/dashboard/people/index.tsx`: 140–182
- `src/pages/onboarding/index.tsx`: 1055–1110, plus the effect line map
- `src/pages/tv/[tenantId].tsx`: 240–256, 370–400
- `src/components/AdminLayout.tsx`: 1–60, plus the effect and query line map
- `src/components/ErrorBoundary.tsx`: 1–80
- `src/components/GlobalCommandPalette.tsx`: 1–50
- `src/components/settings/experience.tsx`: 110–135, 440–465
- `src/hooks/usePlan.ts`: 1–80
- `src/hooks/useTicketTracker.ts`: 30–70, 150–197
- `src/lib/country-codes.ts`: 139–200
- `src/styles/globals.css`: 1–375, plus a line map
- `generate_css.js`: 1–40
- `worker/index.ts`: 1–55
- `public/sw.js`: header plus route and precache greps
- `components/ui/{button,card,dialog,input,select}.tsx`: class lines
- `src/pages/onboarding/index.tsx.patch`: 1–30

**Metric-only (grep and wc):** all of `src/` for hooks, `any`, `eslint-disable`, query keys, invalidations, storage keys, colour utilities, modals, primitives, `next/dynamic`, heavy-library imports, `io()` sites, `setInterval`, raw `fetch`, `<img>`/`<Image>`, `dangerouslySetInnerHTML`, `next/font`, the icon font and tests. Plus a read-only `tsc --noEmit --incremental false` run with 0 errors.

## UNVERIFIED

- Actual JS chunk sizes per route and the total precache byte weight. There was no production build; I only counted 227 precached chunks.
- Lab or field Core Web Vitals. All CWV risk ratings are static estimates.
- Whether ingress strips `x-forwarded-host` (tenant-spoofing exposure in `middleware.ts:32`).
- Whether the `_next/data` rewrite block (`middleware.ts:91-113`) is reachable under Next 16 URL normalisation.
- Whether Sentry client, server or edge actually initialises with this Next 16 webpack setup and no `instrumentation.ts`.
- Whether uploaded tenant logos are returned as same-origin relative URLs (which would avoid the `next/image` host failure for uploads; pasted external URLs are affected regardless).
- The backend SSE heartbeat interval relative to the proxy's 30 s idle timeout.
- Whether tenant-room socket events joined from the anonymous TV page (`tv/[tenantId].tsx:388-393`) carry PII. That is a backend payload question.
- Exact behaviour of the next-pwa `skipWaiting` and `waiting` toast interaction at runtime.
- Contents not opened: the remainder of `journeys/[id].tsx`, `super-admin/tenants/[id].tsx`, `ScannerInterface.tsx`, `inbox.tsx`, `ServiceInPageEditor.tsx`, `settings/billing.tsx`, `ServiceModal.tsx`, `MatrixCalendar.tsx`, `VisitDrawer.tsx`, `FlowBuilder.tsx`, `PaymentStep.tsx` (beyond the export lines) and `kiosk/[tenantId].tsx`. Their rows in Section 2.1 are grep metrics only.
- `useWhatsapp.ts` beyond its `refetchInterval` lines. `driver.js` and `use-sound` usage outside `src/`.
