# Qmova: VC pitch package (hackathon submission)

Prepared 20 December 2026. Built on the Master Product, Market & Business Dossier. This document validates the dossier against outside sources, corrects it where the sources disagree, and turns it into a deck blueprint and a 2-minute script. Where the two differ, the locked decisions below take precedence over the dossier.

Every number carries one of three tags:

- **[V]** verified: checked in the codebase this session, or traction stated in the dossier
- **[P]** published: a third-party figure, with the source listed in section 1.6
- **[M]** modeled: our arithmetic from stated assumptions. Not a measurement.

## Locked decisions (founders, 20 December 2026)

All corrections in section 1.0 are accepted. These decisions are final for the deck and the script.

| # | Decision | Where the product stands today |
|---|---|---|
| 1 | **Tenants pay Meta directly.** Each business connects its own WhatsApp Business account (or Evolution API). WhatsApp is not a Qmova cost. Free-first routing is sold as a saving on the tenant's own Meta bill. | Matches the code: there is no platform-level Meta token [V]. |
| 2 | **Pricing.** Basic $49, Growth $99, Plus $199, Enterprise $399 for up to 10 branches, then $39 a month for each extra branch. Local price of the extra branch, confirmed: ₹1,499, R499, €35. | The plan catalog already caps Enterprise at 10 locations [V]. The per-branch add-on is not in the billing code, so slide 10 labels it "rolling out Q1 2027". |
| 3 | **"Review Firewall" is retired.** The feature is the **Post-Visit CSAT & Recovery Workflow**: every customer gets the same neutral review ask, and a long wait or a low score alerts the manager privately at once. | Patched in the codebase on 20 December 2026, not yet committed or deployed. Every completed visit now gets the same rating ask and Google link; a wait over the threshold or a 1 to 3 score files a private alert in the manager's Inbox; settings read "Post-Visit CSAT & Recovery". The live site matches the deck only after the next deploy. |
| 4 | **Slide 11 matrix** re-checked against Waitwhile's and Qminder's own pages on 20 December 2026. | Results in section 1.4. |
| 5 | **Founders' locations.** Abhimanyu builds in India; Eugene sells on the ground in South Africa. The script keeps "a continent away". | |
| 6 | **Proof points.** Channel mix is shown as a modeled target (65%+ of alerts on free channels) until a live export exists. No customer quote: the deck leans on five signed businesses and the school event, which is stated without figures. The take-rate is pitched as a 1.5% to 2.5% target blended net fee. | The engine supports bps, fixed fee and cap per tenant [V]. |
| 7 | **Team slide.** Abhimanyu Negi, Co-Founder and Lead Engineer, India. Nkoto Eugene Innocent, Co-Founder, Business Development and Sales, South Africa. One-line bios supplied by the founders. | This replaces the co-founder's name as written in the dossier and the old deck. |
| 8 | **Slide 11 and the ask.** SOC 2 and HIPAA stay off slide 11; the founders answer it in Q&A as the US-expansion roadmap. The ask on slide 13 is the $250K pre-seed. | The founders supplied two versions of the ask. The alternative is kept under "Status before rendering". |

The local add-on prices are 9.8% of each Enterprise price ($39 ÷ $399), rounded to the catalog's price endings. Confirm them.

---

# Phase 1: validation and informatics research

## 1.0 Seven corrections to make before anything goes on a slide

These came out of checking the dossier against vendor pages and primary sources. Each one is something a diligent judge could catch.

| # | Dossier says | What the sources say | What to do |
|---|---|---|---|
| 1 | WhatsApp utility message costs $0.0095 | That is the South Africa rate. Meta's rate card effective 1 Oct 2026 lists utility at **$0.0014 India, $0.0034 US, $0.0095 South Africa** [P]. From the same date, utility templates are charged even inside the 24-hour service window, and free-form replies are charged past 1,000 per number per month [P]. | Quote per-country rates. Tenants pay these directly, so free-first routing is a saving for the customer, and it grew on 1 October. |
| 2 | India has 850M WhatsApp users | Sourced estimates cluster at **532M to 550M** monthly users (eMarketer, others) [P]. The 850M figure appears on one aggregator. | Say "530M+". |
| 3 | Waitwhile costs $372 to $660/mo at 5,000 visits | Waitwhile's published table: Business is **$69/mo billed monthly or $55/mo billed annually per 500-visit block**, capped at 5,000 visits and 10 locations [P]. At 4,500 visits that is ten blocks: **$550 to $690/mo**. Starter caps at 2,500 visits, so $372 is not reachable at this volume. | Use $550 to $690/mo. The ten-block figure assumes price scales linearly with blocks; confirm on their calculator and screenshot it. |
| 4 | Qminder Starter ~$389/mo; "requires iPad + Apple TV" | Qminder's own page lists Business $869/mo ($9,468/yr) and Premium $1,149/mo ($12,588/yr), both with **unlimited locations** [P]. No $389 plan is listed. A browser is enough for basic use; the iPad is for the kiosk and the Apple TV for the lobby display [P]. | Drop the $389 figure. Say "kiosk and TV display need Apple hardware". Note that unlimited locations narrows our advantage for chains (section 1.4). |
| 5 | A "$42B+ QMS ecosystem" | Analyst reports on this market disagree by a factor of about 70: from $0.59B to $43.7B for 2026 [P]. | Do not cite the $42B figure. Use Grand View Research: $944.6M in 2026, 6.4% CAGR [P]. |
| 6 | "Wait-Threshold Google Review Firewall" as a signature moat | Routing happy customers to Google and unhappy ones to a private form is review gating. Google's review policy prohibits selectively soliciting positive reviews, and FTC guidance warns against it. | Decided: it is now the Post-Visit CSAT & Recovery Workflow, with the same neutral ask to every customer. The code was patched to match on 20 December 2026; deploy it before the demo. |
| 7 | Qmatic and Wavetec are "paper/SMS only" with no WhatsApp | Wavetec sells a WhatsApp virtual queuing product and calls it the world's first [P]. Found during the slide 11 re-check. | Never say hardware vendors lack WhatsApp. The gap is price, install time and self-serve. |

Checked and confirmed: 82 Prisma models and 32 enums [V]; the eight WhatsApp AI tools by name [V]; the four-tier plan catalog and its branch, staff and service limits [V]; the role guards on the payments controller that an earlier audit flagged as missing are now in place [V].

## 1.1 Benchmarking the dual-engine model

