#!/usr/bin/env python3
"""Builds deck.html (16:9, 1280x720 per slide). Print to PDF with headless Chrome."""
S=[]
def slide(n,tag,head,body,cls='',foot=''):
    S.append(f'''<section class="s {cls}"><div class="top"><span>{n:02d} · {tag}</span><span class="url">qmova.yqbuddy.com</span><img src="assets/{'logo-dark' if 'dark' in cls else 'logo-light'}.png"></div>
<h1>{head}</h1><div class="body">{body}</div>{f'<div class="foot">{foot}</div>' if foot else ''}</section>''')
def tag(t,c=''): return f'<span class="tag {c}">{t}</span>'
M=tag('modeled','m'); 

# 01 cover
S.append('''<section class="s dark cover"><div class="top"><span>Pitch deck · December 2026</span><span class="url">qmova.yqbuddy.com</span><span></span></div>
<div class="cv"><div class="cl"><img class="lg" src="assets/logo-dark.png">
<h1>The operating system for every customer visit, <em>from booking to checkout</em></h1>
<p class="sub">Bookings, walk-ins, staff stations, lobby TV and payments in one browser tab. No kiosks. No app downloads.</p>
<div class="chips"><b>Live in production</b><b>5 businesses signed</b><b>Local-currency plans from $49</b></div>
<div class="qr"><img src="assets/qr-site.png"><div><strong>Scan to see it live</strong><br>qmova.yqbuddy.com</div></div></div>
<div class="cr"><img class="desk" src="assets/old-service-desk.png"><img class="ph" src="assets/01-customer-phone.png"></div></div></section>''')

slide(2,'PROBLEM','Nearly 1 in 4 appointments is a no-show, and 3 in 5 customers have walked out of a line',
'''<div class="g3 big"><div><b class="red">23%</b><p>of medical appointments are missed<small>meta-analysis of 105 studies</small></p></div>
<div><b class="red">60%</b><p>of consumers have left a line before being served<small>consumer survey</small></p></div>
<div><b class="red">68%</b><p>want a text update; only 16% want a phone call<small>consumer survey</small></p></div></div>
<img class="ban" src="assets/waiting-room.jpg"><div class="strip"><span><b>Clinic</b> about $200 lost per empty slot</span><span><b>Auto service</b> status calls all day</span><span><b>Events</b> about 28% of free registrants never arrive</span></div>''',
cls='photo',foot='Published third-party figures. Sources in the research appendix of the pitch package.')

slide(3,'MARKET GAP','The fix exists, but it is priced for banks: $550 to $870 a month, or a hardware quote',
'''<div class="g3 cards"><div><h3>Hardware vendors</h3><i>Qmatic · Wavetec</i><p>Quote only. Vendor kiosks. Weeks to install.</p></div>
<div><h3>Dollar-priced cloud</h3><i>Qminder · Waitwhile</i><p><b class="red">$869</b> a month, or <b class="red">$550 to $690</b> a month at clinic volume, plus SMS.</p></div>
<div><h3>Calendar links</h3><i>Calendly · Fresha</i><p>Stop at the door. No queue, no stages, no lobby.</p></div></div>
<div class="callout">Businesses with 1 to 10 branches have nothing built for them.</div>''',
foot='Vendor price pages, read December 2026. Waitwhile figure assumes each 500-visit block costs the same.')

slide(4,'MEET QMOVA','Qmova runs the whole visit in a browser: no kiosks, no app downloads, live in a day',
'''<div class="shots"><figure class="tall"><img src="assets/01-customer-phone.png"><figcaption><b>Customers</b> book by WhatsApp, QR or web and follow a live pass</figcaption></figure>
<div class="grid2"><figure><img src="assets/old-service-desk.png"><figcaption><b>Front desk</b> runs bookings and walk-ins as one queue</figcaption></figure>
<figure><img src="assets/03-staff-station.png"><figcaption><b>Specialists</b> get a station built for their role</figcaption></figure>
<figure><img src="assets/04-lobby-tv.png"><figcaption><b>Lobby</b> calls tickets by voice on any smart TV</figcaption></figure>
<div class="note">Runs on the phones, tablets and TVs the business already owns.<small>Screens from a demo workspace.</small></div></div></div>''')

