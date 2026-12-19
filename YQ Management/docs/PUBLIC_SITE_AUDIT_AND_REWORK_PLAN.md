# Public site audit and rework plan

**Date:** 2026-12-19
**Scope:** every public page except the home page (`/`), which was rebuilt in the "night meadow" theme and is the reference for everything here.
**Status:** audit, research, brainstorm and plan only. Nothing in this document has been built.
**Audience:** the person or agent who will implement it. Sections 6 to 12 are written so they can be executed without the conversation that produced them.

---

## 0. Read this first

### What the owner asked for

1. Rate and deeply audit every public page other than `/`.
2. Rework the **features page** completely: lead with the features competitors do not have, explain return on investment, and make the visuals (pictures, vectors, backgrounds, gradients) excellent.
3. Rework the **per-industry pages** end to end: an industry photo or film in each hero, a structure built around the real buyer in that industry, better type, copy and styling, in the home page's family but tuned to each industry's mood.
4. **Drop the schools page. Add an event organizers page.**
5. Use free, no-attribution, watermark-free stock photos, and where possible short montage films (4 to 5 cuts, 10 to 20 seconds) in the hero.

### Rules the implementer must keep

- **Next.js 16, Pages Router.** `frontend/AGENTS.md` says the APIs differ from older versions: read the relevant guide under `node_modules/next/dist/docs/` before using any Next API (fonts, images, redirects, `getStaticProps`).
- **No invented proof.** No made-up customer counts, testimonials, logos, uptime figures or percentages. A number may appear only if it is (a) computed from the visitor's own inputs, (b) a plan limit or price read from the product, or (c) a sourced benchmark shown with its source. Section 11 lists every claim to remove.
- **Product wording, not plumbing.** Never show "Baileys", "Evolution", "SES", "outbox", "webhook worker" or similar to buyers (project rule `qmova-ux-rules`).
- **Mobile first.** 390 × 844 is the primary viewport: inputs at 16 px or larger, tap targets at 44 px or larger, no horizontal scroll.
- **Do not touch** production deploys, `prisma db push`, or the dashboard design tokens. All public-site styling stays scoped under `.qmova-landing` in `frontend/src/styles/globals.css`.
- **Keep `--font-display` as it is** (Geist). Dashboard and auth pages bold it. The public display face is applied through the `.qh-display` class only.
- Commit only when the owner asks. Never push.

### Where the reference lives

| Thing | File |
| --- | --- |
| Theme tokens and `qh-` classes | `frontend/src/styles/globals.css` (block headed "NIGHT MEADOW DESIGN SYSTEM") |
| Film hero (load rules, pause button, reduced motion) | `frontend/src/components/landing/home/Hero.tsx` |
| Product pictures drawn in HTML | `frontend/src/components/landing/home/ProductTabs.tsx` |
| Section patterns (night band, tabs, FAQ, final call to action) | `frontend/src/components/landing/home/Sections.tsx` |
| Page frame, header, footer | `frontend/src/components/landing/{SiteShell,Navbar,LandingFooter}.tsx` |
| Industry list used by nav, footer and home | `frontend/src/config/qmova-landing-assets.ts` |
| Real journey templates per industry | `backend/src/service-flow/industry-templates.ts` |

---

## 1. Scorecard

Method: full-page screenshots at 1440 × 900 and 390 × 844 of 20 routes on the local stack, a read of each page's source, a search of the copy for claims, and automated mobile checks (overflow, tap-target height, input font size). Scores are my judgement against the new home page as a 10.