| Metric | Public comparables | Bar for a seed-stage vertical SaaS | Qmova today |
|---|---|---|---|
| Net revenue retention | Toast SaaS NRR 109% (2025) [P]; ServiceTitan above 110% (Q4 FY2026) [P] | 105% to 115% | No cohort data: 5 logos [V]. Structural path exists (below). |
| Gross retention | ServiceTitan above 95% [P]; Tidemark 2025: fintech-attached vertical SaaS 96%, other product types about 90% [P] | 85%+ annual for SMB | Unknown. |
| Fintech take | Toast: 58 bps net of payment volume [P]. Phreesia: payments are 23% of revenue, $27,300 revenue per client [P]. Fresha: 2.29% + $0.20 in person, 2.79% online, plus a 20% new-client fee [P]. | Payments at 20% to 40% of account revenue | Target blended net fee of 1.5% to 2.5% on online payments (founders' target); bps, fixed fee and cap are configurable per tenant [V]. At that rate the dossier's $60 to $75 a month needs $2,400 to $5,000 of online payments per account [M]. The fee sits on top of the processor's own charge, so a merchant's all-in cost on online payments is above Fresha's 2.79%. Expect that question. |
| CAC | Tidemark 2025: every vertical SaaS category under $5,000 [P] | LTV:CAC of 3:1 or better; payback under 9 months | Not measured. Ceilings derived below. |
| Gross margin | 75% to 80% is the software norm | 80%+ | About 88% US, 84% South Africa, 75% India on a Growth account [M]. Tenants pay Meta, so messaging is not a cost. |

**Unit economics after the Meta billing decision [M].** With WhatsApp billed to the tenant, Qmova's cost per account is AI inference, hosting and email. The dossier's US cost of $25 to $34 was almost entirely WhatsApp at the old rate (2,700 messages × $0.0095 = $25.65), which leaves only $0 to $8 for everything else. That is too thin to defend, so this model uses $12 a month for a Growth account: about $6 of AI inference, $5 of hosting and $1 of email. Basic has no WhatsApp AI and costs about $6.

| Growth account | US | South Africa | India |
|---|---|---|---|
| Subscription per month | $99 | R1,399 (about $76) | ₹3,999 (about $48) |
| Qmova's cost per month | $12 | $12 | $12 |
| Software gross margin | **88%** | **84%** | **75%** |
| Range if cost is $8 to $20 | 80% to 92% | 74% to 89% | 58% to 83% |
| Dossier figure, with WhatsApp counted as our cost | 80% | 86% | 84% |

Weighted by each country's share of the SAM, that is about 85%. Three things follow. The US margin is higher than the dossier's because the WhatsApp bill is gone. India is lower, because AI and hosting are paid in dollars against a rupee price; holding 80% there needs the cost per account under about $9.50. And payments revenue is a net fee, so it adds to revenue at almost no cost. All of this is assumption until the Super Admin unit-economics console supplies real per-tenant costs.

**What the tenant saves.** At 3,900 visits a month and two alerts a visit, sending everything by WhatsApp costs the tenant $74 a month in South Africa, $27 in the US and $11 in India at the October 2026 rates. Routing 65% to free channels (a target, not yet measured) cuts that to $26, $9 and $4. In South Africa the saving is about R890 a month against a R1,399 plan.

**What CAC can Qmova afford?** The benchmark ratios translate into hard ceilings at these price points [M]. Assumptions: blended ARPU from the dossier, a blended cost of $9.60 an account (40% on Basic), and two churn cases (4% monthly, a common figure for SMB software, and 2% monthly, which is what workflow lock-in needs to deliver).

| | US | India | South Africa |
|---|---|---|---|
| ARPU per month | $105 | $38 | $69 |
| Gross profit per month | $95 | $28 | $59 |
| LTV at 4% monthly churn (25 months) | $2,390 | $710 | $1,485 |
| LTV at 2% monthly churn (50 months) | $4,770 | $1,420 | $2,970 |
| CAC ceiling for 3:1, 4% churn | **$800** | **$240** | **$500** |
| CAC ceiling for 9-month payback | $860 | $255 | $535 |

The consequence for go-to-market: a single-branch customer cannot carry a field sale in any of the three countries. Self-serve trial, channel partners and the viral loop have to do that work. White-glove onboarding only pays back on Plus and Enterprise chains.

**Pricing ladder stress test.**

| Tier | USD/mo | Branches | Price per branch | Upgrade trigger |
|---|---|---|---|---|
| Basic | $49 | 1 | $49 | Entry |
| Growth | $99 | 1 | $99 | 4th stage, 4th staff member, 4th service, WhatsApp AI, branding |
| Plus | $199 | 3 | $66 | 2nd branch |
| Enterprise | $399, then +$39 per branch above 10 | Up to 10 included | $100 at 4 branches, $40 at 10, $39 at 50 | 4th branch, SSO, custom domain |

1. **Basic to Growth is clean.** Three stages is check-in, one service, check-out. The first real journey step (a lab, a form, a payment gate) forces the upgrade, and the price doubles. Good.
2. **Growth to Plus is clean.** The second branch is an unambiguous trigger.
3. **Enterprise now grows with the customer.** The dossier's flat $399 for "10+ branches" meant a 40-branch chain paid $10 a branch. Under the locked pricing ($399 for up to 10 branches, then $39 each), that chain pays $1,569 a month, and every new branch adds revenue.
4. **Visit quotas never bind.** 1,000 to 100,000 visits per day is far above what any SMB does. That is deliberate and it is the anti-Waitwhile position, but it means volume is not a revenue lever. Expansion has to come from branches, feature tiers and payments.
5. **NRR arithmetic [M].** If 10% of Growth customers add a second branch each year, that is about +10 points. Against 12% annual revenue churn, SaaS alone lands near 98%. Reaching 105% to 115% needs payments to add 7 to 17 points. So the payments engine is required for a venture-grade NRR, and its attach rate is the number to start measuring now. The per-branch fee helps at the top end, since a chain going from 10 to 20 branches nearly doubles its bill, but few early customers will be that large.
6. **PPP spread.** At the dossier's implied exchange rates, India Growth is about $48 (48% of the US price) and South Africa about $76 (76%). Billing has to be locked to the customer's country or US buyers will find the INR plan.

## 1.2 Operational informatics: the customer's return

**Scenario A: one clinic, 150 visits a day.** 26 working days gives 3,900 visits a month; 60% are booked appointments (2,340 a month); four providers.

| Lever | Assumptions | Monthly result |
|---|---|---|
| Reception labor | 0.4 inbound calls per visit at 3 minutes; WhatsApp AI and the live pass deflect 40% to 60%. QR self check-in saves 1 minute for 50% to 70% of visits. | **64 to 92 hours saved** [M]. US: $1,520 to $2,190 at the BLS healthcare receptionist median of $19.00/hr [P] plus 25% burden. India: about ₹7,000 to ₹10,100 at ₹110/hr [M]. South Africa: about R3,200 to R4,600 at R50/hr [M]. |
| No-show recovery | Baseline 10% for the US case (the published average across 105 studies is 23% [P]). Reminders and deposits cut it 25% to 40%; a Cochrane review found reminders moved attendance from 67.8% to 78.6%, a 34% relative cut in no-shows [P]. | **59 to 94 kept visits** [M]. US: $11,700 to $18,700 at the widely cited $200 per slot [P], or $5,900 to $9,400 at half that. India (15% baseline, ₹600 consult [M]): ₹53,000 to ₹84,000. South Africa (15%, R500 [M]): R44,000 to R70,000. |
| Throughput | Kept visits, plus walk-ins filling 25% of the remaining empty slots through the unified queue | **+2.4% to 3.5% visits** at the same staffing [M] |
| Wait time | Erlang-C, four providers, 12-minute service. Peak arrivals of 18 an hour (90% utilization) against 16.5 an hour (82.5%) | Mean queue wait falls from **23.6 to 11.0 minutes** [M] |
| Reviews and recovery | Post-Visit CSAT & Recovery Workflow: the same neutral ask after all 3,900 visits; 3% respond. Long waits and low scores alert the manager privately. | About **117 new reviews a month** [M]. The rating then follows the real experience, so any lift comes from shorter waits and faster recovery, with no selective asking. A Harvard study found one extra star is worth 5% to 9% revenue for independent restaurants [P]; that is left out of the payback math. |
| Messaging bill | Two alerts a visit; 65% delivered on free channels (target, not yet measured) | The tenant's own Meta bill falls from **$74 to $26** a month in South Africa, $27 to $9 in the US, $11 to $4 in India [M] |

The wait-time row is the "hidden math" worth saying out loud. Near saturation, wait grows much faster than load: trimming peak arrivals by 8% (which is what pacing appointments and letting walk-ins fill the gaps does) cuts the average wait by 53%. No extra staff, no extra rooms.

**Customer payback.**

| | US | India | South Africa |
|---|---|---|---|
| Growth price per month | $99 | ₹3,999 | R1,399 |
| Kept appointments needed to cover the month | **0.5** | 7 | 3 |
| Low-case monthly benefit (US counts a slot at half of $200) | $7,370 | ₹60,000 | R47,000 |
| Return on the subscription | 74x | 15x | 34x |

The line in the brief, "recovering just 2 missed appointments a month pays for an entire year", understates the US case and should be tightened. At $200 a slot, Growth annual ($990) is covered by **five kept appointments in the whole year**. Suggested slide line: "Five kept appointments pay for the year." For India the honest version is "seven kept consults a month", which is 0.3% of the clinic's bookings.

Judges discount multiples like 74x. Lead with the haircut: even if only a tenth of the modeled benefit shows up, the US clinic still gets back 7 times what it pays.

**Scenario B: a five-branch chain.** Five branches need Enterprise: $399 a month, $80 a branch.

- Clinic chain at 150 visits per branch: the Scenario A benefits multiply by five. 320 to 460 reception hours and 295 to 470 kept visits a month [M].
- Auto chain, 20 vehicles per shop per day (2,600 repair orders a month): at 1.5 status calls per order and 3 minutes each, that is 195 hours a month on the phone. Deflecting half through WhatsApp status and quote approval frees about 98 hours [M]. J.D. Power found 68% of service customers want text updates against 16% who want calls [P]. The approval-speed and payment-before-key-release gains are real but we have no data to size them. Get this from the first auto customer.

## 1.3 Country-by-country market

**The SAM arithmetic holds.** 630,000 sites × $1,260 + 590,000 × $460 + 60,000 × $830 = $1.115B. A SOM of 1.5% to 3% is 19,200 to 38,400 sites, or $17M to $34M ARR.

**Two sharper cuts of the same numbers [M]:**

| Cut | US | India | South Africa | Total |
|---|---|---|---|---|
| All verticals (dossier) | $795M | $272M | $50M | $1.12B |
| Top three verticals only (clinics, auto and tech, salons and venues) | $617M | $202M | $37M | **$857M** |
| Healthcare only (the lead vertical) | $202M | $101M | $13M | **$316M** |
| SaaS only, no payments revenue (40/45/12/3 tier mix) | $630M | $281M | $44M | $955M |

The last row matters. India's ARPU is fully supported by subscription prices alone. The US figure needs about $22 a month of payments revenue per site to reach the dossier's ARPU, and South Africa about $8.

**Single-branch versus small chains.** The dossier's site pools do not split these, and we found no census that does. Working assumption until checked: sites belonging to 2 to 10 location groups are roughly 25% of the US pool, 12% in India and 20% in South Africa [M]. For the US, Census firm-versus-establishment tables can confirm this; Census counts 218,066 physician-office establishments [P], which is consistent with the dossier's 160,000 small-clinic pool.

**Adoption.** No published census of queue-software adoption by business size exists. The dossier's figures (SMB 11% to 16% US, 3% to 6% India, 4% to 7% South Africa; enterprise 48% to 80%) are estimates and must be labeled as such. One cross-check supports the direction: Grand View puts global queue software at $945M [P]. If 38% of that is SMB at about $2,000 a site, roughly 180,000 SMB sites pay for queue software worldwide [M], against a three-country pool of 1.28M. And MGMA found 71% of US medical groups have fewer than a quarter of patients self-scheduling [P]. "Under 15% SMB adoption" is defensible as an estimate.

**Tailwinds and headwinds.**

| | Tailwinds | Headwinds to be honest about |
|---|---|---|
| South Africa | 96% of internet users are on WhatsApp [P]; 51.7M internet users [P]; Paystack and Ozow rails live [V]; all current traction is here [V] | Smallest SAM ($50M). The highest WhatsApp rate of the three ($0.0095) falls on the tenant, which is why free-first routing sells here |
| India | 5.36 lakh facilities on the ABDM registry as of 20 July 2026 [P]; UPI processed 24.72B transactions in November 2026 [P]; 530M+ WhatsApp users [P]; cheapest WhatsApp utility rate ($0.0014) | ARPU of $460 caps CAC near $240, and dollar-priced AI and hosting put margin near 75% |
| United States | Receptionist median wage $18.27/hr, $19.00 in healthcare [P]; 71% of practices under 25% self-scheduling [P]; privacy-safe lobby TV ships as default for healthcare [V] | WhatsApp is not the default channel and Qmova has no SMS channel. Waitwhile and Qminder both list SOC 2 Type II and HIPAA compliance [P]. Storing clinical notes makes Qmova a business associate. No US customers yet. |

**Recommendation on sequencing.** 71% of the SAM is in the US and all of the traction is in South Africa. Say this before a judge does: South Africa and India are the beachhead ($322M), where the WhatsApp and local-currency advantages are strongest. The US ($795M) is the expansion market, gated on SOC 2, a BAA and an SMS channel.

## 1.4 Competitive and moat stress test

**Total cost, one branch, 4,500 visits a month (US).**

| Provider | Published price | Annual cost | Notes |
|---|---|---|---|
| Qmova Growth | $990/yr [V] | **$1,100 to $1,360** | Includes the clinic's own Meta bill at $0.0034 a message [P]: $110 a year with free-first routing, $370 with none [M] |
| Waitwhile Business | $550 to $690/mo [P] | **$7,900 to $10,900** | Plus SMS at $0.00811 a segment [P]: about $1,300 to $2,600 a year [M] |
| Qminder Business | $9,468/yr [P] | **$9,500 to $11,000** | Plus an iPad and Apple TV if a kiosk and lobby screen are wanted |
| Qmatic / Wavetec | Quote only | Dossier estimate $6,000 to $12,000+ | Not publicly verifiable |

Savings against the two cloud rivals: **83% to 89% in the US**. In India and South Africa, where rivals bill in dollars and Qmova bills in local currency, **89% to 95%**. The "85% to 94%" headline holds if it is stated by country.

It does not hold for chains against Qminder. Five branches on Qmova Enterprise cost about $4,500 to $5,800 a year with messaging. Qminder Business covers unlimited locations for $9,468. That is 39% to 52% cheaper. Keep the 85% claim tied to the single-branch case.

**Feature re-check, 20 December 2026.** Read from each vendor's own pricing and product pages.

| Capability | Waitwhile | Qminder |
|---|---|---|
| Bookings and walk-ins together | Yes | Yes. Appointments run alongside walk-ins in one setup. The earlier "Partly" was wrong. |
| Multi-step flows | Partial. A flow builder (basic to "fully customizable", by plan) and automatic transfer of a finished visit to another queue or location. | Partial. "Custom service flow" and service lines. |
| WhatsApp | Add-on only. Native channels are email, SMS, push, web chat and App Clips; WhatsApp appears only through Zapier-type connectors. | None listed. Two-way SMS. |
| AI | Partial. AI wait-time estimates (WaitIQ) and AI sentiment on surveys. No agent that books or checks in by chat. | Partial. "Service Analyst" answers managers' questions about their data. Not customer-facing. |
| Staff workspace | Partial. Staff and resource assignment, customer profiles. No role-specific record templates found. | Partial. Service dashboard, visitor details and history. |
| Customer payments | Add-on. Square POS integration; no native deposits found. | None listed. |
| Kiosk and lobby TV | Built in, on any device. | iPad app for the kiosk, Apple TV app for the display. |
| Compliance | SOC 2 Type II, HIPAA, GDPR | SOC 2 Type II, HIPAA, GDPR |

"None listed" and "not found" mean the vendor's public pages did not show it on that date. They are not proof of absence.

Two cells outside the request also changed. Wavetec sells WhatsApp virtual queuing, so the hardware column can no longer say "No" for WhatsApp. Calendly takes payments through Stripe and PayPal on paid plans. The remaining Qmatic, Wavetec and Calendly cells come from the dossier and were not re-checked.

**The five toughest questions.**

1. **"Waitwhile has a free tier and SOC 2. Why won't they add WhatsApp and crush you?"** The free tier is 50 visits a month, about two a day, and their paid revenue is built on visit blocks and SMS resale, so matching our flat local-currency price means repricing their own base. Their compliance lead is real in the US, which is why we start where WhatsApp and local rails decide the sale.
2. **"Fourteen verticals with two people is no focus."** It is one visit engine with configuration packs on top; a new vertical is a blueprint and a record schema. All outbound effort goes to clinics, and the other packs only take inbound.
3. **"Meta controls your channel and just raised prices."** Each tenant connects its own WhatsApp Business account and pays Meta directly, so Meta's pricing never touches our margin. When Meta began charging for in-window messages on 1 October 2026, free-first routing became a saving we hand the customer: at 4,500 visits a month their worst case is $13 in India and $86 in South Africa before any deflection.
4. **"SMB software churns."** It does when it is a tool; Tidemark's 2025 data shows vertical software holding about 90% gross retention and 96% once payments are attached, and Qmova sits in the daily workflow, the staff screens and the payout path. We have five customers and no twelve-month cohort yet, so retention is the first thing the next year has to prove.
5. **"Five logos is not traction."** Agreed on revenue; the evidence is execution: two people shipped a production system with payment rails in three countries, and three of the first five businesses pay. The next milestone is measured no-show reduction at those customers.

A sixth that may come from a healthcare investor: **"Are you HIPAA-ready?"** Field-level encryption, tenant isolation and a ticket-only lobby display are shipped [V]. SOC 2 and a BAA are not, and they are on the US roadmap.

## 1.5 Diligence hygiene

Places where the deck could say something the product or its dependencies do not back up.

- **Review requests: fixed in code, not yet live.** The completion message no longer skips customers who waited long, the customer page no longer hides the Google link from low scores, and settings are renamed. Until that is deployed, the live site still shows "Smart Google Review Shield". Two limits to know: the manager alert is an Inbox message, so a customer with no phone number on file raises none; and ratings typed to the WhatsApp chatbot still use its older alert, which works but is not linked to the visit.
- **Enterprise add-on.** $39 per extra branch is not in the billing code. Slide 10 says "rolling out Q1 2027", which keeps the deck true.
- **Evolution API.** Tenants may connect it, but it is an unofficial WhatsApp client and an investor will read it as an account-ban risk. On slides, name the Meta Cloud API only.
- **Neural voice.** `msedge-tts` calls a Microsoft Edge consumer endpoint with no service agreement. Budget a paid voice fallback and say "neural voice", not "zero cost forever".

Settled: tenants pay Meta directly, so WhatsApp is not Qmova's cost (section 1.1).

Measured numbers still to collect: the real channel mix from Delivery Logs, which replaces the 65% target, and the real cost per tenant from the Super Admin console, which replaces the $12 assumption.

## 1.6 Sources

Pricing and rates, read 20 December 2026:

- Waitwhile plan table: help.waitwhile.com/en/articles/11185489 and waitwhile.com/pricing
- Waitwhile SMS rates: help.waitwhile.com/en/articles/9566821
- Qminder: qminder.com/pricing (plan feature lists) and qminder.com/queue-management-system; help-centre articles on Appointments, Text Messaging and Service Analyst read as search-result summaries
- Waitwhile product pages: waitwhile.com/solutions/customer-communication, /automation, /integrations and /resource-management
- Wavetec WhatsApp virtual queuing and Calendly payments: vendor pages read as search-result summaries
- WhatsApp rate card effective 1 Oct 2026, as reproduced by whautomate.com/whatsapp-business-api-pricing; corroborated by help.sleekflow.io and unipile.com. Check against Meta's own page before printing.
- Fresha fees: merchantservicesinsider.com/fresha-payment-processing

Company benchmarks:

- Toast Q4 2025 earnings call (12 Feb 2026): SaaS NRR 109%, net take rate 58 bps, 164,000 locations
- ServiceTitan Q4 FY2026 results (12 Mar 2026): NDR above 110%, GDR above 95%
- Phreesia Q4 FY2026 results (30 Mar 2026): $27,300 revenue per client; payment processing 23% of Q3 revenue
- Tidemark 2025 Vertical and SMB SaaS Benchmarks, via saasletter.com/p/vertical-saas-benchmarks-2025

Market and operations:

- Grand View Research, Queue Management System Market 2026 to 2033
- MGMA Stat poll, July 2025 (244 responses)
- US Census County Business Patterns 2023, NAICS 6211
- BLS Occupational Outlook, receptionists, May 2025
- PIB release on ABDM Health Facility Registry, 20 July 2026
- NPCI UPI statistics, November 2026
- DataReportal Digital 2026: South Africa
- Luca, "Reviews, Reputation, and Revenue: The Case of Yelp.com", Harvard Business School
- No-show cost of $200 a slot and $150B a year: widely repeated, originally from SCI Solutions, a vendor. Usable with that caveat.

Carried from the dossier without re-checking this session: Dantas (23% no-shows), the Cochrane reminder review, Waitwhile consumer surveys, J.D. Power 2024, BrightLocal, Verint, the 251,773 US auto shop count, and all site-pool estimates.

---

# Phase 2: pitch deck blueprint (13 slides + 3 appendix)

## Design direction: evolve the old deck, don't replace it

The previous deck's look is right for this audience: an off-white canvas, a blue-to-black headline, and the dark Service Desk screenshot as the hero. Keep those. Change the following.

- **Type.** Use the product's own faces: Plus Jakarta Sans for headlines and body, Geist Mono for numbers and labels. The deck then looks like the product.
- **Color.** One blue (`#1571FF`) for Qmova and one red reserved for pain numbers. Nothing else carries color.
- **Headlines.** Every headline is a full claim, at most two lines. Reading the 13 headlines alone must tell the story (the test is at the end of this section).
- **Evidence line.** Each slide with a number carries a one-line source footer in grey mono. Modeled numbers say "modeled".
- **Screens.** Real screenshots only, all taken from one continuous demo visit so the same ticket number appears on the phone, the desk, the station and the TV.
- **Clean-up.** Remove the "Try Pitch" watermark, fix numbering to 01 through 13, and replace the stock waiting-room image with a real photo.

Each slide below gives (a) the headline, (b) the exact copy, (c) the layout, and (d) the founder's own touch. No placeholders remain; every figure carries its evidence tag.

### 01 · Cover

**(a)** Qmova: the operating system for every customer visit, from booking to checkout

**(b)** Bookings, walk-ins, staff stations, lobby TV and payments in one browser tab. No kiosks. No app downloads.
Live at qmova.yqbuddy.com · 5 businesses signed · Local-currency plans from $49

**(c)** Left 40%: wordmark, headline, sub-line, three mono chips. Right 60%: the dark Service Desk in a laptop frame, cropped so the waiting list and the visit sheet are legible. Bottom right: a QR code labeled "Join our live queue now".

**(d)** The QR opens a real walk-in page on a demo workspace. A judge who scans it gets a ticket on their phone and sees their place in line. In the video, call that queue on screen.

### 02 · Problem

**(a)** Nearly 1 in 4 appointments is a no-show, and 3 in 5 customers have walked out of a line

**(b)** Three numbers, large:
- **23%** of medical appointments are missed (105 studies)
- **60%** of consumers have left a line before being served
- **68%** want a text update; 16% want a phone call

One strip beneath: Clinic: about $200 lost per empty slot · Auto service: status calls all day · Events: about 28% of free registrants never arrive

**(c)** Three red numerals across the top half, one line of grey caption under each. Bottom strip in three columns with small icons. Source footer: Dantas 2018; Waitwhile consumer survey; J.D. Power 2024; PheedLoop.

**(d)** The founders' own event photo (`event-photo.jpg`), full-bleed on the left half. One real photo carries more than any stock image.

### 03 · Market gap

**(a)** The fix exists, but it is priced for banks: $550 to $870 a month, or a hardware quote

**(b)** Three columns:
- **Hardware vendors** (Qmatic, Wavetec): quote only, kiosks, weeks to install
- **Dollar-priced cloud** (Qminder, Waitwhile): $869 a month, or $550 to $690 a month at clinic volume plus SMS
- **Calendar links** (Calendly, Fresha): stop at the door. No queue, no stages, no lobby

Centre line: Businesses with 1 to 10 branches have nothing built for them.

**(c)** A barbell: two heavy weights (hardware on the left, dollar cloud on the right), a thin bar between them, and a blue pin in the empty middle labeled "$49 to $399, local currency".

**(d)** A small source line under the bars: "Vendor price pages, read December 2026." The screenshots themselves sit on backup slide B1.

### 04 · Meet Qmova

**(a)** Qmova runs the whole visit in a browser: no kiosks, no app downloads, live in a day

**(b)** Four tiles:
- **Customers** book by WhatsApp, QR or web, and follow a live pass on their phone
- **Front desk** runs bookings and walk-ins as one queue
- **Specialists** get a station built for their role, with the visit's records
- **Lobby** calls tickets by voice on any smart TV

Footer: Runs on the phones, tablets and TVs the business already owns.

**(c)** A device family across the slide: phone (WhatsApp ticket and live pass), laptop (Service Desk), tablet (Station), TV (lobby display). One tile under each device.

**(d)** All four screens show the same ticket number from the same live visit. Caption: "One real visit, four screens."

### 05 · How it works

**(a)** One visit, two synced workspaces, ten stage types: from WhatsApp booking to paid checkout

**(b)** Flow: Intake (QR · WhatsApp · portal · kiosk) → Service Desk ⇄ Specialist Station → Checkout (payment · tax invoice · CSAT)
Ten stage types: check-in, service, checkpoint, form, order, collection, waiting period, payment, notification, check-out. Stages branch on outcomes.
Example: Check-in → Triage → Consult → Lab, if ordered → Pharmacy → Checkout

**(c)** The flow as a horizontal diagram across the top third, with a two-way arrow between the desk and the station. Below it, a real screenshot of the journey builder canvas showing the example journey with one conditional branch.

**(d)** If `05-journey-builder.png` shows the flow used at the school event, caption it "This flow ran live at a South African school event." If it shows a demo flow, use no caption.

### 06 · Moats

**(a)** Three things rivals cannot match at our price: an AI that acts, messages that cost almost nothing, and setup in plain English

**(b)**
- **WhatsApp AI with 8 live tools.** It books, checks in, cancels, reports queue position and wait time, sends a payment link, and hands off to a human. On the business's own number.
- **Free channels first.** Live screen $0 → web push $0 → email $0.0001 → WhatsApp last, with a daily spend cap. Each business pays Meta on its own account, so this routing cuts their bill and none of it is our cost.
- **AI Copilot.** 60+ settings changed by plain English: explain, confirm, log, one-click undo.

Kicker: Meta began charging for in-window messages on 1 October 2026. Free-first routing turns that into a saving for our customers.

**(c)** Three columns, each with a cropped real screen: a WhatsApp chat where the bot books a slot; the waterfall drawn as four descending steps with the cost on each; a Copilot draft showing a before-and-after diff.

**(d)** A chip on the waterfall: "Target: 65%+ of alerts on free channels (modeled; live export pending)". Swap in the measured share from Delivery Logs as soon as one exists.

### 07 · Traction

**(a)** Two founders shipped a production platform: 5 businesses signed, 3 paying, stress-tested at a live event

**(b)**
- **5** partner businesses signed: 3 paid, 2 in trial
- **1** live stress-test at a South African school event
- **82** data models · **14** industry blueprints · payment rails in 3 countries

Footnote: Pre-scale. No retention cohorts yet; that is what the next 12 months measure.

**(c)** Left: the three numerals stacked. Right: a short timeline from first commit to first paying customer to the event, with partner logos if permitted and one event photo.

**(d)** The event is stated without figures: "Stress-tested at a live South African school event." No quote box: the proof is five signed businesses and the live event. An event photo, if one exists, does the rest.

### 08 · Focused wedge

**(a)** We sell where multi-stage pain is highest: clinics first, then auto service, then events and salons

**(b)** Three cards:
- **#1 Clinics and diagnostics.** Triage, consult, lab, pharmacy. Encrypted notes and prescriptions, ticket-only lobby TV. Runs beside the existing record system.
- **#2 Auto and tech service.** Digital inspection with photos, multi-day "awaiting parts" hold, quote approval by WhatsApp, payment before key release.
- **#3 Events, venues and salons.** Party-sized entitlements that cannot be redeemed twice. Proven at a live event.

Footer: Banks, restaurants and retail are supported and taken inbound only.

**(c)** Three equal cards, each with one screenshot of that vertical's station, and a small score bar (57.0, 55.5, 49.5 of 60) labeled "internal fit score".

**(d)** One line under the three cards: "Signed today: clinics and schools."

### 09 · Market

**(a)** 1.28M serviceable sites in three countries, most with no queue software: a $1.12B opportunity

**(b)**
| | Sites (1 to 10 branches) | Revenue per site | SAM |
|---|---|---|---|
| United States | 630,000 | $1,260 | $795M |
| India | 590,000 | $460 | $272M |
| South Africa | 60,000 | $830 | $50M |

Estimated SMB adoption of any queue software: under 15%.
3 to 5 year target: 1.5% to 3% of sites, $15M to $35M ARR.
Order of attack: South Africa and India first ($322M), then the US.

**(c)** Three horizontal bars sized by SAM, each split into a small filled segment (using queue software today) and a large empty one (greenfield). A small inset: "Clinics alone: $316M."

**(d)** A handwritten-style note beside the bars: "Counted from sites up, not from an analyst report down." A dot on the map where the paying customers are.

### 10 · Business model

**(a)** Flat subscription plus a share of payments: about 85% modeled software margin, with messaging billed to the customer

**(b)**
| | Basic | Growth | Plus | Enterprise |
|---|---|---|---|---|
| USD | $49 | $99 | $199 | $399 |
| INR | ₹1,999 | ₹3,999 | ₹7,999 | ₹14,999 |
| ZAR | R699 | R1,399 | R2,499 | R4,999 |
| EUR | €49 | €89 | €179 | €349 |
| Unlocks | 1 branch, 3 stages | Unlimited stages, WhatsApp AI, voice TV | 3 branches, cross-branch analytics | Up to 10 branches, SSO, API |
| Each branch above 10 (rolling out Q1 2027) | | | | +$39 · +₹1,499 · +R499 · +€35 |

Monthly; annual is 10 months' price. 14-day Growth trial, no card.
Second engine: a take-rate on online payments, targeting a 1.5% to 2.5% blended net fee, configurable per tenant. Counter payments (cash, card terminal, EFT) are 0%. The fee applies only when a business chooses to take money online: deposits, prepayments and no-show fees.
Growth account: $99 subscription − about $12 of AI, hosting and email = 88% margin in the US, 84% in South Africa, 75% in India (modeled). Customers pay Meta directly, so WhatsApp is never our cost.

**(c)** Left two-thirds: the price table drawn as four rising steps, with the upgrade trigger written on each riser ("4th stage", "2nd branch", "4th branch"), and a dashed ramp after the top step labeled "+$39 per branch · rolling out Q1 2027". Right third: a small bar showing revenue, cost and margin for one Growth account.

**(d)** The margin bar carries the word "modeled" in its label. Swap in a measured margin from the Super Admin console once one tenant has a full month of costs.

### 11 · Competition

**(a)** Same clinic, same volume: Qmova costs about 85% less than Waitwhile or Qminder

**(b)**
| | Qmova | Waitwhile | Qminder | Qmatic / Wavetec | Calendly |
|---|---|---|---|---|---|
| Yearly cost, 4,500 visits a month (US) | **~$1,150** | $7,900 to $10,900 | $9,500+ | Quote | n/a |
| Kiosk and lobby TV | Any browser | Any device | iPad, Apple TV | Vendor kiosks | n/a |
| Bookings and walk-ins in one queue | Yes | Yes | Yes | Partial | No |
| Multi-stage journeys | 10 stage types, branching | Partial | Partial | Yes | No |
| WhatsApp built in | Yes | Add-on (Zapier) | No (SMS) | Wavetec: yes | No |
| AI that books and checks in by chat | Yes | Partial (AI wait estimates) | Partial (AI analytics) | Partial | No |
| Role-based staff station with records | Yes | Partial | Partial | No | No |
| Deposits and payments on local rails | Yes | Add-on (Square) | No | Quote | Partial (Stripe, PayPal) |
| Local-currency pricing | Yes | USD | USD | Quote | USD |

Footnote: In India and South Africa, where rivals bill in dollars, the saving is 89% to 95%. Waitwhile and Qminder cells read from their own pages on 20 December 2026.

**(c)** Keep the old deck's comparison table style. Highlight the Qmova column in blue. Turn the first row into horizontal cost bars so the gap is visible before anything is read.

**(d)** The dated footnote is the touch. Vendor pricing screenshots go on backup slide B1, not here.

Notes for the founders:
- Every Waitwhile and Qminder cell now matches section 1.4. "Partial" and "Add-on" replace the earlier flat "No" wherever the vendor has something.
- Decided: SOC 2 and HIPAA stay off this slide. Both rivals list them and Qmova does not yet; the founders answer in Q&A that SOC 2 is on the US-expansion roadmap. Slide A3 says the same.
- The Qmatic / Wavetec cells for journeys, AI and staff station come from the dossier and were not re-checked.

### 12 · Go-to-market

**(a)** Every ticket, live pass and lobby TV shows Qmova to the next business owner

**(b)**
- **Self-serve.** 14-day Growth trial, three-step setup from an industry blueprint
- **Built-in loop.** Customers of one business are owners of another. They see the pass, the WhatsApp ticket and the TV
- **Channel partners.** Clinic consultants, card-terminal resellers, auto trade associations
- **White-glove.** Only for multi-branch chains

What a customer can cost us: under $800 in the US, $500 in South Africa, $240 in India (modeled for 3:1 LTV to CAC).

**(c)** Centre: a loop diagram: business → its customers see Qmova → some are owners → trial → business. Four small labels around it for the four engines. CAC ceilings as three mono chips at the bottom.

**(d)** The QR code from slide 1, small, beside the loop diagram: scanning it is how the next owner meets Qmova. Say aloud that the loop is designed and not yet measured.

### 13 · Team and roadmap

**(a)** A builder and a seller on two continents, with 12 months to prove repeatable growth

**(b)**
- **Abhimanyu Negi**, Co-Founder and Lead Engineer, India. Computer Science student at Scaler School of Technology; architected Qmova's 82-model multi-tenant OS from scratch.
- **Nkoto Eugene Innocent**, Co-Founder, Business Development and Sales, South Africa. On-the-ground B2B sales lead in South Africa; closed Qmova's first 5 partner businesses across clinics and schools.

Next 12 months (proposed targets, for the founders to confirm):
1. Convert both trials; publish three case studies with measured no-show change
2. Measure payments attach rate and channel mix across all paying sites
3. 25 paying sites, then 100 by month 12 and 150+ by month 18, clinic-led, in South Africa and India
4. Start SOC 2 and add SMS, the two gates to the US

18-month goal: grow from 5 to 150+ paying venues across South Africa and India, finish self-serve onboarding, and start SOC 2 for US expansion. (The $250K pre-seed ask was removed from the deck on 20 December 2026.)

**(c)** Top half: two portraits with a one-line role each and a thin line joining two map pins. Bottom half: a four-step roadmap line.

**(d)** The map line is the touch: one founder building in India, one selling in South Africa. The bios are the founders' own wording.

### A1 · Appendix: three-country SAM

**(a)** The SAM is built from site counts in five segments per country

**(b)** Full table: sites by segment (clinics, auto and tech, food, salons, venues and counters) for each country; revenue per site; SAM. Then three sensitivity rows: top three verticals only ($857M), clinics only ($316M), subscription only with no payments ($955M). Anchor facts: 218,066 US physician-office establishments (Census); 5.36 lakh facilities on India's ABDM registry; 71% of US practices under 25% self-scheduling (MGMA).

**(c)** One dense table, mono numerals, anchors as footnotes. Mark every estimated cell with a small "est."

**(d)** A line stating which cells are counted and which are estimated.

### A2 · Appendix: unit economics and customer return

**(a)** Five kept appointments pay for a year of Qmova

**(b)** Left: the customer's side for a 150-visit clinic: 64 to 92 reception hours saved a month; 59 to 94 no-shows recovered; average peak wait cut from about 24 to 11 minutes by smoothing arrivals 8% (queueing model); the tenant's own Meta bill cut by about two-thirds through free-first routing (target). Right: Qmova's side: revenue per account, gross profit, lifetime value at 4% and 2% monthly churn, and the CAC ceiling by country. Software margin on a Growth account: 88% US, 84% South Africa, 75% India, with messaging billed to the tenant. Benchmarks beside each: Toast NRR 109%; ServiceTitan gross retention above 95%; Tidemark: 96% retention when payments are attached.

**(c)** Two panels side by side, "What the customer gets" and "What we earn". All modeled figures in grey with the word "modeled".

**(d)** A footer on the slide: "Modeled. First measured before-and-after from a paying clinic replaces this."

### A3 · Appendix: architecture and security

**(a)** Built as a multi-tenant system from the first commit

**(b)** Stack: Next.js 16, NestJS 11, PostgreSQL with Prisma (82 models), Redis and BullMQ, Socket.IO. Isolation: every query scoped by tenant from the signed token, with Postgres row-level security behind it. Encryption: AES-256-GCM on clinical notes, prescriptions and provider secrets. Access: five roles, per-branch scoping, SAML and OIDC single sign-on, API keys, signed outbound webhooks. Reliability: transactional outbox, idempotent bookings, row-locked slot claims. Privacy: export and erasure; ticket-only lobby display for healthcare.
Not yet: SOC 2, HIPAA BAA, external penetration test.

**(c)** A layered diagram: customer surfaces on top, API and real-time in the middle, data and queues at the bottom, with security controls listed down the right side. The "Not yet" line in plain grey at the bottom.

**(d)** A real architecture sketch from the founder's notes beats a polished stock diagram. Stating the "Not yet" list unprompted is itself the touch.

## The headline test

Read only these, in order:

1. Qmova: the operating system for every customer visit, from booking to checkout
2. Nearly 1 in 4 appointments is a no-show, and 3 in 5 customers have walked out of a line
3. The fix exists, but it is priced for banks: $550 to $870 a month, or a hardware quote
4. Qmova runs the whole visit in a browser: no kiosks, no app downloads, live in a day
5. One visit, two synced workspaces, ten stage types: from WhatsApp booking to paid checkout
6. Three things rivals cannot match at our price: an AI that acts, messages that cost almost nothing, and setup in plain English
7. Two founders shipped a production platform: 5 businesses signed, 3 paying, stress-tested at a live event
8. We sell where multi-stage pain is highest: clinics first, then auto service, then events and salons
9. 1.28M serviceable sites in three countries, most with no queue software: a $1.12B opportunity
10. Flat subscription plus a share of payments: about 85% modeled software margin, with messaging billed to the customer
11. Same clinic, same volume: Qmova costs about 85% less than Waitwhile or Qminder
12. Every ticket, live pass and lobby TV shows Qmova to the next business owner
13. A builder and a seller on two continents, with 12 months to prove repeatable growth

---

# Phase 3: two-minute video script

308 spoken words, about 150 words a minute. Speaker: Abhimanyu, with the screen recording running underneath. Record the demo first as one continuous visit, then read the script over it.

| Time | Say | Show |
|---|---|---|
| **0:00 to 0:15** Hook | "Last time you sat in a clinic lobby, nobody could tell you how long you'd wait. The clinic has it worse. Studies put medical no-shows near one in four, and three in five people say they've walked out of a line." | Real photo of a full waiting room or the school event line. Two numbers land on screen as they are spoken: **23%**, **3 in 5**. |
| **0:15 to 0:30** Market gap | "The tools that fix this are built for banks. Qminder starts at eight hundred sixty-nine dollars a month. Waitwhile charges by visit volume, so a busy clinic pays over five hundred. Everyone else gets a calendar link that stops at the door." | The barbell from slide 3. Qminder's and Waitwhile's own pricing pages flash with the prices circled. |
| **0:30 to 1:05** Live product | "This is Qmova, live right now. A patient messages the clinic's own WhatsApp number. Our AI books the slot and sends a ticket. No app. At the front desk, appointments and walk-ins share one queue. I tap Call Next. The doctor's station opens with the visit brief, notes, and prescription. The lobby TV announces the ticket, in two languages, on a normal smart TV. After the consult the journey moves them to the lab, then checkout, where they pay by link, straight into the clinic's bank account." | 0:30 phone: WhatsApp chat, bot confirms a booking, ticket arrives. 0:40 laptop: `/dashboard/service-desk`, the new visit in the waiting list, click **Call Next**. 0:47 tablet: `/dashboard/my-desk`, visit brief and notes. 0:53 TV: `/tv/…` with the ticket called and audio audible for two seconds. 0:58 journey strip advancing to Lab, then the pay link opening on the phone and a "Paid" state on the desk. |
| **1:05 to 1:25** Moats and economics | "Three things make this hard to copy. The AI takes actions, not just answers. Alerts go free-first, WhatsApp last, and customers pay Meta directly, so none of it is our cost. And it's flat-priced in local currency: about eighty-five percent cheaper than Waitwhile at clinic volume." | Slide 6's three columns, one at a time. Then the cost bars from slide 11: about $1,150 against $7,900 and up. A caption holds for three seconds: "Customers pay Meta directly · about 85% modeled software margin". |
| **1:25 to 1:45** Traction and market | "Our two-person team shipped all of this. Five businesses have signed: three pay, two are in trial, and it held up at a live school event in South Africa. We start with clinics, then auto service, then events and salons, across India, South Africa and the US: over a million sites, most with no queue software." | "5 signed · 3 paying" in large type over an event photo. Then the three market bars from slide 9. |
| **1:45 to 2:00** Close | "I'm Abhimanyu, I build it. Eugene sells it on the ground, a continent away. Scan the code and join a live queue from your seat. Booking tools stop at the door. Qmova runs everything after it." | Both founders on camera or in portraits. QR code full screen for the last five seconds, with qmova.yqbuddy.com beneath it. |

## Recording notes

- **Rehearse the demo path before recording.** In particular, check that the journey used on camera advances from the consult to the lab and then to checkout in one take, and that the pay link opens cleanly on the phone. The payment stage type exists in the data model, but payment is configured at the journey level in the builder, so do not try to add a payment stage on camera.
- **Lobby TV audio.** The TV page needs one click to enable sound. Do it before the take.
- **Use a demo workspace with invented names.** No real patient data on screen.
- **Numbers spoken aloud are the defensible ones:** one in four (23% across 105 studies), three in five (consumer survey), $869 (Qminder's page), over $500 (Waitwhile's table at clinic volume), 85% (single branch, US). The margin figure appears on screen, labeled modeled, and is not spoken.
- **If the take runs long,** cut the sentence beginning "The lobby TV announces" down to "The lobby TV calls the ticket by voice." That saves about four seconds.
- **The final line** deliberately echoes the old deck's "Booking tools stop at the door". It is the one phrase from that deck worth keeping.

---

# Status before rendering (20 December 2026)

**Copy.** Final for all 16 slides and the script. No blanks remain.

**Decisions made while closing blanks.**

- The ask on slide 13 is the $250K pre-seed. The founders' alternative, if they prefer it: "Hackathon pilot and seed-partner ask: seeking introductions to multi-branch clinic and auto-service operators and pre-seed angels."
- The school event is stated without figures.
- The take-rate line names prepayments as well as deposits and no-show fees, because the fee applies to any payment taken online.

**Before the QR code goes live.** Commit and deploy the review-flow patch. Until then the live settings screen still says "Smart Google Review Shield".

**Backup slide B1 · Vendor pricing (not in the main deck).** Dated screenshots of Waitwhile's and Qminder's pricing pages, shown only if a judge questions slide 3 or slide 11. Waitwhile's price at 5,000 visits should be read off its own calculator; the $550 to $690 figure assumes each 500-visit block costs the same.

**Asset files.** All in `docs/pitch/assets/`. PNG, JPG or WebP all work; keep the base name.

| File | What it shows | Slides | Status |
|---|---|---|---|
| `01-customer-phone.png` | The customer's phone: live tracker or pass for the demo visit. Portrait. | 1, 4, 6 | Needed |
| `02-service-desk.png` | Service Desk with the same visit in the queue. Landscape, 1920 px wide or more. | 1, 4 | Needed |
| `03-staff-station.png` | Station (My Desk) with the same visit in service. Landscape. | 4, 8 | Needed |
| `04-lobby-tv.png` | Lobby TV calling the same ticket. Landscape. | 4 | Needed |
| `event-photo.jpg` | The South African school event, used with permission. Landscape, 1920 px wide or more. | 2, 7 | Needed |
| `team-abhimanyu.png` | Portrait | 13 | In place, taken from the old deck (800 px) |
| `team-eugene.png` | Portrait | 13 | In place, taken from the old deck (389 px; replace with a sharper one if available) |
| `demo-url.txt` | One line: the walk-in URL of the demo workspace. The QR code is generated from it. | 1, 12, script close | Needed for the script's "join a live queue" line. Without it the QR points to qmova.yqbuddy.com and the line becomes "Scan the code to see it live." |
| `05-journey-builder.png` | Journey builder canvas | 5 | Optional. Without it the stage chain is drawn. |
| `06-whatsapp-booking.png` | WhatsApp chat where the bot books a slot | 6 | Optional. Without it the column is drawn. |
| `07-copilot-diff.png` | Copilot draft with Confirm and Undo | 6 | Optional. Without it the column is drawn. |
| `backup/vendor-waitwhile-pricing.png`, `backup/vendor-qminder-pricing.png` | Dated vendor pricing pages | B1 | Optional, backup only |

All four demo screenshots must show the same visit: same ticket number, same invented customer name, no real customer data.