slide(5,'HOW IT WORKS','One visit, two synced workspaces, ten stage types: from WhatsApp booking to paid checkout',
'''<div class="flow"><div><h4>Intake</h4>QR · WhatsApp · portal · kiosk</div><u>→</u><div class="hl"><h4>Service Desk</h4>front desk</div><u>⇄</u><div class="hl"><h4>Specialist Station</h4>role-based</div><u>→</u><div><h4>Checkout</h4>payment · tax invoice · CSAT</div></div>
<div class="two"><div><h3>Ten stage types</h3><div class="pills"><s>check-in</s><s>service</s><s>checkpoint</s><s>form</s><s>order</s><s>collection</s><s>waiting period</s><s>payment</s><s>notification</s><s>check-out</s></div><p class="mut">Stages branch on outcomes.</p>
<h3 style="margin-top:18px">Example: a clinic</h3><div class="chain"><s>Check-in</s><s>Triage</s><s>Consult</s><s class="opt">Lab, if ordered</s><s>Pharmacy</s><s>Checkout</s></div></div>
<img class="portal" src="assets/05-booking-portal.png"></div>''')

slide(6,'MOATS','Three things rivals cannot match at our price: an AI that acts, messages that cost almost nothing, and setup in plain English',
'''<div class="g3 cards tallc"><div><h3>WhatsApp AI with 8 live tools</h3><p>It books, checks in, cancels, reports queue position and wait time, sends a payment link, and hands off to a human. On the business's own number.</p></div>
<div><h3>Free channels first</h3><div class="wf"><s style="width:100%">Live screen <b>$0</b></s><s style="width:86%">Web push <b>$0</b></s><s style="width:72%">Email <b>$0.0001</b></s><s style="width:58%" class="last">WhatsApp last, capped daily</s></div><p>Each business pays Meta on its own account. This routing cuts their bill; none of it is our cost.</p><p class="mut">Target: 65%+ of alerts on free channels '''+M+'''</p></div>
<div><h3>AI Copilot</h3><p>60+ settings changed by plain English: explain, confirm, log, one-click undo.</p></div></div>
<div class="callout sm">Meta began charging for in-window messages on 1 October 2026. Free-first routing turns that into a saving for our customers.</div>''')

slide(7,'TRACTION','Two founders shipped a production platform: 5 businesses signed, 3 paying, stress-tested at a live event',
'''<div class="g3 big"><div><b class="blue">5</b><p>partner businesses signed<small>3 paid · 2 in trial</small></p></div>
<div><b class="blue">1</b><p>live stress-test at a South African school event</p></div>
<div><b class="blue">82</b><p>data models in production<small>14 industry blueprints · payment rails in 3 countries</small></p></div></div>''',
foot='Pre-scale. No retention cohorts yet; that is what the next 12 months measure.')

slide(8,'FOCUSED WEDGE','We sell where multi-stage pain is highest: clinics first, then auto service, then events and salons',
'''<div class="g3 cards tallc"><div><span class="rk">#1</span><h3>Clinics and diagnostics</h3><p>Triage, consult, lab, pharmacy. Encrypted notes and prescriptions, ticket-only lobby TV. Runs beside the existing record system.</p></div>
<div><span class="rk">#2</span><h3>Auto and tech service</h3><p>Digital inspection with photos, multi-day "awaiting parts" hold, quote approval by WhatsApp, payment before key release.</p></div>
<div><span class="rk">#3</span><h3>Events, venues and salons</h3><p>Party-sized entitlements that cannot be redeemed twice. Proven at a live event.</p></div></div>
<div class="callout sm">Signed today: clinics and schools. Banks, restaurants and retail are supported and taken inbound only.</div>''')