| Page | Score | Look | Copy | Honesty | Matches home | Mobile | Worst problem |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/docs` | **2.0** | 2 | 5 | 8 | 1 | 2 | White text on a light page: the article body is unreadable |
| `/blog`, `/blog/[slug]` | **3.0** | 4 | 3 | 8 | 0 | 5 | Separate dark site with its own header and footer; empty |
| `/for/*` (7 pages) | **3.5** | 4 | 3 | 3 | 4 | 6 | About 260 words, no picture, search-phrase headline, unsourced "40%" and "$3,000+" |
| `/status` | **3.5** | 6 | 5 | 1 | 4 | 5 | Uptime figures, latencies and incident history are hard-coded, not measured |
| `/features` | **4.5** | 5 | 4 | 4 | 3 | 6 | Seven equal feature rows, no journeys, no payments, no ROI, old blue style |
| `/about` | **5.0** | 5 | 5 | 7 | 3 | 7 | Gradient headline, generic values, no people, no photos |
| `/changelog` | **5.0** | 6 | 5 | 5 | 4 | 4 | Engineering jargon ("Baileys gateway", "KDS"), ten small tap targets |
| `/support` | **5.0** | 5 | 5 | 7 | 4 | 7 | Search box and four answers only; no route into the docs |
| `/contact` | **5.5** | 6 | 5 | 3 | 4 | 5 | Promises a "guaranteed response under 1 business hour" and a "24/7 incident desk" |
| `/book-demo` | **5.5** | 6 | 5 | 4 | 4 | 5 | "99.99% SLA", "enterprise solutions architect"; eight inputs under 16 px |
| Legal (`/security`, `/privacy`, …) | **5.0** | 5 | 7 | 8 | 4 | 5 | 38,000 px single column; every section heading is an `h1` |
| `/login` | **6.0** | 6 | 6 | 8 | 5 | 5 | Blue button and pastel blobs from the old theme; seven small tap targets |
| `/register` | **6.0** | 6 | 5 | 5 | 5 | 5 | "Join hundreds of businesses" (unverified); eleven small tap targets |
| `/pricing` | **8.0** | 8 | 8 | 8 | 9 | 8 | Already restyled; questions block and one chip still old |

Weighted view: the two pages that carry the buying decision after the home page (features and industry) are the weakest persuasive pages on the site, and three pages (`/docs`, `/status`, `/blog`) are actively harmful to trust.

---

## 2. Findings

### 2.1 Defects to fix whatever else happens (P0)

| # | Where | Evidence | Fix |
| --- | --- | --- | --- |
| P0-1 | `/docs/*` | `pages/docs/[[...slug]].tsx:72` uses `prose prose-invert`; `components/docs/*` use `text-white`, `text-zinc-400`, `bg-zinc-900`. The frame is now light, so headings and body are white on near-white. Confirmed in desktop and mobile screenshots. | Re-skin the docs components for the light frame (section 8.3). |
| P0-2 | `/status` | `pages/status/index.tsx:14-22` hard-codes eight components with latencies and uptime ("99.99%", "100.0%"); line 134 prints "99.98% Uptime"; lines 196-215 describe maintenance "across all European and US regions". Only one real call exists: `fetchApi('/health')` at line 36. | Show only what is measured (section 8.4). |
| P0-3 | `/for/clinics` and others | `[vertical].tsx:40` "Reduce patient walk-outs and no-shows by 40%", `:43` "Save $3,000+ per location", `:97` "Cut branch queue infrastructure costs by up to 80%", hero chips "80% Lower Cost vs Kiosks". No source. | Remove. Replace with the visitor-input estimator and sourced benchmarks (section 7.5). |
| P0-4 | Site-wide | "0% commission" in `Navbar.tsx:72`, `qmova-landing-assets.ts:41`, and "zero commissions" in `pages/index.tsx:31`. The product has a platform fee on online customer payments (`TenantTakeRate`, 5.00% fallback shown in Settings → Payments). | Owner decision D1 in section 13. Until decided, remove the phrase. |
| P0-5 | `/contact`, `/book-demo`, `/register`, `/features` | "guaranteed response under 1 business hour", "24/7 technical incident desk", "99.99% SLA", "Join hundreds of businesses", "Join hundreds of clinics, salons, and retail venues saving up to 80%". | Remove or replace with facts the owner confirms (D2). |
| P0-6 | `/changelog`, `/book-demo`, `/status` | "WhatsApp Baileys" appears in buyer-facing copy. It names an unofficial WhatsApp library. | Say "WhatsApp" only. |
| P0-7 | `/contact`, `/book-demo` | Six and eight form controls render under 16 px on a phone, which makes iOS Safari zoom the page on focus. | `text-base sm:text-sm` on inputs, selects and textareas. |

### 2.2 Structural findings

1. **Three visual languages are still live.** Home and pricing are night meadow. Features, industry, about, contact, demo, support, status and changelog use the previous light style (bold sans headlines, blue buttons, pastel chips, purple and sky gradients). Blog is a separate dark site with its own navigation ("Features / Pricing / About Us", "Sign Up").
2. **Industry pages are one template with word swaps.** Hero, four benefit rows, five feature bullets, a "launch in under 3 minutes" band. Same three chips on every industry. Nothing in them shows that Qmova understands a clinic differently from a restaurant.
3. **The H1s are search phrases, not sentences.** "Enterprise Queue Management & Teller Routing for Banks & Financial Branches". These belong in `<title>` and the meta description. The on-page headline has to speak to the buyer.
4. **The features page hides the product's real advantages.** It gives equal weight to seven items and never mentions multi-step journeys, deposits and no-show fees, the notification order that saves WhatsApp cost, staff desks, own-domain booking, or privacy modes on the lobby screen. Those are exactly what a queue app or a booking app cannot do.
5. **`/for/banks` is orphaned.** It exists and is in the sitemap, but it is missing from `QMOVALANDING_INDUSTRY_ASSETS`, so the header, footer and home page never link to it.
6. **Two unused footers and eight unused home sections** remain in the tree (`components/Footer.tsx`; `components/landing/{HeroSection,TrustStrip,ProblemContrast,TechBento,IndustryHubGrid,ComparisonSection,StepsAndFaq,FinalCtaBanner}.tsx`). Delete after the owner confirms (D5).
7. **Brand spelling drifts:** "QMova" in the features `<title>`, "Qmova" elsewhere. Contact addresses use `@qmova.com` while the sitemap uses `qmova.yqbuddy.com` (D3).
8. **Leads work.** `/contact` and `/book-demo` both post to `POST /billing/enterprise-inquiries` and show a real success state. Keep that wiring.

### 2.3 What is already good and should be kept

- The night meadow system: palette, Instrument Serif at weight 400 for display, Plus Jakarta Sans for text, pill buttons, the light "sheet" that rises over a dark hero.
- The film hero's engineering: poster first, sources added only when motion and data allow, pause control, off-screen pause.
- Product pictures drawn in HTML rather than screenshots: sharp at any size, tiny, and they can use real ticket numbers and stage names.
- The pricing section's live plan data and plan finder.
- SEO plumbing in `SiteShell` (title, description, keywords, breadcrumbs, FAQ schema).

---

## 3. Buyer research

### 3.1 How far to trust this section

- **Buyer profiles** (who decides, their pains, fears and triggers) are a synthesis from domain knowledge. They were not verified with interviews or sources. Treat them as a strong first draft and correct them against the first five real sales conversations per industry.
- **Numbers** were checked against a source this session unless marked otherwise. Source kinds: **PR** peer-reviewed, **GOV** official, **IND** independent industry study, **VD** vendor platform data with a stated sample, **VS** vendor survey, **TP** trade press, **SEC** secondary. "Snippet" means only a search snippet was seen, not the page.
- All consumer surveys found are **US samples**. No South African or Indian equivalents were found. Say so wherever one is shown.
- Three figures that circulate widely were traced only to marketing blogs and are **not used**: "20% of restaurant bookings no-show", "salons lose 10 to 20% to no-shows", "auto shops see 8 to 12% no-shows".

### 3.2 Findings that change the copy

1. **Do not claim that WhatsApp reminders cut no-shows.** The evidence is for text-message reminders (a Cochrane review of 7 trials, 5,841 people: attendance 78.6% with a reminder against 67.8% without). One randomised trial of WhatsApp reminders in Punjab (388 people, 2024) found no significant effect. Safe wording: "Reminders go out automatically", and cite the text-message evidence as what research on reminders in general has found.
2. **Deposits are the stronger lever, and the evidence is from restaurants.** Across 3.77 million reservations at 2,417 restaurants (Resos, 2026), the no-show rate was 0.80% where payment was required and 2.47% where it was not. That is an association, not proof of cause. No credible figure exists for clinics or salons.
3. **For events, payment predicts attendance.** Median no-show was about 28% at free events and about 17% at paid ones across 860+ events (PheedLoop).
4. **Privacy leads the clinic page.** Health information is special personal information under South Africa's POPIA, and India's DPDP rules were notified in November 2025. The lobby screen's "ticket number only" mode is the opening argument for a doctor-owner, not a footnote. Do not use the word "HIPAA" for these markets.
5. **Frame deposits as fair.** South Africa's Consumer Protection Act (section 17) allows a "reasonable" cancellation charge. Copy should say "refundable inside your free-cancellation window".
6. **Do not lead with load shedding.** South Africa had gone 441 consecutive days without it by August 2026 (news snippet). Say "any phone, low data, no hardware to power". The product's behaviour with no connection was not verified; do not claim offline use.
7. **Show pay-at-counter and EFT beside card** on every South African surface; card-only pictures will look foreign.

### 3.3 Benchmarks that may be shown, with their limits

| Industry | Figure | Kind, year | Limit to state beside it | Source |
| --- | --- | --- | --- | --- |
| Clinics | Average no-show 23% across 105 studies; 43% in the African studies | PR, 2018 | African studies were mostly public clinics | [1] |
| Clinics | Attendance 78.6% with a text reminder, 67.8% without | PR, 2013 | Text messages, not WhatsApp | [2] |
| Salons | 3.8% of appointments were no-shows; barbershops 21.16%; brows and lashes 6.55% | VD via TP, 2024 | One platform, 3 million+ appointments, May to August | [6] |
| Restaurants | 2.33% recorded no-shows; 0.80% with payment required against 2.47% without | VD, 2026 | Association, not cause; one platform | [7] |
| Restaurants | Late cancellations outnumber no-shows by more than 3 to 1 | VD, 2026 | One platform | [7] |
| Restaurants | 81% of diners will wait 30 minutes or less without a booking | VS, 2026 | 850 US diners | [8] |
| Events | Median no-show about 28% (free) and 17% (paid) | VD, 2026 | 860+ events on one platform | [10] |
| Counters | 65% prefer an appointment to waiting in line | VS, 2025 | US consumers | [13] |
| Auto | 68% want service updates by text; 16% by phone call | IND, 2024 | US, dealer service customers | [14] |
| Retail | 3 in 5 have left a line before their turn; 54% will wait longer in a virtual queue | VS, 2024 | 1,000 US consumers | [13] |

Not found, so not claimed anywhere: revenue lost per missed visit in rand or rupees; deposit effect in clinics or salons; repair-shop no-show rate; South African bank or Home Affairs waiting times; an independent timing of QR against manual event check-in. A bank survey by Verint (2021) is excluded because its headline figure does not match its own components.

### 3.4 Market notes

- WhatsApp reaches about 95% of South African internet users (SEC, 2026 [16]); India is its largest market with more than 500 million users (news snippet [17]).
- South Africa: EFT credits of R37 trillion and PayShap at 507 million transactions in the SARB's 2025/26 year (GOV [18]).
- India: UPI was 85.5% of digital transaction volume in the second half of 2025 (SEC snippet [21]). The product's customer payments run on Stripe and Paystack; check UPI availability through the tenant's Stripe account before showing UPI on the India pages.

### 3.5 Sources

1. Dantas et al., *Health Policy*, 2018. https://pubmed.ncbi.nlm.nih.gov/29482948/
2. Cochrane review of mobile text reminders, 2013. https://pubmed.ncbi.nlm.nih.gov/24310741/
3. Kheirkhah et al., *BMC Health Services Research*, 2016 (US, not used in copy). https://pubmed.ncbi.nlm.nih.gov/26769153/
4. *BMC Public Health*, WhatsApp reminder trial, India, 2024. https://link.springer.com/article/10.1186/s12889-024-19894-9
5. *SAMJ*, cancellation charges and the Consumer Protection Act, 2019. https://scielo.org.za/scielo.php?script=sci_arttext&pid=S0256-95742019001000011
6. Professional Beauty reporting Fresha data, 2024. https://professionalbeauty.co.uk/beauty-pros-lost-26m-to-no-shows-this-summer
7. Resos No-Show Index, 2026. https://resos.com/restaurant-no-show-rate/
8. Toast diner survey, 2026. https://pos.toasttab.com/blog/data/restaurant-wait-times-and-reservations-data
10. PheedLoop Event Data Lab report 06. https://pheedloop.com/blog/event-data-lab-report-06
13. Waitwhile consumer surveys, 2024 and 2025. https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/ and https://waitwhile.com/resources/state-of-waiting-in-line-consumer-survey-report-2025/
14. J.D. Power US Customer Service Index, 2024. https://www.jdpower.com/business/press-releases/2024-us-customer-service-index-csi-study
15. Cox Automotive Service Industry Study, 2025. https://www.coxautoinc.com/wp-content/uploads/2025/10/2025-Service-Industry-Study-FINAL.pdf
16. Yazi, summarising DataReportal, 2026. https://www.askyazi.com/articles/whatsapp-penetration-across-africa-statistics-by-country
17. Reuters, 2026 (snippet). https://www.reuters.com/world/india/india-file-whatsapps-ambitions-hit-resistance-2026-07-07/
18. SARB Annual Report 2025/26. https://www.resbank.co.za/content/dam/sarb/publications/reports/annual-reports/2026/sarb-2025-26.pdf
20. India DPDP Rules, Press Information Bureau, 2025. https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
21. IBEF on the RBI report, 2026 (snippet). https://www.ibef.org/news/upi-accounted-for-85-5-of-digital-transaction-volume-in-h2-2025-rbi-report

The implementer must open each link before publishing a figure and confirm the number and its wording.

---

## 4. Brainstorm: approaches considered

### 4.1 Industry pages

| Approach | What it is | For | Against |
| --- | --- | --- | --- |
| A. Re-skin | Keep one template and one data object; restyle it and swap a photo per industry | Fast | Leaves the real problem: nothing is specific to the buyer |
| B. One rich template, deep content packs **(chosen)** | A single `IndustryPage` component with eleven sections, driven by a typed content pack per industry (buyer words, day story, real journey stages, estimator defaults, objections, FAQ, media, mood tokens) | Specific where it matters, one codebase to maintain, new industries are a data file | Content packs take real writing effort |
| C. Seven bespoke pages | Hand-design each page | Maximum character | Seven things to maintain; consistency will drift within a quarter |

B is chosen. The mood per industry comes from four controlled variables (display face, accent, film grade, motif), not from separate layouts.

### 4.2 Features page

| Approach | For | Against |
| --- | --- | --- |
| A. Longer list of feature rows | Simple | Same flaw as today: no hierarchy, no argument |
| B. Tabbed catalogue | Compact | Hides content from search engines and from skimmers |
| C. Argument first, catalogue last **(chosen)** | Opens with the one idea ("the whole visit, not just the queue"), proves it with three deep interactive sections, shows the money with estimators the visitor fills in, then gives the full index for people who need to check a box | Longest to build |

### 4.3 Hero media on industry pages

| Approach | For | Against |
| --- | --- | --- |
| A. Still photo only | Lightest, no licence risk in motion | Loses the home page's signature |
| B. Stock montage film per industry **(chosen, with A as the poster and fallback)** | Same film-family feel as home; cheap | Daylight stock footage will not match the night look without a uniform grade; needs care to stay under about 2 MB |
| C. Generated film per industry in the home film's style | Perfect family match | Needs a video model the owner runs; cost and time; a prompt pack is included in section 9.6 for later |

### 4.4 Per-industry type

| Approach | For | Against |
| --- | --- | --- |
| A. Same faces everywhere | Tight brand | Ignores the request to tune fonts to the industry |
| B. A different family for everything per industry | Maximum mood | Seven brands, slow pages |
| C. One display face per industry for the hero headline, big figures and pull quotes only; everything else shared **(chosen)** | Visible character where the eye lands first; body, navigation, buttons and product pictures stay identical | Needs per-page font loading so no page pays for another's font |

---

## 5. Design system extension

### 5.1 Shared base (unchanged)

Night `#06141D / #0A1E2B / #10293A`, sky `#1A3B51 / #44708B / #9DB8C9`, moon `#F3F6F8 / #E6ECF0 / #D3DDE4`, marigold `#FFC046 / #F5A623 / #C97F06`, lamp `#FFF0C7 / #FFF8E6`, poppy `#E4572E`, ink `#0A1E2B / #46596A / #6F8494`. Display: Instrument Serif 400. Text: Plus Jakarta Sans. Ticket numbers only: Geist Mono. The call-to-action is marigold on every page, in every industry. That is the brand constant.

### 5.2 Industry mood tokens

Each industry page sets five CSS variables on its root element (`<div class="qi-page" data-industry="clinics">`). Everything else inherits the base.

| Industry | Display face (hero headline, big figures, pull quote) | Why this face | Accent on night | Accent on light | Sheet tint | Motif |
| --- | --- | --- | --- | --- | --- | --- |
| Clinics & healthcare | **Newsreader** 400, italic for the emphasised line (the italic is already loaded in `_app.tsx`; add the upright style in the page file) | Reads like a well-set patient leaflet: literate, unhurried | Sage `#A8DCC8` | `#2F7D66` | `#F1F7F4` | Ticket chip with room name ("Room 2") |
| Salons, barbers & spas | **Bodoni Moda** 400 italic | Fashion-masthead contrast; says "chair, mirror, style" at a glance | Rose copper `#F0B3A0` | `#A8563F` | `#FBF4F1` | Appointment card with stylist initial |
| Restaurants & cafes | **Fraunces** 400, soft optical size | Chalkboard-menu warmth without script-font cliché | Candle `#FFD38A` | `#9A5B12` | `#FBF6EC` | Table-ready note with party size |
| Event organizers | **Bricolage Grotesque** 600, condensed width | Lanyard and poster type; the only industry that should feel loud | Poppy `#FF7A52` | `#C2411D` | `#FBF2EE` | Wristband strip with gate and time |
| Banks, finance & counters | **Instrument Serif** 400 (base) with oversized **Geist Mono** ticket numerals | Trust here comes from restraint; the ticket number is the icon of the industry | Steel `#9CC3EA` | `#1F5C99` | `#F1F5FA` | Large "B-204 → Counter 3" board |
| Auto service & tech repair | **Barlow Semi Condensed** 600 | Drawn from road signs and number plates; reads like a job card | Hi-vis `#FFC046` (marigold itself) | `#8A5A00` | `#F5F4EF` | Job card with status stamp ("Ready for collection") |
| Retail & professional offices | **Instrument Serif** 400 italic emphasis (base) | Boutique calm; lets product photography carry the page | Sea glass `#A9D6D8` | `#256E73` | `#F1F7F7` | Small "your turn" tag |

Rules for the mood tokens:

1. The industry display face is used in exactly three places: the hero headline, the large figure in the estimator, and one pull quote. Section headings stay in the `.qh-h2` style so pages feel like one site.
2. The accent never colours a button and never colours body text. It colours the highlighted hero line, step dots in the journey strip, the estimator bar, tab underlines and thin card top borders. On light surfaces use the "accent on light" value so non-text contrast is at least 3:1; check each pair before shipping.
3. Fonts load per page. Create one small page file per industry (section 10.2) and import that industry's face with `next/font/google` inside it, so a clinic visitor never downloads Bodoni Moda. Confirm the Pages Router font rules in the bundled Next docs first.

```css
/* globals.css, inside the .qmova-landing block */
.qmova-landing .qi-page {
  --qi-display: var(--font-instrument-serif);
  --qi-accent: var(--lamp-100);
  --qi-accent-ink: var(--marigold-600);
  --qi-tint: var(--moon-50);
  --qi-display-weight: 400;
}
.qmova-landing .qi-display {
  font-family: var(--qi-display), Georgia, serif;
  font-weight: var(--qi-display-weight);
  letter-spacing: -0.02em;
  word-spacing: 0;
}
```

Each page file sets the variables inline: `style={{ '--qi-display': bodoni.style.fontFamily, '--qi-accent': '#F0B3A0', … }}`.

### 5.3 New shared components

Create under `frontend/src/components/landing/site/`:

| Component | Purpose | Notes |
| --- | --- | --- |
| `HeroFilm.tsx` | The video logic lifted out of `home/Hero.tsx` | Props: `poster`, `sources: {src, type, minWidth?}[]`, `objectPosition`, `label`. Home hero then imports it. Keeps reduced-motion, Save-Data, off-screen pause and the pause button in one place. |
| `PageHero.tsx` | Short night hero for inner pages without film | Star field, headline, lede, optional actions, optional right-hand picture. Used by features, about, contact, demo, support, status, changelog, blog, legal. Height about 46 svh, not a full screen. |
| `JourneyStrip.tsx` | A horizontal chain of stages with a ticket that moves along it | Takes `stages: {name, kind, who}[]`. Used on features and every industry page. One moving element only; static under reduced motion. |
| `Estimator.tsx` | A calculator that works only on the visitor's own numbers | Props: fields, formula, result label, footnotes. Never shows a result before the visitor has typed or accepted the clearly labelled example values. |
| `BeforeAfter.tsx` | "A day you will recognise": three moments, each with the old way and the Qmova way | Plain two-column list on desktop, stacked on mobile. |
| `ObjectionList.tsx` | Questions the buyer is afraid to ask, with straight answers | Uses the existing `.qh-faq` details pattern and feeds FAQ schema. |
| `FeatureIndex.tsx` | Dense grouped list of everything the product does, with plan labels | Reads plan labels from the plan catalogue where available. |
| `SectionBand.tsx` | Wrapper that gives a section one of four grounds | `ground="night" | "moon" | "paper" | "tint"`; handles the rounded sheet edge between night and light. |

### 5.4 Backgrounds and gradients

Four grounds only, so pages do not turn into a gradient showcase:

1. **Night sky**: `radial-gradient(120% 90% at 70% 0%, #1A3B51 0%, #10293A 38%, #06141D 100%)` with the seeded star field from the home hero at lower density.
2. **Dusk band** (transition between night and light, used once per page at most): `linear-gradient(180deg, #06141D 0%, #1A3B51 46%, #44708B 74%, #FFF0C7 100%)`, 160 to 220 px tall, with the next sheet overlapping it by 28 px.
3. **Lamp wash** (for the estimator and the final call to action): `radial-gradient(60% 80% at 50% 0%, #FFF0C7 0%, #FFF8E6 45%, #F3F6F8 100%)`.
4. **Industry tint**: flat `var(--qi-tint)`.

Add a 2 to 3 percent film-grain overlay (one 200 × 200 px PNG, tiled, `mix-blend-mode: soft-light`) on night grounds so stock film, generated film and painted sky share a texture.

### 5.5 Vector pictures

Draw a small line-illustration set once and reuse it: 1.5 px strokes in `--sky-300` on night or `--ink-soft` on light, with a single marigold fill per drawing. Twelve drawings cover both page types: QR poster on a door, phone with ticket, lobby screen, kiosk tablet, deposit receipt, calendar slot, chat bubble with tick, wristband, job card, counter board, journey path, shield with key. Keep them as inline SVG React components in `components/landing/site/art/` so they inherit colour and stay sharp. Do not use stock icon packs for these; Lucide stays for small interface icons only.

### 5.6 Motion

One orchestrated moment per page: the ticket travelling along the journey strip when it first enters view. Everything else is still, apart from responses to the visitor's own actions (tab change, accordion, estimator result counting up over 400 ms). Remove the `whileInView` fade-up on every section and the animated gradient text (`animate-gradient`) from the old pages.

---

## 6. Features page blueprint (`/features`)

### 6.1 Argument

The current page says "powerful features, zero hardware". Every queue app says that. The claim only Qmova can make is that it runs **the whole visit**: how people arrive (booked or walk-in), every step they move through, what they are told and when, what they pay and when, and what the owner sees afterwards. A queue app stops at "you are next". A booking app stops at "see you Tuesday".

**Headline:** "The whole visit, not just the queue."
**Lede:** "Booking tools stop at the appointment. Queue tools stop at 'you're next'. Qmova carries each person from the first message to the final receipt, and shows your team the next step at every desk."
**Actions:** "Start free trial" (marigold) and "Book a demo" (ghost).

### 6.2 Section order

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1  NIGHT HERO  headline · lede · actions                             │
│    journey strip: Arrive → Check in → Step 1 → Step 2 → Pay → Review │
│    industry switch above the strip (Clinic / Salon / Restaurant /    │
│    Event / Workshop / Counter) swaps the stage names                 │
├──────────────────────────────────────────────────────────────────────┤
│ 2  STICKY SECTION LINKS  Journeys · WhatsApp · One line · Payments · │
│    Lobby · Your brand · Your team · Insights · Everything            │
├──────────────────────────────────────────────────────────────────────┤
│ 3  JOURNEYS (paper)         the first thing no one else has          │
│ 4  WHATSAPP (night)         the second                               │
│ 5  ONE LINE (tint)          walk-ins and bookings together           │
│ 6  PAYMENTS (paper)         deposits, fees, pay now or at the desk   │
│ 7  WHAT IT COSTS YOU TODAY (lamp wash)   three estimators            │
│ 8  LOBBY AND KIOSK (night)  screen, voice, privacy modes             │
│ 9  YOUR BRAND, YOUR TEAM (paper)   two half-width blocks             │
│10  WHAT YOU DO NOT HAVE TO BUY (moon)   replaces the "zero hardware" │
│11  EVERYTHING (paper)       the full index, grouped                  │
│12  SAFE BY DESIGN (night strip)   links to /security                 │
│13  QUESTIONS · FINAL CALL TO ACTION                                  │
└──────────────────────────────────────────────────────────────────────┘
```

### 6.3 Section detail

Every statement below is grounded in the product as audited on 2026-12-14 (`docs/qmova-full-audit/audit-data.md`). Re-check each against the code before publishing; where a feature is plan-gated, show the plan label.

**3. Journeys.**
Heading: "Most visits have more than one step. Your software should know that."
Body: "Draw the path once: check-in, triage, doctor, lab, pharmacy, checkout. Each person moves along it, each desk sees who is next for them, and the customer's phone shows where they are."
Picture: a wide HTML drawing of the journey builder in miniature (six connected stage cards, one branch) beside a phone showing the same stages as a vertical tracker. Reuse the `JourneyPicture` approach from `ProductTabs.tsx`, larger.
Three proof points, each one line:
- "Ten kinds of step": service, checkpoint scan, collection, waiting timer, form, order, notification, check-in, checkout, payment.
- "Branches": send people down a different path by outcome ("needs lab" or "straight to pharmacy").
- "Ready-made paths for 14 industries": start from a template and rename the steps.
Small interactive: the industry switch from the hero is repeated here and lists the real template stage names, shortened (for example the healthcare template: Triage → Consultation → Tests → Results → Treatment → Pharmacy → Discharge).

**4. WhatsApp.**
Heading: "An assistant that does the booking, not just the talking."
Body: "Customers message the number they already have. The assistant checks real availability, books the slot, sends the reminder, shares a payment link, tells them their place in line, and hands over to a person when asked."
Picture: a chat drawing with four real actions shown as system chips between bubbles: "Slot booked · Tue 10:30", "Reminder sent", "Payment link sent", "Handed to front desk".
Second block, "Messages cost money. Qmova sends the cheap one first.": a four-step diagram, left to right: live page open → phone notification → email → WhatsApp. Caption: "If the customer is already watching their live ticket, no WhatsApp is sent. You set a daily cap." This is the notification order the product already runs, described in plain words.

**5. One line.**
Heading: "Booked and walk-in customers, in one fair line."
Body: "A 10:30 booking and a walk-in who arrived at 10:10 appear in the same list, in an order you can explain. People join by scanning a code at the door. No app, no ticket printer."
Picture: a list drawing with two badges ("Booked 10:30", "Walk-in") and the customer phone showing "3 ahead · about 12 min".
Points: QR join with no app; kiosk mode on any tablet; check-in on arrival with optional location check; estimates from real service times.

**6. Payments.**
Heading: "Take the deposit. Keep the slot honest."
Body: "Ask for payment at booking, on arrival or at checkout. Set a free-cancellation window and a late-cancel or no-show fee. Money goes to your own Stripe or Paystack account."
Picture: a horizontal timeline drawing: Booked (deposit paid) → 24 h reminder → Arrived → Service → Balance paid → Tax invoice.
Points: pay online or at the counter (cash, card machine, EFT recorded with a slip); invoices with your tax number; refunds from the same screen.
Do not state a fee percentage here until decision D1 is made.

**7. What it costs you today.** Three estimators in a row (stacked on mobile), on the lamp wash. Each starts empty with a visible "Use example numbers" link; the example values are labelled as examples.

| Estimator | Inputs | Result | Formula |
| --- | --- | --- | --- |
| Missed appointments | Bookings a week; how many do not show (of 10); average value of a visit | "About R X a month walks out of the door" and "If deposits and reminders bring back 1 in 3 of those: R Y a month" with the "1 in 3" as a slider from 0 to 100% | `bookings × rate × value × 4.33`; recovered `= that × slider` |
| Front-desk phone time | "How long?" and "Is it ready?" calls a day; minutes each; hourly cost of the person answering | Hours and money a month | `calls × minutes ÷ 60 × days open × cost` |
| WhatsApp bill | Visits a month; messages per visit today; share of customers who keep the live page open (slider) | Messages avoided a month | `visits × messages × share` |

Under the row: a line of sourced benchmarks from section 3 with links, worded as "Published research found…", never as a promise. Currency follows the same detection as the pricing section.

**8. Lobby and kiosk.**
Heading: "Any screen becomes the board. Any tablet becomes the desk."
Body: "Open a link on the TV in your waiting area. It shows who is being served and calls the next person aloud in a natural voice, in two languages if you want. Choose what it reveals: full name, initials, or ticket number only."
Picture: a TV drawing with "Now serving A-104 → Room 2" and a privacy switch showing the three modes changing the name on the card. This privacy control is a strong point for clinics; make it interactive.

**9. Your brand, your team.**
Left, "Your name on it": booking page on your own web address, your logo and colour, installs to the phone's home screen like an app. Picture: phone with a neutral brand (not Qmova) on the booking page.
Right, "A desk for every role": owner, front desk and specialist each get a screen built for their job; a specialist finishes a visit in two or three taps. Picture: three small role cards with the widgets each sees. Role presets exist for 14 roles across six categories.

**10. What you do not have to buy.** A plain two-column comparison with no prices invented: left column "The usual kit" (ticket printer and rolls, kiosk stand, pagers or buzzers, a wall display controller, a separate booking app, a separate reminder service); right column "With Qmova" (the phone in the customer's pocket, the tablet you own, the TV you own, one subscription). Under it a fourth small estimator: "What did your last quote for queue hardware come to?" against the yearly price of the plan the visitor picks (read from the live plan data).

**11. Everything.** `FeatureIndex`: eight groups, five to eight one-line items each, plan label on gated items. Groups: Arriving · Booking · Journeys · Messages · Payments · Screens · Team and access · Insights and connections. Items come from the audited feature list: recurring appointments, waitlist with offers when a slot frees, time blocking, Google Calendar two-way sync, intake forms, order menus with catalogue, review requests that go to Google only after a short wait, customer history, branch roll-up, exports, single sign-on, API keys and outgoing event hooks, audit log, AI helper that proposes changes for you to confirm.

**12. Safe by design.** Four short facts with a link to `/security`: each business's data is separated at the database level; sensitive fields are encrypted; customers can ask for their data or have it erased; the lobby screen can show ticket numbers only. No certification badges unless the owner holds the certificate (D2).

**13. Questions.** Six, written for feature-page doubts: "Do customers need an app?", "Do I need new hardware?", "Can I use only the queue, or only bookings?", "Which WhatsApp number does it use?", "What does a customer payment cost me?" (answer depends on D1), "Can I move my existing bookings in?".

### 6.4 SEO for the features page

Title: "Qmova features: bookings, walk-in queue, visit journeys, WhatsApp and payments". Description under 155 characters, no "zero commission". Keep the existing keyword list minus anything false. Add `faq` to `SiteShell` so the questions emit FAQ schema.

---

## 7. Industry pages

### 7.1 The template: eleven sections

```
┌──────────────────────────────────────────────────────────────────────┐
│ 1  FILM HERO (night, clear header)                                   │
│    left: headline in the industry face · lede · two actions · note   │
│    right/bottom: the industry motif chip floating over the film      │
│    film: 4–5 cuts, 12–18 s, graded to the night look; poster first   │
├──────────── light sheet rises over the hero ─────────────────────────┤
│ 2  "A DAY YOU WILL RECOGNISE"  three moments, old way → Qmova way    │
│ 3  THE VISIT, STEP BY STEP (industry tint)                           │
│    journey strip with this industry's real stages + customer phone   │
│ 4  THE THREE THINGS THAT MATTER HERE (paper)                         │
│    three product pictures chosen for this buyer, not a feature list  │
│ 5  WHAT IT COSTS YOU TODAY (lamp wash)  one estimator + benchmarks   │
│ 6  PULL QUOTE BAND (night)  one line in the buyer's own words        │
│    (a plain statement of the problem, not a fake testimonial)        │
│ 7  STRAIGHT ANSWERS (paper)  five objections                         │
│ 8  WHAT IT REPLACES (moon)  their current kit → one system           │
│ 9  START THIS WEEK (night)  three steps, naming the real template    │
│10  THE PLAN THAT FITS (paper)  one recommended plan from live data   │
│11  OTHER INDUSTRIES · FINAL CALL TO ACTION (second still)            │
└──────────────────────────────────────────────────────────────────────┘
```

Hero layout for stock film (it has no painted sky, unlike the home film): the film covers the whole hero (`object-fit: cover`), with a scrim `linear-gradient(90deg, rgba(6,20,29,.88) 0%, rgba(6,20,29,.60) 42%, rgba(6,20,29,.12) 100%)` on desktop and `linear-gradient(180deg, rgba(6,20,29,.55) 0%, rgba(6,20,29,.86) 62%, #06141D 100%)` on phones, where the copy sits in the lower half. Hero height `min(92svh, 860px)`, minimum 620 px. The headline keeps the three-line staggered rise from home.

Section 6 is a statement such as "By four o'clock I have had eleven calls asking if the car is ready." It is set in the industry display face with no name, no photo and no quotation attribution, so it cannot be mistaken for a customer testimonial. When real customer quotes exist, they replace it.

### 7.2 Content pack type

```ts
// frontend/src/content/industries/types.ts
export interface IndustryPack {
  slug: string;                       // 'clinics'
  navName: string;                    // 'Clinics & Healthcare'
  noun: { customer: string; customers: string; visit: string; staff: string };
  seo: { title: string; description: string; keywords: string[] };
  hero: {
    lines: [string, string, string];  // three headline lines; the last is the highlighted one
    lede: string;
    note: string;                     // small line under the actions
    motif: { label: string; value: string; detail: string }; // 'Now serving' / 'A-104' / 'Room 2'
    poster: string;
    film: { src: string; type: string; minWidth?: number }[];
    objectPosition: string;
    alt: string;                      // describes the scene for the poster
  };
  day: { time: string; before: string; after: string }[];           // exactly 3
  journey: { name: string; kind: StageKind; who: string }[];        // from the real template, plain names
  jobs: { title: string; body: string; picture: PictureKey; points: string[] }[]; // exactly 3
  estimator: {
    title: string;
    fields: { key: string; label: string; unit?: string; example: number; min: number; max: number }[];
    formula: 'missedVisits' | 'walkAways' | 'phoneTime' | 'doorTime';
    resultLabel: string;
    benchmarks: { text: string; source: string; url: string; year: number }[];
  };
  statement: string;                  // section 6
  objections: { q: string; a: string }[];                           // exactly 5; also the FAQ schema
  replaces: { old: string; with: string }[];                        // 4–6 rows
  start: { template: string; steps: [string, string, string] };
  plan: { fit: 'small' | 'busy' | 'multi' | 'network'; why: string };
  finalCta: { title: string; still: string };
}
```

`StageKind` mirrors the product's step types in buyer words: `'arrive' | 'service' | 'scan' | 'collect' | 'wait' | 'form' | 'order' | 'pay' | 'message' | 'leave'`. `PictureKey` selects one of the HTML product pictures (queue list, booking calendar, journey tracker, chat, payment timeline, lobby screen, staff desk, QR poster, wristband scan, job card).

### 7.3 Estimator formulas

| Key | Inputs | Result |
| --- | --- | --- |
| `missedVisits` | bookings a week, no-shows out of 10, value of a visit, recovery slider | money lost a month; money recovered at the slider value |
| `walkAways` | walk-ins a day, how many leave before being served (out of 10), average spend, days open a week | money walking out a month |
| `phoneTime` | status calls a day, minutes each, hourly cost, days open a week | hours and money a month |
| `doorTime` | guests, seconds to check in one guest by list, number of check-in desks | minutes until the last guest is inside, now and at 6 seconds a scan |

The 6-second scan figure in `doorTime` must be replaced by a time the team measures on the product, or by a sourced benchmark from section 3. Do not ship it as an assumption.

### 7.4 Writing rules for every pack

1. Use the buyer's nouns (`noun`): patients, clients, guests, attendees, customers, never "users" or "visitors".
2. The headline names an outcome in their day, not a product category.
3. One idea per sentence. No "seamless", "effortless" (outside the home headline), "revolutionise", "streamline", "empower", "turnkey", "enterprise-grade".
4. Every objection answer starts with the answer. "Yes." "No." "Usually an afternoon."
5. Search phrases ("patient queue management software") go in `seo.title`, `seo.description` and one natural mention in body copy, not in the headline.

### 7.5 The seven packs

Copy below is ready to use as a first draft. Items marked **verify** describe product behaviour that must be confirmed in the code before the line ships. Fee wording waits on decision D1.

---

#### 7.5.1 Clinics & healthcare (`/for/clinics`)

**Buyer.** A doctor who owns the practice (one to five practitioners), or the practice manager. The receptionist does not decide but can sink adoption. They say *patients*, *no-shows* or *DNAs*, *walk-ins*, *running behind*. They fear patient names in public, a clash with their practice-management and billing software, a reception team that refuses to change, and older patients. They say yes when a peer doctor recommends it, when they see ticket-only display, and when reception can be live in a day.
**Mood.** Calm, precise, no hype. Newsreader; sage accent.
**Search title.** "Patient queue and appointment system for clinics | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Every patient knows / their turn. / *No names on the screen.*" |
| Lede | "Booked patients and walk-ins share one calm line. Each patient follows their place on their own phone, and your waiting-room screen shows ticket numbers only." |
| Note | "Runs beside your practice software. It does not replace it." |
| Motif | Now serving · **A-104** · Room 2 |
| Statement | "By ten the waiting room is full, and I still have two empty slots from people who never came." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 07:45 | Reception answers WhatsApp and the phone to confirm today's list | Reminders went out yesterday; patients confirmed or freed the slot themselves |
| 10:30 | Walk-ins crowd the desk asking how long | They scanned the code at the door and can see "4 ahead, about 25 minutes" |
| 15:00 | A name is shouted down the corridor for the lab | The patient's phone says "Please go to the lab"; the lab desk already has them on its list |

**The visit, step by step** (healthcare template, plain names): Arrive → Vitals → Doctor → Tests → Waiting for results → Results → Treatment → Pharmacy → Discharge.

**Three things that matter here**
1. *Privacy on the wall.* Full name, initials, or ticket number only, set once for the whole practice. Picture: lobby screen with the three modes.
2. *One line for booked and walk-in patients.* Order you can explain to a patient who asks. Picture: queue list.
3. *Every desk knows who is next.* Vitals, doctor, lab and pharmacy each see their own list. Picture: journey tracker.

**Estimator.** `missedVisits` titled "What do empty slots cost you?". Benchmarks: [1] and [2] from section 3.3, with their limits.

**Straight answers**
- "Will it clash with my practice software?" No. Qmova manages the line and the visit steps. Clinical records and medical-aid claims stay where they are.
- "Are patient names shown in public?" Only if you choose. Ticket-only mode shows no names anywhere on the screen.
- "My patients are older." They can still walk in and give their name at the desk; reception adds them in a few taps and the screen calls their number aloud.
- "Can I charge for missed appointments?" Yes. Set a free-cancellation window and a fee that is fair for your practice.
- "How long until reception is using it?" Usually a day, starting from the healthcare template.

**Replaces.** Paper sign-in sheet → QR at the door. Calling names → number on screen and phone. Ticket printer and kiosk → the tablet you own. Reminder calls → automatic reminders.
**Start.** Template "Healthcare". Steps: pick the template and rename the steps; print the door code; put the screen link on the waiting-room TV.
**Plan fit.** `busy`: "One practice, several rooms, a full day."

---

#### 7.5.2 Salons, barbers & spas (`/for/salons`)

**Buyer.** An owner who still works on the floor, two to ten chairs. Senior stylists and the front desk influence. They say *clients*, *regulars*, *chair time*, *late cancels*, *rebooking*. They fear that deposits will offend regulars, that a platform will "own" their clients, commission, and a learning curve for staff. They say yes to their own branded link, deposits only on long services, and other owners' word.
**Mood.** Warm, stylish, owner to owner. Bodoni Moda italic; rose-copper accent.
**Search title.** "Salon and barbershop booking with walk-in queue | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Your chair. / Your clients. / *Your link.*" |
| Lede | "Clients book from your own page, pick their stylist and pay a deposit if you ask for one. Saturday walk-ins join the line from the door and come back when the chair is free." |
| Note | "Your client list stays yours." |
| Motif | 14:30 · **Colour and cut** · with Thandi |
| Statement | "An empty chair on a Saturday is a stylist who doesn't get paid." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 22:00 | You answer booking messages from your couch | Clients book themselves on your page; you wake up to a full diary |
| Sat 11:00 | Walk-ins look in, see a wait, and leave | They scan, see "about 40 minutes", and go for coffee until their phone calls them back |
| Sat 14:00 | A two-hour colour doesn't turn up | The deposit covered the slot, and the next person on the waitlist was offered it |

**The visit:** Arrive → Consultation → Treatment → Processing time → Finish → Products and aftercare → Pay.

**Three things that matter here**
1. *Deposits where they make sense.* By service, with a free-cancellation window. Picture: payment timeline.
2. *Clients choose their stylist.* Each stylist's diary and breaks respected. Picture: booking calendar.
3. *Walk-ins who wait somewhere else.* Picture: phone ticket with "3 ahead".

**Estimator.** `missedVisits` titled "What does an empty chair cost?". Benchmark: [6] (state that it is one platform's data).

**Straight answers**
- "Will deposits upset my regulars?" You choose which services need one: a two-hour colour, yes; a fringe trim, no. (Deposits are set per service. The product has no "new clients only" rule, so do not promise one.)
- "Who owns my client list?" You do. Export it whenever you like.
- "Do you take a cut of each booking?" (answer from D1).
- "Will my stylists use it?" Each stylist sees only their own day: who is next, start, done.
- "Can clients book through WhatsApp?" Yes. The assistant checks the diary and books the slot.

**Replaces.** Paper diary and DMs → your booking page. Marketplace app → your own link. "Are you free Saturday?" messages → live availability. No-show arguments → a clear cancellation policy shown at booking.
**Start.** Template "Beauty & Wellness". Steps: add your services and prices; add your stylists and their hours; put your link in your Instagram bio and on the mirror.
**Plan fit.** `small` for up to three staff, `busy` above that.

---

#### 7.5.3 Restaurants & cafes (`/for/restaurants`)

**Buyer.** Owner or general manager of an independent or a two-to-five site group. The front-of-house manager and host influence. They say *covers*, *guests*, *turn times*, *the list*, *service*. They fear that deposits deter guests, per-cover fees, a tablet nobody has time for mid-service, and guests who will not download an app. They say yes to flat pricing, something that runs on the host's phone, and deposits only for large parties or peak nights.
**Mood.** Hospitable, quick. Fraunces; candle accent.
**Search title.** "Restaurant waitlist, table booking and deposits | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Friday's big tables / show up. / *The walk-ins stay.*" |
| Lede | "Take a deposit on the bookings that hurt most when they vanish. Let walk-ins join the list from a code at the door and stroll back when their table is ready." |
| Note | "No app for guests. No pagers to charge." |
| Motif | Table ready · **Naidoo, party of 6** · 19:40 |
| Statement | "A table of eight that doesn't arrive at seven-thirty can't be sold again that night." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 17:30 | The phone rings for bookings while you brief the floor | Guests book on your page or by WhatsApp; the list is already built |
| 19:15 | A crowd at the host stand; some drift off | They joined the list by scanning, saw the estimate, and are having a drink next door |
| 20:00 | The big table is a no-show | Their deposit held the table; the cancellation freed it early enough to reseat |

**The visit:** Arrive → Seated → Order → Kitchen → Served → Bill.

**Three things that matter here**
1. *Deposits for the tables that matter.* Large parties, peak nights. Picture: payment timeline.
2. *A list guests can see.* Party size, place in line, honest estimate. Picture: queue list with party sizes.
3. *"Your table is ready" without shouting.* Picture: chat with table-ready message.

**Estimator.** `walkAways` titled "What walks away from your door?", with a second tab for `missedVisits` ("What do no-show tables cost?"). Benchmarks: [7] and [8]. Note beside [7]: 39% of 850 US diners said a no-show fee makes them less likely to book [8], which is why the page recommends deposits for large parties and peak times only.

**Straight answers**
- "Won't deposits put guests off?" Some, yes. That is why you choose where they apply: parties of six or more, Friday and Saturday, or never.
- "Do you charge per cover?" No. The price is the plan. (Add the D1 sentence on payment fees.)
- "Do guests need an app?" No. They scan a code or message you on WhatsApp.
- "Does it work on the host's phone?" Yes. Any phone, tablet or laptop with a browser.
- "Can it handle takeaway and collection?" Yes. Orders move through kitchen and collection steps, and the guest gets a message when it is ready.

**Replaces.** Paper list → shared live list. Pagers → the guest's own phone. Per-cover booking network → your own page. Phone bookings mid-service → self-service.
**Start.** Template "Food & Beverage". Steps: set your booking hours and party sizes; decide where deposits apply; print the door code.
**Plan fit.** `busy`.

---

#### 7.5.4 Event organizers (`/for/events`) — new

**Buyer.** An organizer or agency owner, a conference producer, a wedding planner. They buy per event. The registration lead and the client (a company or a couple) influence. They say *attendees*, *delegates*, *guests*, *RSVPs*, *doors*, *accreditation*, *run sheet*. They fear the venue's Wi-Fi, having no second chance on the day, temporary staff who must learn it in minutes, and per-ticket fees. They say yes after a dry run, when it works on any phone, and when they can see the headcount live.
**Mood.** Confident, logistical, the one loud page. Bricolage Grotesque condensed; poppy accent.
**Search title.** "Event check-in, guest list and meal redemption by QR | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Doors open. / No queue. / *One code all night.*" |
| Lede | "Each guest gets one QR code. It checks them in at the door, seats them, and is scanned again for their meal, their drinks and their goodie bag, once each." |
| Note | "Runs on your team's own phones." |
| Motif | Gate B · **Checked in 412 of 600** · 18:52 |
| Statement | "The first thirty minutes decide whether people remember the event or the queue." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 18:00 | Three volunteers search printed lists for surnames | They scan a code; the phone shows the name, table and party size |
| 19:30 | Catering asks how many are actually here | The headcount is on your screen, by gate and by the minute |
| 21:00 | Someone collects a second goodie bag | The code shows "already collected at 20:14" |

**The visit** (events template): Check-in and wristband → Seating → Meal → Drinks → Programme → Gift collection.

**Three things that matter here**
1. *One code, many scans.* Entry, meal, drinks, gift: each allowed the number of times you set, and a party's allowance follows its size. Picture: wristband scan.
2. *Live headcount.* Arrived, still expected, by entrance. Picture: counter board.
3. *Paid RSVPs.* Take payment or a deposit at registration. Picture: payment timeline.

**Estimator.** `doorTime` titled "How long until everyone is inside?". Benchmark: [10], phrased "At free events a median of about 28% of registrants did not attend; at paid events about 17%".

**Straight answers**
- "What if the venue Wi-Fi is bad?" Scanning needs a connection, so plan on mobile data from the phones doing the scanning and test at the venue beforehand. (No offline scanning was found in the code. Do not promise it.)
- "Can temporary staff learn it on the day?" Yes. Scanning is one screen: point the camera, read the result.
- "Do you charge per ticket?" No per-ticket fee. (Add the D1 sentence.)
- "Can I send codes by WhatsApp?" Yes, and by email.
- "Can one code cover a whole table?" Yes. A booking can include accompanying guests, and collection allowances scale with the party.

**Replaces.** Printed guest lists → scan. Meal vouchers and drink tokens → the same code. Clicker counters → live headcount. Per-ticket platforms → one plan.
**Start.** Template "Events & Invitations". Steps: collect RSVPs on your booking page (**verify** whether a guest-list import exists before mentioning one); set what each code may collect; brief your door team with one test scan each.
**Plan fit.** `busy` for a single event; `multi` for agencies. **Verify** the daily visit limits of each plan against a 600-guest evening before recommending one, and consider an event-priced option (owner decision; add to D-list if wanted).

---

#### 7.5.5 Banks, finance & service counters (`/for/banks`)

**Buyer.** A branch-operations or customer-experience head, a regional manager, a municipal service manager. IT security and procurement influence, and the cycle is long. Faster buyers: micro-lenders, insurers, co-operatives, licensing offices, a one-branch pilot. They say *customers*, *members*, *applicants*, *tellers*, *counters*, *service points*, *turnaround time*, *abandonment*. They fear the security review, where data lives, uptime, and customers without smartphones. They say yes to a pilot, audit logs, single sign-on, and reports.
**Mood.** Institutional, measured. Base serif with large mono ticket numerals; steel accent.
**Search title.** "Branch queue management without kiosks | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Month-end, / without the queue / *out the door.*" |
| Lede | "Customers take a place from their phone or at the desk, are sent to the right counter the first time, and are called by number. You see wait and service time for every counter." |
| Note | "Pilot one branch this week. No kiosks to procure." |
| Motif | **B-204** → Counter 3 |
| Statement | "We find out they were in the wrong queue when they finally reach the counter." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 08:00 | A line outside before the doors open | People joined from the code on the door and can see their place |
| 11:00 | Forty minutes of waiting ends in "wrong queue" or "missing document" | They chose the service first and were told what to bring |
| 16:30 | You know it was busy; you cannot say where | Wait, service time and walk-aways per service, per counter, per hour |

**The visit** (finance template): Arrive → Identity check → Advisor → Assessment → Approval and signing → Card or document collection.

**Three things that matter here**
1. *The right counter the first time.* Services, skills and priority rules route each ticket. Picture: counter board.
2. *Numbers you can manage by.* Picture: small analytics card (wait, service time, by hour).
3. *Controls your security team will ask about.* Single sign-on, roles by branch, an audit log, data separated per organisation. Picture: shield drawing with four labels.

**Estimator.** `walkAways` titled "What does a walk-away cost you?" (value per served customer supplied by the visitor). Benchmark: [13], stated as a US consumer survey.

**Straight answers**
- "What about customers without a smartphone?" Staff add them at the desk or they use a tablet at the door, and the screen calls their number aloud.
- "Where is our data and who can see it?" (answer from D2; link to `/security`).
- "Does it integrate with our core system?" Not out of the box. There is an API and outgoing event hooks for your team to connect.
- "Can we pilot one branch?" Yes. One branch is the smallest plan.
- "How long to install?" There is nothing to install. A branch is usually live in a day.

**Replaces.** Ticket printer and rolls → phone or desk ticket. Kiosk stands → the tablet you own. Wall display controller → a TV with a browser. Hand tallies → reports.
**Start.** Template "Finance & Insurance" (or "Government & Civic"). Steps: list your services and counters; set priorities; put the code on the door and the screen on the wall.
**Plan fit.** `multi` or `network`, with "Talk to sales" as the primary action on this page.

---

#### 7.5.6 Auto service & tech repair (`/for/repair-shops`)

**Buyer.** Owner or service manager of an independent workshop (three to fifteen bays) or a repair counter (one to five staff). The service advisor influences. They say *jobs*, *job cards*, *bays*, *drop-offs*, *waiters*, *quote approval*, *collection*, *comebacks*. They fear one more system beside their invoicing software, technicians who will not touch it, and customers who ignore links. They say yes to fewer status calls and getting paid before collection.
**Mood.** Fast, practical, no jargon. Barlow Semi Condensed; hi-vis marigold accent.
**Search title.** "Workshop job status updates and booking by WhatsApp | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Stop answering / \"is it ready?\" / *all day.*" |
| Lede | "Every job moves through clear stages. The customer gets a message at each one and a payment link when it is done, so the phone stops ringing and the car leaves the day it is finished." |
| Note | "Works beside your invoicing software." |
| Motif | Job 2231 · **Ready for collection** · 15:10 |
| Statement | "By four o'clock I've had eleven calls asking if the car is ready." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 08:00 | Six drop-offs arrive together | They booked a drop-off slot; walk-ins join the line from the door |
| 11:30 | A job waits because nobody can reach the customer about the quote | The customer was messaged at the quote stage and answered on WhatsApp; the advisor marks it approved and the job moves on (approval is recorded by staff, not tapped by the customer) |
| 16:00 | Finished cars sit in the yard | "Ready for collection" went out with a payment link |

**The visit** (automotive template): Drop-off and inspection → Diagnosis and quote → In the workshop → Quality check → Collection and payment.

**Three things that matter here**
1. *A stage board everyone can read.* Picture: job card with status stamp.
2. *Messages that replace phone calls.* Picture: chat with stage updates.
3. *Paid before pick-up.* Picture: payment timeline.

**Estimator.** `phoneTime` titled "What do status calls cost you?". Benchmark: [14], stated as US dealer-service customers.

**Straight answers**
- "Does it replace my workshop software?" No. It handles the customer's side: booking, status, messages, payment.
- "Will my technicians use it?" They tap "start" and "done" on the job in front of them. That is all.
- "Do customers actually read the messages?" They arrive on WhatsApp, where they already are; a published US study found most service customers prefer text updates to calls [14].
- "Can I take payment before collection?" Yes, by link, or record cash, card machine or EFT at the counter.
- "Phone and laptop repairs too?" Yes. The stages are yours to rename.

**Replaces.** Whiteboard → stage board. Status calls → automatic messages. Chasing payment at collection → pay link. Paper booking diary → drop-off slots.
**Start.** Template "Automotive & Mechanical". Steps: rename the stages to match your floor; add your bays or benches; send your first job update.
**Plan fit.** `small` or `busy`.

---

#### 7.5.7 Retail & professional offices (`/for/retail`)

**Buyer.** An owner or manager with one to five locations: an optometrist-owner, a visa-agency owner, a consultancy principal, a phone-shop manager. The front desk influences. They say *customers*, *clients*, *applicants*, *consultations*, *fittings*, *collections*, *footfall*. They fear cost on thin margins, overlap with the till or optical software, staff turnover, and customers who will not scan. They say yes to a free trial, a ten-minute start, a poster with a code, and a page in their own brand.
**Mood.** Friendly, plain. Base serif with italic emphasis; sea-glass accent.
**Search title.** "Queue and appointment system for stores and service desks | Qmova"

| Field | Copy |
| --- | --- |
| Headline | "Walk-ins and bookings / in one fair line. / *They wait where they like.*" |
| Lede | "Customers take a place from a code at the door, keep browsing or step out, and get a message when it is their turn. Booked consultations slot into the same line." |
| Note | "Set up on the tablet you already have." |
| Motif | Your turn · **C-17** · Desk 2 |
| Statement | "People look in, see the line, and walk straight past." |

**A day you will recognise**
| Time | Old way | With Qmova |
| --- | --- | --- |
| 10:00 | A line at the desk; passers-by don't come in | People hold a place on their phone and browse |
| 13:00 | The consulting room sits empty, then three people arrive at once | Bookable slots spread the day |
| Next week | "Are my glasses ready?" calls | The collection step opens on the day and the customer is told |

**The visit** (optical example on the retail template): Arrive → Eye test → Frame choice → Pay → *come back in a few days* → Collection. The return step is a real feature: a step can be set to open days later and notify the customer then.

**Three things that matter here**
1. *A place in line without standing in it.* Picture: QR poster and phone ticket.
2. *Visits with a second trip.* Later steps open when the order is ready. Picture: journey tracker with a "opens in 5 days" step.
3. *Each desk sees who is next and why.* Picture: staff desk.

**Estimator.** `walkAways` titled "What walks past your door?". Benchmark: [13] (2024), stated as 1,000 US consumers.

**Straight answers**
- "Will customers bother to scan?" Those who don't can give their name at the desk; staff add them in a few taps.
- "Does it replace my till system?" No. It manages who is next and the steps of the visit.
- "Is it worth it for one small shop?" The smallest plan covers one location; try it free for 14 days.
- "Can it handle applications with documents?" Yes. Add a form step so documents are checked before the counter.
- "New staff every few months?" Each role has one screen. Most people need a single shift to learn it.

**Replaces.** "Take a number" dispenser → code at the door. Separate booking and queue tools → one line. Collection phone calls → a message when ready.
**Start.** Template "Retail & Commerce" (or "Legal & Professional"). Steps: add your services; print the door poster; share your booking link.
**Plan fit.** `small`.

---

## 8. Other pages

### 8.1 Shared treatment

Every page below gets: `PageHero` (short night hero with the page's headline in `.qh-display`), content on a rising light sheet, marigold primary button, `.qh-h2` section headings, no pastel chips, no gradient text, no scroll-in fades. Forms: 16 px controls, 48 px height, labels above fields, one column on mobile.

### 8.2 Page by page

| Page | Change |
| --- | --- |
| `/pricing` | Restyle the "Pricing questions" block to `.qh-h2` and `.qh-faq`. Change the plan-finder chip "Busy clinic, salon, school or cafe" to "Busy clinic, salon or cafe". Add one line under the cards answering the customer-payment fee question once D1 is decided. |
| `/about` | Headline: "We build for both sides of the counter." Replace the gradient headline and the three generic value cards with: a short true origin paragraph (owner to supply, D4), "What we believe" as three plain sentences, a "Where we are" line (country, support hours), and a contact route. Use one honest photograph or none; do not use stock "team" photos. |
| `/contact` | Headline: "Talk to a person." Keep the form and its endpoint. Replace the three "direct channel" cards and the "Guaranteed Response SLA" card with the real addresses and real support hours (D2). Remove "executive account engineers". |
| `/book-demo` | Headline: "See your own day run through Qmova." Shorten the form to name, work email, business, industry, branches, and a free-text note; keep the endpoint. Replace "enterprise solutions architect" and the "99.99% SLA" chips with a three-line "What happens in the 30 minutes" list. Industry options must match the seven pages. |
| `/support` | Headline: "How can we help?" Make the search filter the docs index (the docs already have a slug tree) or remove it. Category cards link to real docs sections. Keep the four answers; add "Message us on WhatsApp" only if a support number exists (D2). |
| `/changelog` | Rewrite entries in buyer language ("Staff desk: a screen for each role", not "Modular widget grid"). Remove "Baileys", "KDS", "cron". Filter chips at 44 px. |
| `/blog`, `/blog/[slug]` | Move onto `SiteShell`; delete the private header and footer. Empty state: "Nothing published yet" with a link to the changelog. Article template: `.qh-display` title, 68-character measure, 18 px body with 1.7 line height. |
| Legal pages | Keep the text. Wrap in a two-column layout: sticky contents list on the left (from the existing "Table of Contents"), article on the right at a 72-character measure. Demote section headings from `h1` to `h2`. On mobile the contents list becomes a `<details>` block at the top. |
| `/login`, `/register`, `/join`, `/auth/forgot-password` | Left panel: night sky ground with the home poster still at low opacity, logo, one serif line ("Welcome back." / "Start your free 14 days."). Right panel: keep the form logic untouched; restyle the primary button to the night `.qm-btn-dark` (marigold stays reserved for marketing calls to action), inputs to 48 px and 16 px. Remove "Join hundreds of businesses". These are high-traffic working screens: change the paint, not the flow, and run the auth end-to-end tests after. |

### 8.3 Docs (P0-1)

In `pages/docs/[[...slug]].tsx` replace `prose-invert prose-indigo` with a light prose setup (`prose-slate`, links in `--marigold-600`, code blocks on `--night-900` with light text). In `components/docs/{Sidebar,Breadcrumbs,TableOfContents,PrevNext,RelatedDocs,Callout,Mermaid,VersionHistory}.tsx` replace `text-white`/`text-zinc-*`/`bg-zinc-900*`/`border-white/10` with ink and moon tokens. Give the docs sidebar a mobile drawer; it is missing at 390 px. Acceptance: every text node on `/docs` and two deep doc pages passes 4.5:1.

### 8.4 Status (P0-2)

Show one honest thing: the result of the live health call, with the time it was checked and a "Check again" button. If the owner has an external monitor, link to it or read from it. Remove the 60-day bar, the eight component rows with fixed latencies, the uptime percentages and the invented maintenance entries. A short true page beats a long false one. If the backend later exposes component health, add rows then.

---

## 9. Media plan

### 9.1 What each industry needs

| File | Size | Budget | Used for |
| --- | --- | --- | --- |
| `hero-1080.webm` (AV1) | 1920 × 1080, 24 fps, 12–18 s, silent | ≤ 1.3 MB | Desktop, browsers with AV1 |
| `hero-1080.mp4` (H.264) | same | ≤ 2.5 MB | Desktop fallback |
| `hero-720.webm`, `hero-720.mp4` | 1280 × 720 | ≤ 0.7 MB / ≤ 1.1 MB | Viewports under 900 px |
| `poster.webp` | 1920 × 1080 | ≤ 110 KB | First paint, reduced motion, Save-Data, LCP element |
| `card.webp` | 960 × 540 | ≤ 40 KB | Home industries section, "other industries" strip, social image source |
| one second still, `cta.webp` | 1920 × 1080 | ≤ 110 KB | Final call-to-action background |

### 9.2 Selection rules

1. People at a counter or front desk, calm, warm practical light. Evening, golden hour or low-key interiors grade best toward the night look. Avoid bright white clinical daylight and blown windows.
2. Locked-off or slow camera. No whip pans, no fast handheld. Each clip needs 3.2 to 4 usable seconds.
3. A quiet, darker area on the left third (desktop copy) and the lower half (phone copy).
4. No visible brand logos, readable signage, number plates, or screens showing another product.
5. Healthcare: no close, identifiable patient faces; no blood, needles in use, or distress. Finance: no bank branding or currency close-ups that tie the film to one country.
6. People must look like the markets being sold to. South Africa and India first: cast accordingly where the libraries allow.
7. Free licence that allows commercial use with no attribution and allows modification. Not "editorial use only". Not paid tiers (Unsplash+, Pexels partner content flagged as sponsored, Videvo premium).

### 9.3 Licence record

Create `frontend/public/media/industries/CREDITS.md` with one row per source clip and photo: industry, item page URL, creator, site, licence name and URL, date downloaded, what was changed (trim, crop, grade). Keep the original downloads outside the repository. The licences in question allow use without credit, but a record is what lets the owner answer a takedown request in five minutes.

Two limits apply on every free library and matter here: identifiable people must not be shown in a bad light or in a way that implies they endorse the product, and footage must not be redistributed on its own. A graded background montage behind product copy sits inside both limits; a caption such as "Dr Naidoo uses Qmova" over a stock face does not.

### 9.4 Cutting and grading (tested)

The script below was run on stand-in footage on 2026-12-19: four 3.6-second cuts produced a 12.4-second seamless loop at 1.13 MB (AV1 1080p), 2.47 MB (H.264 1080p), 0.59 MB and 0.99 MB (720p), with a 61 KB poster. It needs `ffmpeg` with `libx264`, `libsvtav1` and `libwebp`, and `bc`.

```bash
#!/usr/bin/env bash
# hero-montage.sh <out-dir> <clip>:<start>:<len> <clip>:<start>:<len> ...   (4-5 clips, 3.2-4.0 s each)
set -euo pipefail
OUT=$1; shift
FADE=0.5   # dissolve between cuts, and from the last cut back into the first
GRADE="eq=brightness=-0.05:contrast=1.08:saturation=0.86,colorbalance=rs=-0.03:bs=0.05:rm=0.03:bm=-0.03:rh=0.06:bh=-0.07,vignette=PI/5"
mkdir -p "$OUT/work"
n=0; inputs=(); lens=()
for spec in "$@"; do
  IFS=: read -r file start len <<<"$spec"
  ffmpeg -v error -y -ss "$start" -t "$len" -i "$file" -an \
    -vf "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,setsar=1,$GRADE,format=yuv420p" \
    -c:v libx264 -crf 14 -preset medium "$OUT/work/part$n.mp4"
  inputs+=(-i "$OUT/work/part$n.mp4"); lens+=("$len"); n=$((n+1))
done
fc=""; prev="[0:v]"; acc=0
for ((k=1; k<n; k++)); do
  acc=$(echo "$acc + ${lens[$((k-1))]} - $FADE" | bc -l)
  fc+="${prev}[${k}:v]xfade=transition=fade:duration=${FADE}:offset=${acc}[x${k}];"; prev="[x${k}]"
done
total=$(echo "$acc + ${lens[$((n-1))]}" | bc -l)
ffmpeg -v error -y "${inputs[@]}" -filter_complex "${fc}${prev}null[v]" -map "[v]" -an \
  -c:v libx264 -crf 14 -preset medium "$OUT/work/joined.mp4"
loop=$(echo "$total - $FADE" | bc -l)
ffmpeg -v error -y -i "$OUT/work/joined.mp4" -filter_complex \
  "[0:v]split[a][b];[a]trim=start=${FADE}:end=${total},setpts=PTS-STARTPTS[body];[b]trim=start=0:end=${FADE},setpts=PTS-STARTPTS[head];[body][head]xfade=transition=fade:duration=${FADE}:offset=$(echo "$loop - $FADE" | bc -l)[v]" \
  -map "[v]" -an -c:v libx264 -crf 14 -preset medium "$OUT/work/master.mp4"
M="$OUT/work/master.mp4"
ffmpeg -v error -y -i "$M" -an -c:v libx264 -crf 25 -preset slow -pix_fmt yuv420p -movflags +faststart "$OUT/hero-1080.mp4"
ffmpeg -v error -y -i "$M" -an -vf scale=1280:720 -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart "$OUT/hero-720.mp4"
ffmpeg -v error -y -i "$M" -an -c:v libsvtav1 -crf 36 -preset 6 -pix_fmt yuv420p "$OUT/hero-1080.webm"
ffmpeg -v error -y -i "$M" -an -vf scale=1280:720 -c:v libsvtav1 -crf 38 -preset 6 -pix_fmt yuv420p "$OUT/hero-720.webm"
ffmpeg -v error -y -ss 0.4 -i "$M" -frames:v 1 -c:v libwebp -quality 78 "$OUT/poster.webp"
ffmpeg -v error -y -ss 0.4 -i "$M" -frames:v 1 -vf scale=960:540 -c:v libwebp -quality 76 "$OUT/card.webp"
```

Notes for whoever runs it:

- **Grade.** The `GRADE` line is a starting point that pulls footage darker, slightly desaturated, cool in the shadows and warm in the highlights, with a soft vignette. It was tuned on night footage. Daylight clips will need more: try `brightness=-0.10`, `saturation=0.78`, and add `curves=all='0/0 0.5/0.42 1/0.92'` before the vignette. Grade every clip of one industry with the same values, then compare the seven posters side by side and adjust until they read as one set.
- **Order of cuts.** Arrive → greet or scan → the service itself → a detail (hands, tool, plate) → leave or smile. The first frame is the poster, so the first cut must have the quiet left third.
- **Busy footage costs bytes.** If a file exceeds its budget, raise `-crf` by 2 before cutting length; handheld or crowded shots are usually the cause, and swapping that one clip works better than squeezing all of them.
- **Scrim does the rest.** The hero scrim in section 7.1 covers the left 42% heavily, so the grade does not have to make the whole frame dark.

### 9.5 Stills when no good film exists

A single strong photograph with a slow 1.04× scale drift over 20 seconds (CSS only, disabled under reduced motion) is better than a weak montage. Use this fallback per industry rather than forcing a film. Photographs: download the largest size, crop to 16:9, grade with the same filter chain through `ffmpeg -i in.jpg -vf "$GRADE" …`, export WebP at quality 78.

### 9.6 Prompt pack for generated films (decision D6)

If the owner later generates films in the home film's style, use one prompt skeleton and change only the bracketed parts so the seven films match:

> "Cinematic wide shot at night under a deep navy star-filled sky. A small [SETTING] glows with warm lamp light in a meadow of marigold and poppy flowers. [ACTION]. Calm, unhurried mood. Locked-off camera, very slow push in. Shallow haze, soft practical lighting, warm highlights, cool shadows, film grain. No text, no logos, no signage. 16:9, 10 seconds, loopable."

| Industry | SETTING | ACTION |
| --- | --- | --- |
| Clinics | clinic reception desk with a nurse in scrubs | a patient shows a phone to the receptionist, nods, and sits on a bench nearby |
| Salons | open-air salon chair and mirror with a stylist | a client checks a phone, the stylist waves them to the chair |
| Restaurants | host stand beside candle-lit tables | a host greets a couple, glances at a tablet, leads them to a table |
| Events | registration table at the entrance to a marquee with string lights | guests hold up phones in turn, a steward scans each and hands over a wristband |
| Counters | service counter with a glass screen and a number board | a seated customer looks at a phone, stands, and walks to the counter |
| Auto and repair | open workshop bay with a car on a lift | a service advisor with a tablet hands keys to a customer |
| Retail | boutique counter with shelves of spectacles | an optician fits frames on a customer who smiles at a mirror |

Remove any generator watermark before use, as was done for the home film (`delogo`), and only if the generator's terms allow it.

### 9.7 Candidates

#### How these were checked

Every item below is on **Pexels**, and every item page was opened on 2026-12-19 and showed the creator, size, duration and "License: Free". No ID was guessed. Three levels of checking apply, and the implementer must finish the job:

- **Frames viewed**: five frames across the clip were looked at.
- **Poster only**: only the thumbnail was looked at. Watch the whole clip for logos, signage and camera movement before using it.
- Nothing here has been downloaded in full or cut.

Address patterns that worked: page `https://www.pexels.com/video/video-<ID>/`, file `https://www.pexels.com/download/video/<ID>/`, photo page `https://www.pexels.com/photo/photo-<ID>/`. Pexels blocks plain `curl`; use a browser. The default download is sometimes smaller than the listed size (two clips listed as 1080p came down at 720p), so choose the size on the page.

Coverage is effectively one library. Unsplash blocked every image request, so no Unsplash photo was seen or listed. Pixabay's licence was read but no items were vetted. Coverr's library is thin for these subjects. On Mixkit, 57 of 80 items sampled carried the *Restricted* licence (personal projects only), so check the badge on every Mixkit item. Videvo now redirects to another company's site and was not usable.

#### Licences

| Site | Licence page | Commercial use | Credit needed | Changes allowed | Limits that matter |
| --- | --- | --- | --- | --- | --- |
| Pexels | https://www.pexels.com/license/ | Yes | "Attribution is not required" | "You can modify the photos and videos" | "Identifiable people may not appear in a bad light"; "Don't imply endorsement of your product by people or brands on the imagery"; no resale of unaltered copies |
| Unsplash (free items only) | https://unsplash.com/license | Yes | No | Yes | Not to be sold without significant change. Unsplash+ is a separate paid licence: exclude |
| Pixabay | https://pixabay.com/service/license-summary/ | Yes | No | Yes | Content with recognisable trademarks or logos may not be used commercially in relation to goods and services |
| Coverr | https://coverr.co/license | Yes | No, for website downloads | Yes | Premium items are watermarked previews "not licensed for any use"; library includes AI-generated items |
| Mixkit | https://mixkit.co/license/ | Only items under the *Stock Video Free License* | No | Yes | Many items are *Restricted*: "personal projects only" |

Re-read each licence page on the day of download; terms change.

#### Clinics & healthcare — strongest set (11 clips, frames viewed)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `6192881` | Pavel Danilyuk | 1920×1080, 0:27 | Woman signing in at reception, plant in foreground, slow shot; quiet left side | Profile face is identifiable |
| Film 2 | video `8657613` | cottonbro studio | 4096×2160, 0:22 | Card tapped on a terminal on a dark counter | No faces |
| Film 3 | video `5138025` | cottonbro studio | 4096×2160, 0:16 | Counter bell and a form being signed, close | No faces |
| Film 4 | video `6997941` | Pavel Danilyuk | 1920×1080, 0:27 | Busy reception, locked-off, bright pastel | Needs the heavier grade; default file came down at 720p |
| Film 5 | video `6755016` | — (see page) | — | Phone tapped on a terminal | No faces |
| Spare | video `8657655` | cottonbro studio | 4096×2160, 0:14 | Old pharmacy, dark wood counter; warmest tone | Readable Cyrillic "КАССА" sign: crop or skip |
| Photo 1 | photo `6809658` | Pavel Danilyuk | 5369×3584 | Man at clinic reception, navy furniture, wide | Part of a fictional dental wall sign |
| Photo 2 | photo `6627904` | kaboompics | 6610×4407 | Card payment at a clinic counter, no faces | Terminal reads "KLINIKA": crop |
| Photo 3 | photo `6193194` | Pavel Danilyuk | 6000×4000 | Patient from behind at reception | Large fictional tooth logo: crop or blur |

Suggested cut: `6192881` (arrive, sign in) → `5138025` (bell and form) → `6997941` (reception, wide) → `8657613` (payment). This keeps identifiable faces to one distant profile, which suits a healthcare page. Poster: first frame of `6192881`.

#### Salons, barbers & spas — strong set (11 clips, frames viewed)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `8829767` | Kampus Production | 3840×2160, 0:10 | Front desk, receptionist greets a client; use the first 5 s | Faces identifiable |
| Film 2 | video `4177803` | Pavel Danilyuk | 1920×1080, 0:10 | Wide dark-wood barbershop, barber and client; first 6 s | — |
| Film 3 | video `4177795` | Pavel Danilyuk | 1920×1080, 0:09 | Barber trimming, dark warm shop, large dark left area | — |
| Film 4 | video `5450152` | Gustavo Fring | 3840×2160, 0:12 | Barber sprays and combs, dark background | Client profile close-up |
| Film 5 | video `8830507` | Kampus Production | 3840×2160, 0:07 | Stylist with card terminal at the desk; use 3–7 s | — |
| Photo 1 | photo `3037244` | mostafa meraji | 5472×3648 | Barber with clipper, very dark blue-black | — |
| Photo 2 | photo `3992875` | cottonbro studio | 5781×3854 | Stylist and client, dark salon with bulb mirrors | — |
| Photo 3 | photo `14615063` | Daniil Kondrashin | 6000×4000 | Blow-dry close-up, warm, no faces | — |

Suggested cut: `8829767` → `4177803` → `4177795` → `5450152` → `8830507`. Arrive, chair, cut, finish, pay: the page's own journey in five shots.

#### Restaurants & cafes — good set (6 clips frames viewed, 4 poster only)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `19240412` | Gül Işık | 3840×2160, 0:06 | Venue at dusk: navy skyline and amber lamps, locked-off. Closest match to the home film | Coloured stage lights shift |
| Film 2 | video `8764997` | Pavel Danilyuk | 3840×2160, 0:15 | Waiter lights a candle against a dark wall; first 4 s | Face identifiable |
| Film 3 | video `16478422` | khanhhoangminh | 1920×1080, 0:14 | Busy warm dining room, static wide | Faces tiny |
| Film 4 | video `5487998` | Bonus Studio | 1920×1080, 0:07 | Kitchen pass under a heat lamp, hands plating | No faces |
| Film 5 | video `6174392` | RDNE Stock project | 1920×1080, 0:11 | Waiter serves a group in a dark red room | Handheld; only 2–3 s usable |
| Photo 1 | photo `6612676` | Pavel Danilyuk | 5473×3654 | Host at a tablet stand, dark interior | Small readable neon wall sign |
| Photo 2 | photo `9424910` | Airam Dato-on | 6000×4000 | Dim counter bar, very large dark area | Chef wears a mask |
| Photo 3 | photo `30420679` | Daniil Kondrashin | 6000×4000 | Warm evening table, soft lights, no people | — |

Suggested cut: `19240412` → `8764997` → `16478422` → `5487998`. Photo `6612676` (host at a tablet) is the best single image of the product's subject and should be the final call-to-action still.

#### Event organizers — partial (7 clips, poster only)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `6474637` | cottonbro studio | 4096×2160, 0:13 | Guests walking into a warm hotel lobby | Not yet watched |
| Film 2 | video `7647685` | RDNE Stock project | 1920×1080, 0:08 | Staff laying out badges | "REGISTRATION DESK" sign readable (acceptable); bright |
| Film 3 | video `8453064` | cottonbro studio | 4096×2160, 0:35 | Lanyard badges, close | Not yet watched |
| Film 4 | video `12350362` | Joseph Eulo | 1920×1080, 0:10 | Black-tie crowd in a chandelier room | Not yet watched |
| Film 5 | video `8716795` | Pavel Danilyuk | 3840×2160, 0:22 | Delegates with lanyards talking | Bright |
| Avoid | video `8716873` | — | — | Foyer | "WELLING HOTEL" lettering readable |
| Photo 1 | photo `8134102` | Alena Darmel | 4936×3291 | Woman from behind in a warm foyer, chandeliers | — |
| Photo 2 | photo `7648472` | RDNE Stock project | 6470×4313 | Hands arranging name badges on a dark table | Handwritten names partly legible: blur |
| Photo 3 | photo `8068823` | RDNE Stock project | 6389×4259 | Three people at an elegant lobby desk; dark panel on the right | Faces identifiable |

**Gap:** no free clip was found of a badge or QR code being scanned at a door, which is the one shot this page needs most, and none of a wedding check-in. Options, in order: (1) film ten seconds of a phone scanning a code at any entrance, which the owner can do; (2) use photo `8134102` with the slow drift from 9.5 until a film exists; (3) generate the film from the prompt in 9.6.

#### Banks, finance & service counters — weakest (6 clips, poster only)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `6412409` | RDNE Stock project | 1920×1080, 0:12 | Customer signing at a service window, clerk behind glass | Not yet watched |
| Film 2 | video `37664701` | Daryl John Quiming | 1920×1080, 0:05 | People seated on waiting chairs at a counter office | Daylight; check signage |
| Film 3 | video `13244549` | K | 3840×2160, 0:13 | Silhouettes waiting in line, dark | Not yet watched |
| Film 4 | video `8061370` | Pavel Danilyuk | 3840×2160, 0:09 | Signing documents at a desk, dark | — |
| Film 5 | video `8061616` | Pavel Danilyuk | 3840×2160, 0:26 | Advisor at a desk with a couple | Scales-of-justice figurine reads "lawyer" |
| Photo 1 | photo `3915678` | Andrea Piacquadio | 5760×3840 | Hand passing a card over a wooden counter window; warm; no face, no logo | — |
| Photo 2 | photo `8872352` | MART PRODUCTION | 5832×3888 | Teller handing cash across a desk | Daylight; face identifiable |
| Rejected | photos `12695488`, `13674041` | | | | Real bank signage |

**Gap:** no free clip of a real teller line or of people waiting with numbered tickets. Recommendation: do not force a film here. Use photo `3915678` as a still hero and let the page's own motif carry it: the large "B-204 → Counter 3" board drawn in HTML over the photograph is more on-subject than any clip found.

#### Auto service & tech repair — promising (8 clips, poster only)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `6685058` | Gustavo Fring | 3840×2160, 0:15 | Mechanic and customer over a clipboard | Vehicle badges |
| Film 2 | video `6870341` | Gustavo Fring | 3840×2160, 0:23 | Mechanic with a tablet beside a car on a lift | Vehicle badges |
| Film 3 | video `4488715` | cottonbro studio | 4096×2160, 0:30 | Dark teal garage, red light, silhouette; best tone match | Sibling clips `4489935` and `4488706` show an oil-brand sign: check the back wall |
| Film 4 | video `6754825` | Tima Miroshnichenko | 3840×2160, 0:22 | Phone repair under a microscope | — |
| Film 5 | video `6870339` | Gustavo Fring | — | Dipstick close-up | — |
| Photo 1 | photo `4488644` | cottonbro studio | 5884×3923 | Dim garage, red neon tube, figure at a bench; dark top-left | — |
| Photo 2 | photo `6720545` | Gustavo Fring | 5760×3840 | Mechanic with clipboard talking to a customer | Faces identifiable |
| Photo 3 | photo `6720525` | Gustavo Fring | 5760×3840 | Mechanic receiving payment | — |
| Rejected | photo `4489758` | | | | Fuel-brand star sign |

Suggested cut: `6685058` → `6870341` → `4488715` → `6754825` (covers cars and devices in one film) with photo `6720525` as the final still.

#### Retail & professional offices — promising (8 clips, poster only)

| Rank | Item | Creator | Size, length | What it shows | Watch for |
| --- | --- | --- | --- | --- | --- |
| Film 1 | video `7667429` | MART PRODUCTION | 4096×2160, 0:20 | Customer signing at a counter, black wall top-left | — |
| Film 2 | video `5995136` | Pavel Danilyuk | 1920×1080, 0:16 | Eye exam at a slit lamp | Patient looks young: check and skip if a minor |
| Film 3 | video `6601995` | Pavel Danilyuk | 1920×1080, 0:06 | Customer at a jewellery counter, dark brick | — |
| Film 4 | video `8061656` | Pavel Danilyuk | 3840×2160, 0:23 | Consultant welcoming clients into an office | — |
| Film 5 | video `6036409` | Gustavo Fring | 3840×2160, 0:14 | Tailor fitting a jacket, warm | — |
| Avoid | video `6127458` | | | Boutique counter | Christmas tree and "EXTRA 50% OFF" sign |
| Photo 1 | photo `7667441` | MART PRODUCTION | 5377×3585 | Customer at a boutique counter; black wall gives a large text area | — |
| Photo 2 | photo `8667539` | cottonbro studio | 6458×4305 | Hand-over across a dark counter, warm low light | — |
| Photo 3 | photo `5766154` | Ksenia Chernaya | 3800×2537 | Woman trying frames in an optical shop | Bright; needs the scrim |

#### Summary of readiness

| Industry | Film now? | Fallback |
| --- | --- | --- |
| Clinics | Yes | — |
| Salons | Yes | — |
| Restaurants | Yes | — |
| Auto and repair | Likely, after watching the clips | Photo `4488644` |
| Retail and offices | Likely, after watching the clips | Photo `7667441` |
| Events | Not without the missing scan shot | Photo `8134102`, or film it, or generate it |
| Counters | No | Photo `3915678` with the HTML ticket board |

Most free footage is shot in daylight. The clips that are already warm and low-key, and so need the least grading, are: clinics `8657655`, `8657613`; salons `4177795`, `4177803`, `5450152`; restaurants `19240412`, `8764997`, `5487998`, `16478422`; auto `4488715`. Build each montage around one of these and grade the brighter clips toward it.

One caution on casting: this pool is mostly European and North American faces and interiors. For South African and Indian buyers that weakens the "this is for a business like mine" reading. It is a reason to prefer the no-face clips listed above, and the strongest argument for decision D6 (generated or self-shot film) over time.

---

## 10. Site structure changes

### 10.1 Industry list

Seven industries, in this order everywhere (header menu, footer, home section, "other industries" strip, demo form):

| Slug | Name in navigation | Change |
| --- | --- | --- |
| `/for/clinics` | Clinics & Healthcare | keep |
| `/for/salons` | Salons, Barbers & Spas | keep |
| `/for/restaurants` | Restaurants & Cafes | keep |
| `/for/events` | Event Organizers | **new** |
| `/for/banks` | Banks & Service Counters | keep; add to the shared list (it was orphaned) |
| `/for/repair-shops` | Auto Service & Tech Repair | keep |
| `/for/retail` | Retail & Professional Offices | keep |
| `/for/education` | — | **remove**; permanent redirect to `/for/events` is wrong in meaning, so redirect to `/#industries` |

Edits:
- `frontend/src/config/qmova-landing-assets.ts`: replace the `education` entry with `events`, add `banks`, remove the "0% Commission" tag, point images at the new hero posters.
- `frontend/src/components/landing/home/Sections.tsx`: add `id="industries"` to the Industries section; check the grid still balances with seven cards (use a 4 + 3 layout or a seven-card horizontal rail on desktop).
- `frontend/next.config.ts`: add `{ source: '/for/education', destination: '/#industries', permanent: true }` to `redirects()`.
- `frontend/public/sitemap.xml`: remove `/for/education`, add `/for/events`.
- `frontend/src/components/landing/Navbar.tsx`: the industry menu reads from the shared list; remove the "0% commission" line at `:72`.
- `frontend/public/images/landing/industry-education.jpg`: delete once nothing references it.

### 10.2 Files

```
frontend/src/
├── content/industries/
│   ├── types.ts              IndustryPack type (section 7.2)
│   ├── clinics.ts  salons.ts  restaurants.ts  events.ts
│   ├── banks.ts  repair-shops.ts  retail.ts
│   └── index.ts              ordered list for nav, footer, home
├── components/landing/site/
│   ├── HeroFilm.tsx  PageHero.tsx  SectionBand.tsx
│   ├── JourneyStrip.tsx  Estimator.tsx  BeforeAfter.tsx
│   ├── ObjectionList.tsx  FeatureIndex.tsx
│   ├── IndustryPage.tsx      the eleven-section template
│   └── art/                  inline SVG drawings
├── pages/for/
│   ├── clinics.tsx  salons.tsx  restaurants.tsx  events.tsx
│   ├── banks.tsx  repair-shops.tsx  retail.tsx     ~20 lines each
│   └── [vertical].tsx        DELETE
└── pages/features/index.tsx  rewritten
frontend/public/media/industries/<slug>/
    hero-1080.mp4  hero-1080.webm  hero-720.mp4  hero-720.webm  poster.webp  card.webp
```

Each industry page file imports its pack and its display font, sets the mood variables, and renders `<IndustryPage pack={pack} />` inside `SiteShell` with `clearNav`. Static pages, no `getStaticPaths` needed.

---

## 11. Claims ledger

### Remove everywhere

| Claim | Where it appears now |
| --- | --- |
| "0% commission", "zero commissions" | `Navbar.tsx:72`, `qmova-landing-assets.ts:41`, `pages/index.tsx:31` (pending D1) |
| "Reduce patient walk-outs and no-shows by 40%" | `for/[vertical].tsx:40` |
| "Save $3,000+ per location" | `for/[vertical].tsx:43` |
| "80% lower cost vs kiosks", "up to 80%" | `for/[vertical].tsx:97,235`, `features/index.tsx:61,393` |
| "3-minute cloud setup", "launch in under 3 minutes" | `features/index.tsx:55,81,387`, `for/[vertical].tsx:22,50,229,331` (say "set up in an afternoon" or time a real setup and state that) |
| "Join hundreds of…" | `features/index.tsx:393`, `register.tsx:194` |
| "Guaranteed response under 1 business hour", "24/7 technical incident desk" | `contact/index.tsx:100,117-120` |
| "99.99% SLA", uptime and latency figures | `book-demo/index.tsx:333`, `status/index.tsx:14-22,134,142,150,202` |
| "Baileys" | `changelog/index.tsx:33,38`, `book-demo/index.tsx:308`, `status/index.tsx:19,211` |
| "Eliminate … completely" and similar absolutes | `for/[vertical].tsx:41` |

### Allowed, with conditions

- Plan prices, limits and trial length: read from the plan catalogue, never typed into page copy.
- "No app to download", "no ticket printer", "works on the tablet and TV you already own": true of the product.
- Counts taken from the code: 10 kinds of journey step, 14 industry templates, 14 role presets. Re-count before publishing.
- Benchmarks from published research: only with the source named and linked beside the figure, and only phrased as what the study found.
- Estimator results: always labelled as an estimate from the visitor's own numbers.

---

## 12. Implementation plan

Work in the order below. Each phase ends in a working site and can be reviewed on its own. Run the checks in 12.9 at the end of every phase.

### 12.1 Phase 0: stop the bleeding (half a day)

1. Fix the docs colours (8.3).
2. Replace the status page content (8.4).
3. Delete the claims in section 11 from the current pages (do not wait for the redesign).
4. Set form controls to 16 px on `/contact` and `/book-demo`.
5. Remove "Baileys" from buyer-facing copy.

Acceptance: `/docs` readable in both viewports; `/status` shows only measured data; a search of `frontend/src/pages` and `frontend/src/components/landing` for the phrases in section 11 returns nothing.

### 12.2 Phase 1: shared kit (one day)

1. Extract `HeroFilm` from `home/Hero.tsx`; home must look and behave exactly as before (compare screenshots).
2. Build `PageHero`, `SectionBand`, `JourneyStrip`, `Estimator`, `BeforeAfter`, `ObjectionList`, `FeatureIndex`.
3. Add the `qi-` variables, the four grounds, the grain overlay and the `art/` drawings.
4. Unit-test the estimator formulas (`frontend/tests/unit/estimators.spec.ts`): zero inputs give no result; known inputs give known outputs; currency formatting handles ZAR, USD, INR, GBP.

### 12.3 Phase 2: media (one day)

Follow section 9: download the chosen clips and photos into a working folder outside the repo, cut and grade each montage, encode four film files and two stills per industry, and record every source in `frontend/public/media/industries/CREDITS.md` (item page, creator, licence, date downloaded). Keep each industry's largest film under 2.5 MB and its poster under 110 KB.

### 12.4 Phase 3: industry pages (two days)

1. Write `content/industries/types.ts` and the seven packs from section 7.
2. Build `IndustryPage.tsx`.
3. Add the seven page files with their fonts and mood variables; delete `[vertical].tsx`.
4. Apply section 10.1 (list, redirect, sitemap, navigation, home section).

Acceptance per page: hero film plays on desktop and phone, poster only under reduced motion; headline is a sentence in the buyer's words; the journey strip shows that industry's real stages; the estimator shows nothing until used; six industry questions emit FAQ schema; no claim from section 11; no horizontal scroll at 390 px.

### 12.5 Phase 4: features page (one and a half days)

Rewrite `pages/features/index.tsx` to section 6. Acceptance: thirteen sections in order; the industry switch changes stage names in both places; three estimators work with keyboard only; the full index lists at least 40 items across eight groups; sticky section links highlight the current section and are reachable by keyboard.

### 12.6 Phase 5: remaining pages (one and a half days)

Section 8.2 in this order: contact, demo, about, support, changelog, blog, legal, then auth screens last (run `npx playwright test tests/e2e/auth.spec.ts` after).

### 12.7 Phase 6: clean-up (two hours, after D5)

Delete the unused components listed in 2.2 item 6 and `industry-education.jpg`. Confirm with a search that nothing imports them.

### 12.8 Order if time is short

Phase 0 → Phase 1 → clinics, salons and events pages only → features → the rest.

### 12.9 Checks after every phase

```bash
cd frontend
npx tsc --noEmit -p .
npx eslint src/pages/features src/pages/for src/components/landing src/content
npm run test:unit
npx next build --webpack
```

Then, with the local stack running (`./start-local.sh`), screenshot every changed route at 1440 × 900 and 390 × 844 and look at them. Check by hand: keyboard order through each page, visible focus ring, the pause control on every film, `prefers-reduced-motion` (no film, no moving ticket), no console errors, and Lighthouse on `/features` and one industry page (target: performance 90 or more on mobile, largest contentful paint under 2.5 s with the poster as the LCP element, layout shift under 0.05).

---

## 13. Decisions the owner must make

| # | Decision | Why it blocks | Suggested default |
| --- | --- | --- | --- |
| D1 | What may the site say about fees on customer payments? | "0% commission" is on the live site while the product charges a platform fee on online payments | Say "No marketplace commission. Online payments carry a small platform fee plus the card processor's fee; payments at the counter are free." and state the real percentage |
| D2 | Real support hours, response times, support channels, any certificates held | Needed to replace the removed promises on contact, demo, support and security | State only what is staffed today |
| D3 | Canonical public domain and email domain | Sitemap, canonical tags and contact addresses disagree | Pick one and redirect the other |
| D4 | Two or three true sentences about who builds Qmova and why | The about page cannot be written honestly without them | — |
| D5 | Delete the eight unused home sections and the unused footer? | They carry uncommitted edits from before the home rebuild | Delete after a backup ref |
| D6 | Stock film now, or generated film per industry later? | Section 9 delivers stock montages; generated film would match the home film more closely | Ship stock montages; replace industry by industry when generated films exist |
| D7 | Is there a seeded demo business that can be screenshotted for real product pictures? | Real screens would strengthen sections 6.3 and 7 | Use HTML drawings now; add real screens later |
