# Public, Auth, Policy & Marketing Pages — Deep Audit & Theme Upgrade Plan

## 1. Visual & Code Audit Findings (22 Pages)

All public-facing pages outside `/dashboard`, `/super-admin`, `/tv`, `/kiosk`, and tenant customer-flow pages were audited against the new Qmova landing design system (`SiteShell`, `.qmova-landing`, deep night `#06141D`–`#0A1E2B`, warm paper `#FFFFFF`, moon `#F3F6F8`, marigold `#F5A623` CTAs, **Instrument Serif** display headings, **Plus Jakarta Sans** body).

| Page Group | Current Shell / State | Issues Found | Rating | Upgrade Action |
|---|---|---|---|---|
| **`/login`, `/register`** | Custom light split panel | Pale lavender/mint CSS blur left panel, royal blue `#1D4ED8` CTA, old typography, no editorial imagery. | **5/10** | Build shared **`AuthSplitShell`** with new dusk/night architectural WebP art, white **Instrument Serif** headline, marigold primary CTA, clean refined card on moon surface. |
| **`/auth/forgot-password`** | Legacy `bg-black` + purple/indigo neon blobs | Completely mismatched dark neon theme from v1. | **3/10** | Migrate to **`AuthSplitShell`** (`login-bg.webp`) with marigold primary button. |
| **`/join`** | Plain dashboard `bg-canvas` card | Disconnected from landing/auth aesthetic. | **6/10** | Wrap in clean `.qmova-landing` moon/night frame with marigold CTA & serif heading. |
| **`/404`** | Plain `bg-canvas` + blue blobs, hardcoded `/dashboard/service-desk` | Doesn't match landing site or public visitors. | **5/10** | Upgrade to `.qmova-landing` night-meadow serif 404 with marigold Home CTA & Support link. |
| **All 7 Policy Pages** (`/privacy`, `/terms`, `/cookies`, `/refund-policy`, `/security`, `/trust`, `/data-request`) | `MarketingLayout` + `prose-indigo` + `MDXComponents` | **`rehypeAutolinkHeadings { behavior: 'wrap' }` wraps every `<h1>`/`<h2>`/`<h3>` in `<a>`**, and `MDXComponents` styles all `<a>` as `text-indigo-400 hover:underline` → **giant underlined blue headings**! | **3/10** | Build shared **`LegalDocumentShell`**: dark night hero header band with Instrument Serif title + metadata pill, clean moon/paper container with refined `.qi-legal-prose` typography (`#0A1E2B` ink, `#C97F06` marigold links, zero underlined headings), quick legal navigation pills. |
| **`/docs/[[...slug]]`** | `MarketingLayout` (light!) + `text-white` + `prose-invert prose-indigo` | **Broken contrast**: white headings and dark-mode prose rendered inside a **light** `SiteShell`! | **2/10** | Switch `DocsLayout` & `docs/[[...slug]].tsx` to clean light `.qi-ground-paper` + `#0A1E2B` ink + Instrument Serif `<h1>` + marigold active/link styling. |
| **`/blog`, `/blog/[slug]`** | Legacy custom `bg-[#09090b]` nav + custom dark page | Ignores `SiteShell`, uses old white pill nav, missing `LandingFooter`, indigo radial glow. | **4/10** | Migrate both to `SiteShell` (`clearNav` on dark hero), Instrument Serif titles, refined paper reading column & clean cards. |
| **`/book-demo`, `/contact`** | `MarketingLayout` + **36 / 26** old blue/purple classes | Blue/purple glow blurs, blue pills, blue buttons instead of marigold & night/moon theme. | **5/10** | Re-theme onto dark night hero band + moon/paper split layout with `.qi-card`, `.qi-field`, and `.qm-btn-primary` (marigold). |
| **`/support`, `/changelog`, `/about`** | `MarketingLayout` + old blue/rose/purple accents | Gradient rose/sky `<h1>` on `/about`, sky focus/blue badges on `/support` & `/changelog`. | **5.5/10** | Re-theme to night hero + moon/paper cards, serif accents, marigold highlights, clean badges. |
| **`/pricing`, `/status`** | Already on `SiteShell` | `/pricing` has 3 minor `#0B1221` / `#1D4ED8` leftovers. `/status` is already 10/10 target reference. | **9/10** | Align `/pricing` FAQ heading & link to `.qh-display` & `.qh-link`. |

## 2. Implementation Architecture (Shared, Zero Duplication)
1. **`frontend/src/components/auth/AuthSplitShell.tsx`** — Shared 50/50 split-screen auth frame using `/media/auth/login-bg.webp` & `/media/auth/register-bg.webp`, dark night gradient scrim, white Qmova wordmark, Instrument Serif headline with marigold italic accent, trust bullets, crisp form card on `#F3F6F8` moon canvas.
2. **`frontend/src/components/legal/LegalDocumentShell.tsx`** — Shared dark night hero band + quick policy switcher + centered readable `.qi-legal-prose` document column (reused by all 7 policy pages).
3. **CSS Tokens (`frontend/src/styles/globals.css`)** — Add `.qi-legal-prose` (refined serif headings, readable `16px`/`1.75` ink body, subtle dividers, amber/marigold inline links, clean tables) and `.auth-input` / `.auth-btn-primary` helpers under `.qmova-landing`.
4. **Fix `MDXComponents.tsx` & `rehypeAutolinkHeadings`** — Replace `behavior: 'wrap'` heading blue links with crisp non-blue anchor headings.
5. **Re-theme remaining pages** — `/about`, `/book-demo`, `/contact`, `/support`, `/changelog`, `/blog`, `/blog/[slug]`, `/docs`, `/pricing`, `/join`, `/404`.
6. **Verify** — ESLint, TypeScript, production `next build`, and visual Playwright inspection of `/login`, `/register`, `/privacy`, `/contact`, `/book-demo`, `/about`.