slide(9,'MARKET','1.28M serviceable sites in three countries, most with no queue software: a $1.12B opportunity',
'''<div class="two"><table><tr><th></th><th>Sites (1 to 10 branches)</th><th>Revenue per site</th><th>SAM</th></tr>
<tr><td>United States</td><td>630,000</td><td>$1,260</td><td><b>$795M</b></td></tr><tr><td>India</td><td>590,000</td><td>$460</td><td><b>$272M</b></td></tr><tr><td>South Africa</td><td>60,000</td><td>$830</td><td><b>$50M</b></td></tr>
<tr class="tot"><td>Total</td><td>1.28M</td><td></td><td><b>$1.12B</b></td></tr></table>
<div class="side"><p><b class="blue">&lt;15%</b> estimated SMB adoption of any queue software</p><p><b class="blue">$15M–$35M</b> ARR target in 3 to 5 years, at 1.5% to 3% of sites</p><p><b class="blue">$322M</b> first: South Africa and India, then the US</p></div></div>''',
foot='Modeled from published site counts and Qmova price points. Revenue per site includes payments.')

slide(10,'BUSINESS MODEL','Flat subscription plus a share of payments: about 85% modeled software margin, with messaging billed to the customer',
'''<table class="price"><tr><th></th><th>Basic</th><th>Growth</th><th>Plus</th><th>Enterprise</th></tr>
<tr><td>USD</td><td>$49</td><td>$99</td><td>$199</td><td>$399</td></tr><tr><td>INR</td><td>₹1,999</td><td>₹3,999</td><td>₹7,999</td><td>₹14,999</td></tr><tr><td>ZAR</td><td>R699</td><td>R1,399</td><td>R2,499</td><td>R4,999</td></tr><tr><td>EUR</td><td>€49</td><td>€89</td><td>€179</td><td>€349</td></tr>
<tr class="un"><td>Unlocks</td><td>1 branch, 3 stages</td><td>Unlimited stages, WhatsApp AI, voice TV</td><td>3 branches, cross-branch analytics</td><td>Up to 10 branches, SSO, API<br><i>+$39 per extra branch, rolling out Q1 2027</i></td></tr></table>
<div class="g3 mini"><div><b>Subscription</b>Monthly; annual is 10 months' price. 14-day Growth trial, no card.</div><div><b>Payments take-rate</b>Target 1.5% to 2.5% blended net fee on money taken online. Counter payments are 0%.</div><div><b>Margin '''+M+'''</b>$99 − about $12 of AI, hosting and email: 88% US, 84% South Africa, 75% India. Customers pay Meta directly.</div></div>''')

def row(l,*c): return '<tr><td>'+l+'</td>'+''.join(f'<td class="{ "y" if x.startswith("Yes") or x.startswith("~") or x.startswith("Any b") or x.startswith("10 ") else ""}">{x}</td>' if i==0 else f'<td>{x}</td>' for i,x in enumerate(c))+'</tr>'
slide(11,'COMPETITION','Same clinic, same volume: Qmova costs about 85% less than Waitwhile or Qminder',
'<table class="cmp"><tr><th></th><th class="q">Qmova</th><th>Waitwhile</th><th>Qminder</th><th>Qmatic / Wavetec</th><th>Calendly</th></tr>'+
row('Yearly cost, 4,500 visits a month (US)','~$1,150','$7,900 to $10,900','$9,500+','Quote','n/a')+
row('Kiosk and lobby TV','Any browser','Any device','iPad, Apple TV','Vendor kiosks','n/a')+
row('Bookings and walk-ins in one queue','Yes','Yes','Yes','Partial','No')+
row('Multi-stage journeys','10 stage types, branching','Partial','Partial','Yes','No')+
row('WhatsApp built in','Yes','Add-on (Zapier)','No (SMS)','Wavetec: yes','No')+
row('AI that books and checks in by chat','Yes','Partial (wait estimates)','Partial (analytics)','Partial','No')+
row('Role-based staff station with records','Yes','Partial','Partial','No','No')+
row('Deposits and payments on local rails','Yes','Add-on (Square)','No','Quote','Partial (Stripe, PayPal)')+
row('Local-currency pricing','Yes','USD','USD','Quote','USD')+'</table>',
foot='In India and South Africa, where rivals bill in dollars, the saving is 89% to 95%. Waitwhile and Qminder cells read from their own pages on 20 December 2026. Qmova cost modeled.')

slide(12,'GO-TO-MARKET','Every ticket, live pass and lobby TV shows Qmova to the next business owner',
'''<div class="two"><div class="list"><p><b>Self-serve.</b> 14-day Growth trial, setup from an industry blueprint.</p><p><b>Built-in loop.</b> Customers of one business are owners of another. They see the pass, the WhatsApp ticket and the TV. <span class="mut">Designed; not yet measured.</span></p><p><b>Channel partners.</b> Clinic consultants, card-terminal resellers, auto trade associations.</p><p><b>White-glove.</b> Only for multi-branch chains.</p></div>
<div class="side"><h3>What a customer can cost us '''+M+'''</h3><p><b class="blue">$800</b> United States</p><p><b class="blue">$500</b> South Africa</p><p><b class="blue">$240</b> India</p><small>CAC ceiling for 3:1 LTV to CAC at 4% monthly churn.</small></div></div>''')

slide(13,'TEAM AND ROADMAP','A builder and a seller on two continents, with 12 months to prove repeatable growth',
'''<div class="team"><div class="p"><img src="assets/team-abhimanyu.png"><div><h3>Abhimanyu Negi</h3><i>Co-Founder and Lead Engineer · India</i><p>Computer Science student at Scaler School of Technology; architected Qmova's 82-model multi-tenant OS from scratch.</p></div></div>
<div class="p"><img src="assets/team-eugene.png"><div><h3>Nkoto Eugene Innocent</h3><i>Co-Founder, Business Development and Sales · South Africa</i><p>On-the-ground B2B sales lead in South Africa; closed Qmova's first 5 partner businesses across clinics and schools.</p></div></div></div>
<div class="two rm"><ol><li>Convert both trials; publish three case studies with measured no-show change</li><li>Measure payments attach rate and channel mix across all paying sites</li><li>25 paying sites, then 100 by month 12 and 150+ by month 18</li><li>Start SOC 2 and add SMS, the two gates to the US</li></ol>
<div class="ask"><span>18-month goal</span><b>5 → 150+ paying venues</b>Across South Africa and India, with self-serve onboarding finished and SOC 2 under way for US expansion.</div></div>''')

slide(14,'APPENDIX A1 · SAM','The SAM is built from site counts per country, and holds up under narrower cuts',
'''<div class="two"><table><tr><th>Cut</th><th>SAM</th></tr><tr><td>All segments, three countries</td><td><b>$1.12B</b></td></tr><tr><td>Subscription only, no payments</td><td>$955M</td></tr><tr><td>Top three verticals only</td><td>$857M</td></tr><tr><td>Clinics only</td><td>$316M</td></tr></table>
<div class="side"><h3>Anchor facts (published)</h3><p><b class="blue">218,066</b> US physician-office establishments (Census CBP 2023)</p><p><b class="blue">5.36 lakh</b> facilities on India's ABDM registry (July 2026)</p><p><b class="blue">71%</b> of US practices have under 25% of patients self-scheduling (MGMA, 2025)</p></div></div>''',foot='SAM cuts are modeled.')

slide(15,'APPENDIX A2 · UNIT ECONOMICS','Five kept appointments pay for a year of Qmova',
'''<div class="two"><div class="side"><h3>The customer's side: a 150-visit-a-day clinic '''+M+'''</h3><p><b class="blue">64–92 h</b> reception time saved a month</p><p><b class="blue">59–94</b> no-shows recovered a month</p><p><b class="blue">24 → 11 min</b> average peak wait, by smoothing arrivals 8%</p><p><b class="blue">~⅔</b> off the clinic's own Meta bill (target)</p></div>
<table><tr><th>Qmova's side '''+M+'''</th><th>US</th><th>India</th><th>South Africa</th></tr><tr><td>ARPU per month</td><td>$105</td><td>$38</td><td>$69</td></tr><tr><td>Gross profit per month</td><td>$95</td><td>$28</td><td>$59</td></tr><tr><td>LTV at 4% monthly churn</td><td>$2,390</td><td>$710</td><td>$1,485</td></tr><tr><td>LTV at 2% monthly churn</td><td>$4,770</td><td>$1,420</td><td>$2,970</td></tr><tr><td>CAC ceiling, 3:1</td><td><b>$800</b></td><td><b>$240</b></td><td><b>$500</b></td></tr></table></div>''',
foot='Modeled. First measured before-and-after from a paying clinic replaces this.')

slide(16,'APPENDIX A3 · ARCHITECTURE','Built as a multi-tenant system from the first commit',
'''<div class="g3 cards"><div><h3>Stack</h3><p>Next.js 16, NestJS 11, PostgreSQL with Prisma (82 models), Redis and BullMQ, Socket.IO.</p></div>
<div><h3>Isolation and encryption</h3><p>Every query scoped by tenant from the signed token, with Postgres row-level security behind it. AES-256-GCM on clinical notes, prescriptions and provider secrets.</p></div>
<div><h3>Access</h3><p>Five roles, per-branch scoping, SAML and OIDC single sign-on, API keys, signed outbound webhooks.</p></div></div>
<div class="callout sm">Not yet: SOC 2, HIPAA BAA, external penetration test. On the US-expansion roadmap.</div>''')

EXTRA='''
/* polish pass */
.s{padding:36px 64px 30px}.s:not(.cover)::before{content:"";position:absolute;left:0;top:0;width:6px;height:100%;background:linear-gradient(#1571FF,#60A5FA)}
h1{font-size:36px;margin:24px 0 8px;max-width:1120px}.body{gap:22px}
.cards h3{font-size:23px}.cards p{font-size:17px}.cards i{font-size:12px}.cards>div{padding:28px;box-shadow:0 1px 2px rgba(15,23,42,.05)}
.tallc>div{min-height:300px}.rk{font-size:54px}
.callout{font-size:23px;padding:22px 26px}.callout.sm{font-size:17px;padding:17px 22px}
.big b{font-size:92px!important}.big>div{padding:26px 28px!important}.big p{font-size:19px}.big small{font-size:13px}
.s.photo .big b{font-size:66px!important}.s.photo .big>div{padding:18px 24px!important}
.strip span{font-size:14.5px}.ban{height:128px}
table{font-size:18px}th{font-size:12px;padding:14px 18px}td{padding:17px 18px}
.side b.blue{font-size:38px}.side p{font-size:16px}.side h3{font-size:18px}.side{gap:18px}
.price td,.price th{font-size:19px}.price td{padding:13px 16px}.price .un td{font-size:13px}.mini>div{font-size:13.5px}.mini b{font-size:15.5px}
.cmp{font-size:14px}.cmp td,.cmp th{padding:10.5px 14px}.cmp tr:nth-child(2) td{font-size:16px}
.list p{font-size:19px;padding:17px 0}
.flow div{font-size:14px;padding:18px}.flow h4{font-size:19px}.pills s,.chain s{font-size:13.5px;padding:8px 13px}.two h3{font-size:18px}.portal{height:350px}
.p{padding:20px}.p img{width:124px;height:124px}.p h3{font-size:22px}.p i{font-size:11.5px}.p p{font-size:14px}
.rm ol{font-size:15.5px;gap:11px}.ask{font-size:15px;padding:24px 28px}.ask b{font-size:34px}
.shots{height:490px}figcaption{font-size:13.5px}.note{font-size:21px}
.foot{font-size:11.5px}.wf s{font-size:13.5px;padding:7px 11px}
.cover h1{max-width:none;font-size:46px}
.cards>div{min-height:220px}.p p{font-size:15px}.p i{font-size:12px}.rm ol{font-size:16.5px}.team{gap:24px}.rm{gap:24px}.big small{font-size:14px}'''
CSS='''@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Geist+Mono:wght@500;600&family=Newsreader:ital,wght@1,500&display=swap');
@page{size:1280px 720px;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#0F172A;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.s{width:1280px;height:720px;padding:34px 64px 30px;background:#F8FAFC;position:relative;overflow:hidden;page-break-after:always;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:center;font:600 11px 'Geist Mono',monospace;letter-spacing:.08em;text-transform:uppercase;color:#64748B}
.top .url{color:#1571FF;text-transform:none;letter-spacing:0}.top img{height:16px}
h1{font-size:33px;line-height:1.16;font-weight:800;letter-spacing:-.025em;margin:26px 0 22px;max-width:1080px}
.body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:20px;min-height:0}
.foot{font-size:11px;color:#64748B;margin-top:10px}.mut{color:#64748B;font-size:13px}
.blue{color:#1571FF}.red{color:#DC2626}
.tag{font:600 9.5px 'Geist Mono',monospace;text-transform:uppercase;letter-spacing:.06em;background:#EEF4FF;color:#1D4ED8;border-radius:99px;padding:2px 7px;vertical-align:middle}
.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.big>div{background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:26px}.big b{font:800 84px/1 'Plus Jakarta Sans';letter-spacing:-.04em;display:block}
.big p{font-size:17px;font-weight:600;margin-top:12px;line-height:1.35}.big small{display:block;font-size:12px;color:#64748B;font-weight:500;margin-top:6px}
.ban{width:100%;height:118px;object-fit:cover;object-position:center 35%;border-radius:14px}.big b{font-size:64px!important}.big>div{padding:18px 24px!important}.strip{display:flex;gap:12px}.strip span{flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:11px 14px;font-size:13.5px;color:#475569}.strip b{color:#0F172A;display:block}
.cards>div{background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:24px;position:relative}.cards h3{font-size:20px;font-weight:700;letter-spacing:-.01em}
.cards i{font-style:normal;font:600 11px 'Geist Mono';color:#64748B;display:block;margin:4px 0 12px}.cards p{font-size:15px;line-height:1.5;color:#334155;margin-top:10px}
.tallc>div{min-height:270px}.rk{font:800 44px 'Plus Jakarta Sans';color:#1571FF;display:block;margin-bottom:6px}
.callout{background:#0F172A;color:#fff;border-radius:14px;padding:18px 24px;font-size:20px;font-weight:700;text-align:center}.callout.sm{font-size:15px;font-weight:600;padding:14px 20px}
.shots{display:flex;gap:22px;height:470px}figure{background:#fff;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
figure img{width:100%;flex:1;object-fit:cover;object-position:top left;min-height:0}figcaption{font-size:12.5px;padding:9px 12px;border-top:1px solid #E2E8F0;color:#475569}figcaption b{color:#0F172A}
.tall{width:240px;flex:none}.tall img{object-position:top center}.grid2{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:16px;min-height:0}
.note{background:#1571FF;color:#fff;border-radius:14px;padding:22px;font-size:19px;font-weight:700;line-height:1.3;display:flex;flex-direction:column;justify-content:center}.note small{font-size:11px;font-weight:500;opacity:.8;margin-top:10px}
.flow{display:flex;align-items:center;gap:12px}.flow div{flex:1;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:14px 16px;font-size:12.5px;color:#475569}.flow h4{font-size:16px;color:#0F172A;margin-bottom:3px}
.flow .hl{border-color:#1571FF;background:#EEF4FF}.flow u{text-decoration:none;font-size:22px;color:#1571FF;font-weight:700}
.two{display:grid;grid-template-columns:1.25fr 1fr;gap:32px;align-items:center}.two h3{font-size:16px;font-weight:700;margin-bottom:10px}
.pills,.chain{display:flex;flex-wrap:wrap;gap:7px}.pills s,.chain s{text-decoration:none;font:600 12px 'Geist Mono';background:#fff;border:1px solid #CBD5E1;border-radius:99px;padding:6px 11px}
.chain s{background:#0F172A;color:#fff;border-color:#0F172A;border-radius:8px}.chain s.opt{background:#fff;color:#1571FF;border:1.5px dashed #1571FF}.pills+.mut{margin-top:8px}
.portal{height:330px;width:100%;object-fit:cover;object-position:top;border-radius:14px;border:1px solid #E2E8F0}
.wf{display:flex;flex-direction:column;gap:5px;margin:12px 0}.wf s{text-decoration:none;background:#DCFCE7;color:#166534;border-radius:7px;padding:6px 10px;font-size:12.5px;font-weight:600;display:flex;justify-content:space-between}.wf .last{background:#FEF3C7;color:#92400E}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;font-size:15px}th{font:600 11px 'Geist Mono';text-transform:uppercase;letter-spacing:.05em;color:#64748B;text-align:left;padding:12px 16px;background:#F1F5F9}
td{padding:13px 16px;border-top:1px solid #E2E8F0}.tot td{background:#EEF4FF;font-weight:700}
.side{display:flex;flex-direction:column;gap:14px}.side p{font-size:14.5px;color:#334155;line-height:1.4}.side b.blue{font-size:30px;font-weight:800;letter-spacing:-.02em;display:block}.side small{color:#64748B;font-size:12px}
.price td,.price th{text-align:center;font-size:16px;font-weight:600}.price td:first-child,.price th:first-child{text-align:left;color:#64748B;font:600 11px 'Geist Mono'}.price th:nth-child(3){background:#1571FF;color:#fff}.price td:nth-child(3){background:#F5F9FF}
.price .un td{font-size:12px;font-weight:500;color:#475569;line-height:1.4}.price .un i{color:#1571FF;font-style:normal;font-weight:600}
.mini>div{background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:14px 16px;font-size:12.5px;line-height:1.45;color:#475569}.mini b{display:block;color:#0F172A;font-size:14px;margin-bottom:4px}
.cmp{font-size:12.5px}.cmp td,.cmp th{padding:8.5px 12px}.cmp td:first-child{font-weight:600}.cmp th.q{background:#1571FF;color:#fff}.cmp td:nth-child(2){background:#F0F6FF;font-weight:700;color:#1D4ED8}
.cmp tr:nth-child(2) td{font-size:14px;font-weight:700}.cmp tr:nth-child(2) td:nth-child(3),.cmp tr:nth-child(2) td:nth-child(4){color:#DC2626}
.list p{font-size:16px;line-height:1.45;padding:13px 0;border-bottom:1px solid #E2E8F0;color:#334155}.list b{color:#0F172A}
.team{display:grid;grid-template-columns:1fr 1fr;gap:20px}.p{display:flex;gap:16px;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:16px;align-items:center}.p img{width:104px;height:104px;border-radius:14px;object-fit:cover;flex:none}
.p h3{font-size:19px}.p i{font-style:normal;font:600 10.5px 'Geist Mono';color:#1571FF;display:block;margin:3px 0 7px}.p p{font-size:12.5px;color:#475569;line-height:1.4}
.rm{grid-template-columns:1fr 1fr;align-items:stretch}.rm ol{padding-left:20px;font-size:13.5px;line-height:1.45;color:#334155;display:flex;flex-direction:column;gap:9px;justify-content:center}
.ask{background:#1571FF;color:#fff;border-radius:16px;padding:20px 24px;font-size:13.5px;line-height:1.45}.ask span{font:600 11px 'Geist Mono';text-transform:uppercase;letter-spacing:.08em;opacity:.8}.ask b{display:block;font-size:28px;font-weight:800;letter-spacing:-.02em;margin:4px 0 8px}
.dark{background:radial-gradient(1000px 600px at 85% 20%,#12306b 0%,#0B1220 55%,#070B14 100%);color:#fff}.dark .top{color:#94A3B8}.dark .top .url{color:#60A5FA}
.cover{padding-bottom:0}.cv{flex:1;display:flex;gap:30px;align-items:center;min-height:0}.cl{width:560px;flex:none}.lg{height:26px;margin-bottom:26px}
.cover h1{font-size:44px;line-height:1.1;margin:0 0 18px}.cover em{font-family:'Newsreader',serif;font-weight:500;color:#60A5FA}.sub{font-size:17px;line-height:1.5;color:#CBD5E1}
.chips{display:flex;gap:8px;margin:22px 0;flex-wrap:wrap}.chips b{font:600 11.5px 'Geist Mono';border:1px solid #334155;background:rgba(255,255,255,.05);border-radius:99px;padding:7px 12px}
.qr{display:flex;gap:14px;align-items:center;font-size:13px;color:#CBD5E1}.qr img{width:84px;height:84px;border-radius:10px;background:#fff;padding:5px}.qr strong{color:#fff;font-size:15px}
.cr{flex:1;position:relative;height:520px}.desk{position:absolute;right:-90px;top:50px;width:640px;border-radius:14px;box-shadow:0 30px 80px rgba(0,0,0,.55);border:1px solid #1E293B}
.ph{position:absolute;left:10px;top:10px;width:212px;height:440px;object-fit:cover;object-position:top;border-radius:26px;border:6px solid #0B1220;box-shadow:0 30px 70px rgba(0,0,0,.6)}'''
CSS+=EXTRA
open('deck.html','w').write(f'<!doctype html><html><head><meta charset="utf-8"><title>Qmova Pitch Deck</title><style>{CSS}</style></head><body>{"".join(S)}</body></html>')
print(len(S),'slides')
