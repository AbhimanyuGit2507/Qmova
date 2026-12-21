#!/usr/bin/env python3
"""Qmova reading deck. Writes reading-deck.html (16:9, 1280x720 per slide).
Render: google-chrome --headless=new --no-pdf-header-footer --print-to-pdf=Qmova_Reading_Deck.pdf reading-deck.html
Every number carries one of three marks: verified in the product, published by a third party, or modeled."""
from math import factorial

S = []
def slide(sec, title, lede, body, foot='', cls=''):
    S.append(dict(sec=sec, title=title, lede=lede, body=body, foot=foot, cls=cls))

V = '<span class="ev v">Verified in product</span>'
P = '<span class="ev p">Published source</span>'
M = '<span class="ev m">Modeled</span>'
def v(t): return f'<span class="ev v">{t}</span>'
def p(t): return f'<span class="ev p">{t}</span>'
def m(t): return f'<span class="ev m">{t}</span>'

BLUE, AMBER, GREEN, RED, INK, MUTE, LINE, GREY = '#1571FF', '#D97706', '#0F9D75', '#D92D20', '#0C1A30', '#66758A', '#DCE4EE', '#A3B0C2'

def dots(on, color, size=118):
    """10x10 unit chart: `on` of 100 filled."""
    step = size / 10; r = step * 0.36; out = []
    for i in range(100):
        x = (i % 10) * step + step / 2; y = (i // 10) * step + step / 2
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{color if i < on else "#DCE4EE"}"/>')
    return f'<svg width="{size}" height="{size}" viewBox="0 0 {size} {size}" style="flex:none">{"".join(out)}</svg>'

def browser(src, pos='top left'):
    return f'<div class="browser"><div class="bar"><i></i><i></i><i></i></div><img src="assets/{src}" style="object-position:{pos}"></div>'

CSS = r'''
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400;1,6..72,500&family=Geist+Mono:wght@500;600&display=swap');
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--paper:#F6F8FB;--card:#fff;--ink:#0C1A30;--ink2:#34445C;--mute:#66758A;--line:#DCE4EE;--blue:#1571FF;--deep:#0B3FA6;--bsoft:#EAF2FF;--amber:#D97706;--asoft:#FFF3DC;--green:#0F9D75;--gsoft:#E2F6EE;--red:#D92D20;--rsoft:#FDECEA}
body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:13px;line-height:1.45}
.s{width:1280px;height:720px;padding:28px 56px 22px;display:flex;flex-direction:column;position:relative;overflow:hidden;background:var(--paper);page-break-after:always}
.hd{display:flex;align-items:center;justify-content:space-between;height:22px;flex:none}
.hd img{height:14px;display:block}
.hd .sec{font-weight:600;font-size:12px;color:var(--mute)}
.tk{font:600 11px 'Geist Mono',monospace;color:var(--ink2);background:#fff;border:1px solid var(--line);border-left:3px dotted var(--line);border-radius:5px;padding:3px 9px 3px 10px}
.tk b{color:var(--blue);font-weight:600}
h1{font-size:28.5px;line-height:1.17;font-weight:800;letter-spacing:-.022em;margin:15px 0 7px;max-width:1080px;flex:none}
.lede{font:400 16.5px/1.46 'Newsreader',Georgia,serif;color:var(--ink2);max-width:1010px;flex:none}
.bd{flex:1;min-height:0;margin-top:15px;display:flex;gap:24px}
.ft{flex:none;display:flex;justify-content:space-between;align-items:flex-end;gap:30px;font-size:10.5px;line-height:1.4;color:var(--mute);padding-top:9px;margin-top:11px;border-top:1px solid var(--line)}
.ft .src{max-width:960px}.ft .url{white-space:nowrap;color:var(--ink2);font-weight:600}
.ev{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600;color:var(--ink2);white-space:nowrap;vertical-align:middle}
.ev::before{content:"";width:7px;height:7px;flex:none;display:inline-block}
.ev.v::before{background:var(--green);border-radius:50%}
.ev.p::before{background:var(--blue);transform:rotate(45deg);width:6px;height:6px}
.ev.m::before{border:1.6px solid var(--amber);border-radius:50%}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px}
.col{display:flex;flex-direction:column;gap:14px;min-width:0}
.row{display:flex;gap:16px;min-width:0}
.f1{flex:1;min-width:0}
h3{font-size:15.5px;font-weight:700;letter-spacing:-.01em;line-height:1.25}
h4{font-size:12.5px;font-weight:700;line-height:1.3}
p{color:var(--ink2)}
.sm{font-size:13px;line-height:1.48}.xs{font-size:11.5px;line-height:1.4;color:var(--mute)}
.ser{font-family:'Newsreader',Georgia,serif;font-size:15px;line-height:1.45;color:var(--ink2)}
.num{font-weight:800;letter-spacing:-.035em;line-height:1;font-variant-numeric:tabular-nums}
.mono{font-family:'Geist Mono',monospace}
.blue{color:var(--blue)}.red{color:var(--red)}.green{color:var(--green)}.amber{color:var(--amber)}.mute{color:var(--mute)}
b,strong{font-weight:700;color:var(--ink)}
.pill{display:inline-block;font-size:11px;font-weight:600;border:1px solid var(--line);background:#fff;border-radius:99px;padding:3px 9px;color:var(--ink2);white-space:nowrap}
.browser{border:1px solid #C9D3E0;border-radius:9px;overflow:hidden;background:#fff;box-shadow:0 10px 24px -14px rgba(12,26,48,.35);display:flex;flex-direction:column}
.browser .bar{height:15px;background:#EEF2F7;display:flex;align-items:center;gap:4px;padding-left:8px;flex:none;border-bottom:1px solid #DCE4EE}
.browser .bar i{width:5px;height:5px;border-radius:50%;background:#C3CEDC}
.browser img{width:100%;display:block;flex:1;min-height:0;object-fit:cover}
.phone{border:6px solid #0C1A30;border-radius:26px;overflow:hidden;background:#fff;box-shadow:0 16px 30px -16px rgba(12,26,48,.5)}
.phone img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.tv{border:7px solid #10151F;border-radius:8px;overflow:hidden;background:#000;box-shadow:0 10px 24px -14px rgba(12,26,48,.5)}
.tv img{width:100%;display:block}
table{border-collapse:collapse;width:100%}
.t th{font-size:11px;font-weight:600;color:var(--mute);text-align:left;padding:8px 12px;border-bottom:1.5px solid var(--ink)}
.t td{padding:8px 12px;border-bottom:1px solid var(--line);font-size:12.5px;color:var(--ink2);vertical-align:top}
.t td:first-child{color:var(--ink);font-weight:600}
.t .r{text-align:right;font-variant-numeric:tabular-nums}
.note{border-left:3px solid var(--blue);padding:2px 0 2px 12px}
.note.a{border-color:var(--amber)}.note.g{border-color:var(--green)}.note.r{border-color:var(--red)}
svg text{font-family:'Plus Jakarta Sans',sans-serif}
.cover{background:#fff}
.cover .bg{position:absolute;inset:0;background:url(assets/hero-ambient.jpg) center/cover;opacity:.55}
.cover>*{position:relative}
'''

# ───────────────────────── 01 cover
slide(None, None, None, '''
<div class="bg"></div>
<div style="display:flex;gap:40px;flex:1;min-height:0;align-items:center">
 <div style="width:590px;flex:none">
  <img src="assets/logo-light.png" style="height:30px;display:block;margin-bottom:34px">
  <div style="font-size:47px;line-height:1.07;font-weight:800;letter-spacing:-.03em">The operating system for every customer visit</div>
  <p class="ser" style="font-size:19px;line-height:1.45;margin-top:18px;max-width:540px">Bookings, walk-ins, staff stations, the lobby screen and payments, run from one browser tab. Built for businesses with one to ten branches and priced in their own currency.</p>
  <div style="margin-top:26px;display:grid;grid-template-columns:auto 1fr;gap:9px 14px;align-items:baseline;font-size:14px;max-width:540px">
   <b>Live</b><span style="color:var(--ink2)">in production at qmova.yqbuddy.com</span>
   <b>5 businesses</b><span style="color:var(--ink2)">signed: 3 paying, 2 in trial</span>
   <b>From $49</b><span style="color:var(--ink2)">a month, or ₹1,999, R699, €49</span>
  </div>
  <div style="display:flex;gap:14px;align-items:center;margin-top:28px">
   <img src="assets/qr-site.png" style="width:74px;height:74px;border:1px solid var(--line);border-radius:8px;padding:4px;background:#fff">
   <div class="sm"><b>Scan to open the live site</b><br>Reading deck, December 2026<br>Abhimanyu Negi and Nkoto Eugene Innocent, co-founders</div>
  </div>
 </div>
 <div style="flex:1;position:relative;height:560px">
  <div class="browser" style="position:absolute;right:0;top:20px;width:430px;height:500px"><div class="bar"><i></i><i></i><i></i></div><img src="assets/05-booking-portal.png" style="object-position:top"></div>
  <div class="phone" style="position:absolute;left:6px;bottom:6px;width:204px;height:408px"><img src="assets/01-customer-phone.png"></div>
 </div>
</div>''', cls='cover')

# ───────────────────────── 02 one page
def sumcard(k, big, txt, ev, where):
    return f'<div class="card" style="display:flex;flex-direction:column;gap:6px;padding:18px 22px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h4 class="mute">{k}</h4>{ev}</div><div class="num" style="font-size:44px;margin:6px 0 4px">{big}</div><p class="ser" style="flex:1">{txt}</p><div class="xs">{where}</div></div>'
slide('Summary', 'Qmova in one page: a complete visit system for small multi-branch businesses, at about 85% less than the cloud incumbents',
 'Read this slide and you have the argument. Each box is one step of it, and the rest of the deck is the evidence behind that box, in the same order.',
 '<div style="display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:14px;flex:1">' +
 sumcard('The problem', '<span class="red">23%</span>', 'of medical appointments are missed, and 60% of consumers have walked out of a line. The business loses the slot and the customer loses the hour.', P, 'Slides 3 and 4') +
 sumcard('The gap', '$550–$870', 'a month is what a cloud queue system costs a busy clinic. Hardware vendors only quote. Calendar links stop at the door. Nothing fits a business with 1 to 10 branches.', P, 'Slide 5') +
 sumcard('The product', '1 browser tab', 'runs bookings, walk-ins, staff stations, the lobby TV and payments, with a WhatsApp AI on the business’s own number. No kiosks and no app downloads.', V, 'Slides 6 to 10') +
 sumcard('The proof', '5 signed', 'businesses: 3 paying and 2 in trial, as reported by the founders, and one live school event in South Africa. Two founders built it: 82 data models and payment rails in three countries.', '<span class="xs">Founder-reported</span>', 'Slides 11 and 12') +
 sumcard('The market', '$1.12B', 'serviceable market across 1.28M sites in the US, India and South Africa. We start where WhatsApp and local currency decide the sale: $322M.', M, 'Slides 13 and 14') +
 sumcard('The model', '$49–$399', 'a month, flat, in local currency, plus a target fee of 1.5% to 2.5% on money taken online. Software margin on a Growth account: 75% to 88%.', M, 'Slides 15 to 18') +
 '</div>',
 'The 85% figure compares one US branch at 4,500 visits a month: Qmova about $1,150 a year against $7,900 to $10,900 (Waitwhile) and $9,500+ (Qminder). Detail on slide 16.')

# ───────────────────────── 03 problem
def statrow(vis, big, cls, head, txt):
    return f'<div style="display:flex;gap:18px;align-items:center">{vis}<div><div class="num {cls}" style="font-size:44px">{big}</div><h3 style="margin:5px 0 3px">{head}</h3><p class="sm">{txt}</p></div></div>'
pref = f'''<svg width="118" height="118" viewBox="0 0 118 118" style="flex:none"><text x="0" y="20" font-size="11" font-weight="600" fill="{INK}">Text update</text><rect x="0" y="27" width="{118*.68:.0f}" height="18" rx="4" fill="{BLUE}"/><text x="{118*.68+5:.0f}" y="40" font-size="11" font-weight="700" fill="{INK}">68%</text>
<text x="0" y="78" font-size="11" font-weight="600" fill="{INK}">Phone call</text><rect x="0" y="85" width="{118*.16:.0f}" height="18" rx="4" fill="{GREY}"/><text x="{118*.16+5:.0f}" y="98" font-size="11" font-weight="700" fill="{INK}">16%</text></svg>'''
slide('Problem', 'Nearly 1 in 4 appointments is a no-show, and 3 in 5 customers have walked out of a line',
 'A missed appointment and an abandoned line look like two problems. They share one cause: the customer cannot see the line, and the business cannot see who is really coming. Both sides guess, and both lose.',
 '<div class="col" style="width:610px;flex:none;justify-content:space-between;gap:10px">' +
 statrow(dots(23, RED), '23%', 'red', 'of medical appointments are missed', 'The average across 105 published studies. Each empty slot is a room, a clinician and a fee that cannot be resold an hour later.') +
 statrow(dots(60, RED), '60%', 'red', 'of consumers have left a line before being served', 'They do not complain. They leave, and the business never learns how many sales walked out of the door.') +
 statrow(pref, '68%', 'blue', 'want a text update; 16% want a phone call', 'Auto-service customers, asked how they want to hear about their car. Most businesses still phone, or say nothing.') +
 '</div><div class="col f1" style="gap:12px"><img src="assets/waiting-room.jpg" style="width:100%;height:176px;object-fit:cover;object-position:center 35%;border-radius:12px;display:block">' +
 '''<div class="card f1" style="padding:14px 18px"><h4 style="margin-bottom:8px">What it costs, by type of business</h4>
 <table class="t"><tr><td style="width:104px">Clinics</td><td>About $200 lost for each empty slot. At a 150-visit-a-day clinic even a 10% no-show rate is 230 empty slots a month.</td></tr>
 <tr><td>Auto service</td><td>Status calls all day: about 1.5 calls for every repair order, three minutes each, answered by the person who should be at the counter.</td></tr>
 <tr><td style="border:0">Events</td><td style="border:0">About 28% of people who register for a free event never arrive, so catering and seats are planned on a guess.</td></tr></table></div></div>''',
 P + ' &nbsp; No-shows: Dantas et al., review of 105 studies. Line abandonment: Waitwhile consumer survey. Text preference: J.D. Power, 2024. The $200 slot figure is widely cited and comes from a vendor (SCI Solutions). Call volumes are our modeling assumption.')

# ───────────────────────── 04 why now
rates = f'''<svg width="238" height="92" viewBox="0 0 238 92">'''.replace('238','236') + ''.join(
 f'<text x="0" y="{16+i*30}" font-size="11" font-weight="600" fill="{INK}">{n}</text><rect x="84" y="{4+i*30}" width="{val/0.0095*96:.0f}" height="16" rx="4" fill="{BLUE}"/><text x="{84+val/0.0095*96+6:.0f}" y="{16+i*30}" font-size="11" font-weight="700" fill="{INK}">${val:.4f}</text>'
 for i, (n, val) in enumerate([('South Africa', .0095), ('United States', .0034), ('India', .0014)])) + '</svg>'
def why(head, vis, txt, sowhat, ev):
    return f'<div class="card f1" style="display:flex;flex-direction:column;gap:10px;padding:18px 20px"><h3 style="min-height:40px">{head}</h3><div style="height:96px;display:flex;align-items:center">{vis}</div><p class="ser" style="flex:1;font-size:14.5px">{txt}</p><div class="note"><h4>What Qmova does with it</h4><p class="sm">{sowhat}</p></div><div>{ev}</div></div>'
slide('Why now', 'Why now: the channel, the payment rails and the price pressure all arrived in the same year',
 'A browser-only visit system would have been a weak product five years ago. It needed customers who already live in one messaging app, instant local payments, and a reason for businesses to care what each message costs. All three are now true in our first two markets.',
 why('The customer is already on WhatsApp', '<div><div class="num" style="font-size:46px">96%</div><div class="sm" style="margin-top:6px">of South African internet users<br>530M+ monthly users in India</div></div>',
     'No app to download and no new habit to teach. A booking, a ticket or a payment link lands in the app people open most often.', 'Bookings, tickets and reminders run on the business’s own WhatsApp number, with an AI that can act.', p('DataReportal 2026; eMarketer')) +
 why('Meta now charges for every utility message', rates,
     'Since 1 October 2026 a utility message is billed even inside the 24-hour window. A business that alerts by WhatsApp alone now pays for every “your turn” message, so routing to free channels has a cash value.', 'Sends by live screen, web push and email first. WhatsApp goes last, under a daily spend cap.', p('Meta rate card, 1 Oct 2026')) +
 why('Instant local payments are normal', '<div><div class="num" style="font-size:46px">24.7B</div><div class="sm" style="margin-top:6px">UPI transactions in India<br>in November 2026 alone</div></div>',
     'Deposits, prepayments and no-show fees can be collected on rails customers use every day. Qmova already connects Stripe, Paystack, Ozow and Razorpay.', 'A deposit or a no-show fee is one tap for the customer, in their own currency.', p('NPCI') + ' &nbsp; ' + V) +
 why('Small practices still book by phone', '<div><div class="num" style="font-size:46px">71%</div><div class="sm" style="margin-top:6px">of US medical groups have under a<br>quarter of patients self-scheduling</div></div>',
     'The need is not being met by the tools on the market. If it were, the phone would not still be the booking system for most small practices.', 'Self-serve booking, check-in and live tracking, set up by the owner without a sales call.', p('MGMA poll, July 2025')),
 'The WhatsApp rates are taken from published copies of Meta’s rate card and should be checked against Meta’s own page before quoting.')

# ───────────────────────── 05 market gap: barbell
def plate(x, w, h, fill): return f'<rect x="{x}" y="{100-h/2}" width="{w}" height="{h}" rx="5" fill="{fill}"/>'
barbell = f'''<svg width="1168" height="212" viewBox="0 0 1168 212">
<defs><pattern id="kn" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="{BLUE}"/><rect width="2" height="6" fill="#4C93FF"/></pattern></defs>
<rect x="120" y="96" width="920" height="8" rx="4" fill="#B9C4D3"/>
<rect x="404" y="92" width="360" height="16" rx="8" fill="url(#kn)"/>
{plate(92,16,58,'#C6D0DD')}{plate(111,18,86,'#AEBBCB')}{plate(132,8,26,'#7D8CA2')}
{plate(1028,8,26,'#7D8CA2')}{plate(1039,26,178,INK)}{plate(1068,24,150,'#17294A')}{plate(1095,20,118,'#243859')}{plate(1118,14,84,'#34496D')}
<text x="150" y="58" font-size="14" font-weight="700" fill="{INK}">Light end</text>
<text x="150" y="76" font-size="12" fill="{MUTE}">Booking links, paper tickets</text>
<text x="1018" y="58" font-size="14" font-weight="700" fill="{INK}" text-anchor="end">Heavy end</text>
<text x="1018" y="76" font-size="12" fill="{MUTE}" text-anchor="end">Queue systems built for banks</text>
<text x="584" y="50" font-size="17" font-weight="800" fill="{INK}" text-anchor="middle">The empty middle</text>
<text x="584" y="70" font-size="12.5" fill="{MUTE}" text-anchor="middle">1.28M sites with 1 to 10 branches, and no product built for them</text>
<rect x="514" y="122" width="140" height="28" rx="14" fill="{BLUE}"/><text x="584" y="141" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">Qmova sits here</text>
<line x1="150" y1="196" x2="1022" y2="196" stroke="{LINE}" stroke-width="1.5"/>
<text x="150" y="186" font-size="11.5" font-weight="700" fill="{INK}">Free to start</text>
<text x="584" y="186" font-size="11.5" font-weight="700" fill="{INK}" text-anchor="middle">$49 to $399 a month, in local currency</text>
<text x="1022" y="186" font-size="11.5" font-weight="700" fill="{INK}" text-anchor="end">$550 to $870 a month, or a hardware quote</text>
<text x="150" y="210" font-size="10.5" fill="{MUTE}">Monthly cost for one busy branch</text>
</svg>'''
slide('Market gap', 'The market is a barbell: free booking links at one end, bank-grade queue systems at the other, and nothing in the middle',
 'Weight sits at both ends of this market and the bar between them is bare. A clinic or workshop with a few branches has outgrown a calendar link, and cannot justify a system priced for a bank’s branch network.',
 '<div class="col f1" style="gap:10px">' + barbell + '''<div class="row" style="gap:18px;flex:1">
 <div class="card" style="width:320px;flex:none"><h3>Booking links and paper</h3><div style="margin:8px 0;display:flex;gap:5px;flex-wrap:wrap"><span class="pill">Calendly</span><span class="pill">Fresha</span><span class="pill">Paper tickets</span></div>
 <p class="sm">Quick to start and cheap. But they end at the booking. There is no queue for walk-ins, no stages inside the visit, no lobby screen and no staff workspace, so the front desk still runs on calling out names.</p></div>
 <div class="card f1" style="border-color:var(--blue);border-width:1.5px"><h3>What the middle needs</h3>
 <p class="sm" style="margin-top:8px">The heavy end’s capability on the light end’s budget: bookings and walk-ins in one queue, visits with several stages, WhatsApp as the main channel, payments on local rails, and no new hardware. It has to be set up by the owner in a day, without a sales call.</p>
 <p class="sm" style="margin-top:8px"><b>That is the product Qmova built,</b> billed in rand, rupees, euros or dollars.</p></div>
 <div class="card" style="width:380px;flex:none"><h3>Priced and built for banks</h3>
 <table class="t" style="margin-top:6px"><tr><td style="padding-left:0;width:112px">Waitwhile</td><td style="padding-right:0">$550 to $690 a month at 4,500 visits, plus SMS</td></tr>
 <tr><td style="padding-left:0">Qminder</td><td style="padding-right:0">$869 a month; kiosk and TV need Apple hardware</td></tr>
 <tr><td style="padding-left:0;border:0">Qmatic, Wavetec</td><td style="padding-right:0;border:0">Quote only, vendor kiosks, weeks to install</td></tr></table></div></div></div>''',
 P + ' &nbsp; Waitwhile and Qminder prices read from their own pricing pages on 20 December 2026. The Waitwhile figure assumes each 500-visit block costs the same. The site count is modeled; see slide 14.')

# ───────────────────────── 06 meet Qmova
def surf(frame, who, head, txt):
    return f'<div class="col f1" style="gap:10px">{frame}<div><div class="xs" style="font-weight:600">{who}</div><h3 style="margin:2px 0 5px">{head}</h3><p class="sm">{txt}</p></div></div>'
slide('Product', 'Qmova runs the whole visit in a browser, with no kiosks and no app to download',
 'One visit record, shown four ways. The customer, the front desk, the specialist and the waiting room each get the screen that suits them, and all four update together. These are screenshots of the product.',
 '<div class="col" style="width:186px;flex:none;gap:10px"><div class="phone" style="width:186px;height:330px"><img src="assets/01-customer-phone.png"></div><div><div class="xs" style="font-weight:600">For the customer</div><h3 style="margin:2px 0 5px">Live pass</h3><p class="sm">Book by WhatsApp, QR or web, then follow the ticket, position, wait and bill in any phone browser.</p></div></div><div class="col f1" style="gap:14px"><div class="row" style="gap:22px">' +
 surf(browser('06b-desk-crop.png').replace('class="browser"', 'class="browser" style="height:205px"'), 'For the front desk', 'Service Desk',
      'Bookings and walk-ins in one list. Call the next person, check in by scan, record a payment or cancel. Appointments hold their slot and walk-ins fill the gaps between them. Shown here: a food venue’s queue.') +
 surf(browser('03b-station-crop.png').replace('class="browser"', 'class="browser" style="height:205px"'), 'For the specialist', 'Station',
      'A workspace arranged for the role: who is with you now, the stages of their visit, today’s schedule and their history. Calling, starting and completing a visit takes two or three taps, with no pop-ups to confirm.') +
 surf('<div class="tv" style="height:205px"><img src="assets/04-lobby-tv.png" style="height:100%;object-fit:cover;object-position:top left"></div>', 'For the waiting room', 'Lobby screen',
      'Any smart TV with a browser. It shows who is next, calls tickets with a chime and a neural voice, and carries a QR code for people to join. A ticket-only mode keeps names off the screen for clinics.') + '''</div><div class="card" style="padding:12px 18px;display:flex;gap:18px;align-items:center"><h4 style="white-space:nowrap">Also in the product</h4><p class="sm">A self check-in kiosk on any tablet, QR door posters, a shared WhatsApp inbox, recurring appointments and waitlists, tax invoices, analytics across branches, and a white-label booking domain.</p></div></div>''',
 V + ' &nbsp; Screens captured from the live product and a demo workspace, December 2026. It runs on the phones, tablets and TVs a business already owns.')

# ───────────────────────── 07 one visit end to end
steps = ['Book', 'Arrive', 'Wait', 'Called', 'Served', 'Check out']
tone = ['b', 'b', 'a', 'g', 'g', 'n']
lanes = [
 ('Customer', 'on their own phone', ['Books on WhatsApp, a QR poster or the web portal. No app and no account.', 'Taps “I’m here” or scans the door QR. Location can be checked first.', 'Watches a live pass: place in line, estimated wait, and what is owed.', 'Phone alerts them. The pass turns to “now serving” with the desk or room.', 'Fills in a form or picks items on the same pass if a stage asks for it.', 'Pays online or at the counter, gets a tax invoice, and rates the visit.']),
 ('Front desk', 'Service Desk', ['The booking appears beside today’s walk-ins.', 'Checks people in by scan, or adds a walk-in with one short form.', 'Runs one queue: appointments hold their slot, walk-ins fill the gaps.', 'Presses “Call next”.', 'Sees every stage move. Reassigns staff if someone is held up.', 'Records cash, card or EFT, or sends a pay link. Unpaid visits cannot be closed by mistake.']),
 ('Specialist', 'Station', [None, None, 'Sees who is next, with their history and answers to intake questions.', 'Taps “Start service”.', 'Writes notes, a prescription or a job form on the visit. “Complete” passes it to the next stage.', None]),
 ('Waiting room', 'Lobby screen', [None, 'The ticket joins the waiting list on screen.', 'Shows who is next and the estimated wait.', 'A chime and a voice call the ticket to its desk.', None, None]),
]
grid = '<div class="sw">' + '<div></div>' + ''.join(f'<div class="st"><span>{i+1}</span>{s}</div>' for i, s in enumerate(steps))
for name, sub, cells in lanes:
    grid += f'<div class="ln"><b>{name}</b><span>{sub}</span></div>' + ''.join(f'<div class="c {tone[i]}">{c}</div>' if c else '<div class="c e"></div>' for i, c in enumerate(cells))
grid += '</div>'
slide('How it works', 'One visit, followed from booking to checkout: four people see the same record at the same moment',
 'Read across for the order of events and down for who is doing what. Nothing is entered twice, and nobody has to ask anybody else where the customer has got to.',
 '''<style>.sw{display:grid;grid-template-columns:112px repeat(6,1fr);gap:6px;flex:1;grid-template-rows:30px repeat(4,1fr)}
 .sw .st{font-weight:700;font-size:13.5px;display:flex;align-items:center;gap:8px}.sw .st span{width:20px;height:20px;border-radius:50%;background:var(--ink);color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center}
 .sw .ln{display:flex;flex-direction:column;justify-content:center}.sw .ln b{font-size:13.5px}.sw .ln span{font-size:11px;color:var(--mute)}
 .sw .c{border-radius:9px;padding:9px 11px;font-size:12px;line-height:1.4;color:var(--ink2);background:#fff;border:1px solid var(--line);display:flex;align-items:center}
 .sw .c.b{background:var(--bsoft);border-color:#CFE0FF}.sw .c.a{background:var(--asoft);border-color:#F6DFA8}.sw .c.g{background:var(--gsoft);border-color:#BFE8D8}
 .sw .c.e{background:repeating-linear-gradient(135deg,transparent 0 6px,#E9EEF4 6px 7px);border-style:dashed}</style>''' + grid,
 V + ' &nbsp; Colours follow the product’s own states: blue for booked and arrived, amber for waiting, green for being served. Hatched cells mean that person has nothing to do at that step.')

# ───────────────────────── 08 journeys
def node(x, y, name, kind, fill='#fff', stroke=LINE, w=100):
    return f'<rect x="{x}" y="{y}" width="{w}" height="46" rx="9" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/><text x="{x+w/2}" y="{y+20}" font-size="12.5" font-weight="700" fill="{INK}" text-anchor="middle">{name}</text><text x="{x+w/2}" y="{y+35}" font-size="10" fill="{MUTE}" text-anchor="middle">{kind}</text>'
def arrow(x1, y1, x2, y2, col=INK): return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="1.6" marker-end="url(#ah)"/>'
dag = f'''<svg width="640" height="188" viewBox="0 0 640 188"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{INK}"/></marker>
<marker id="ab" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{BLUE}"/></marker></defs>
{node(0,22,'Check-in','check-in')}{arrow(100,45,118,45)}{node(120,22,'Triage','service')}{arrow(220,45,238,45)}{node(240,22,'Consult','service')}
{arrow(340,45,418,45)}<text x="379" y="38" font-size="10.5" fill="{MUTE}" text-anchor="middle">no tests</text>
{node(420,22,'Pharmacy','collection')}{arrow(520,45,538,45)}{node(540,22,'Check-out','check-out')}
<path d="M290 68 C290 120 310 139 348 139" fill="none" stroke="{BLUE}" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#ab)"/>
{node(350,116,'Lab','service','#EAF2FF',BLUE)}
<path d="M450 139 C462 139 470 110 470 72" fill="none" stroke="{BLUE}" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#ab)"/>
<text x="282" y="118" font-size="10.5" font-weight="600" fill="{BLUE}" text-anchor="end">outcome:</text><text x="282" y="131" font-size="10.5" font-weight="600" fill="{BLUE}" text-anchor="end">lab ordered</text>
<text x="0" y="12" font-size="11.5" font-weight="700" fill="{INK}">A clinic visit, as the owner draws it</text>
<text x="0" y="182" font-size="10.5" fill="{MUTE}">Solid arrows are the default route. Dashed arrows are taken only when the stage ends with that outcome.</text></svg>'''
types = [('Check-in', 'Arrival, confirmed by QR scan if wanted'), ('Service', 'Work done by a member of staff'), ('Checkpoint', 'A scan that proves the customer reached a point'),
 ('Form', 'Questions the customer answers on their phone'), ('Order', 'A menu or catalogue to choose from'), ('Collection', 'Hand-over of items, counted so none is given twice'),
 ('Waiting period', 'A timed pause, from minutes to days'), ('Payment', 'Money due before the visit can move on'), ('Notification', 'A message sent with no action needed'), ('Check-out', 'The close of the visit, with invoice and rating')]
slide('How it works', 'Every business draws its own visit: ten kinds of stage, joined in any order, branching on what happens',
 'A haircut is one stage. A clinic visit is five or six, and which ones depend on what the doctor finds. Qmova does not hard-code either. The owner lays out the stages on a canvas, or starts from one of 14 industry blueprints and edits it.',
 '<div class="col" style="width:640px;flex:none;gap:12px">' + dag + '''<div class="card f1" style="padding:14px 18px"><h4 style="margin-bottom:8px">The same engine, two other businesses</h4>
 <table class="t"><tr><td style="width:96px;padding-left:0">Auto service</td><td style="padding-right:0">Check-in, inspection form with photos, quote sent for approval, waiting period for parts (days), repair, payment, key collection.</td></tr>
 <tr><td style="padding-left:0;border:0">Event entry</td><td style="padding-right:0;border:0">Check-in by QR, collection of meals or wristbands counted against the size of the party, check-out. Nothing can be collected twice.</td></tr></table><p class="sm" style="margin-top:12px"><b>Each stage can also carry</b> its own instructions for the customer, a rule on which staff roles may run it, a required QR scan, a delay or an expiry, and its own alert settings.</p></div></div>''' +
 '<div class="card f1" style="padding:14px 18px"><h4 style="margin-bottom:6px">The ten kinds of stage</h4><table class="t">' + ''.join(f'<tr><td style="width:118px;padding:6.5px 0">{a}</td><td style="padding:6.5px 0">{b}</td></tr>' for a, b in types) + '</table></div>',
 V + ' &nbsp; Stage types, outcome branching and the 14 blueprints are in the shipped product. A change to a journey applies to new visits; visits already under way finish on the version they started with.')

# ───────────────────────── 09 WhatsApp AI and Copilot
def bub(side, txt, tool=''):
    t = f'<div class="tl">{tool}</div>' if tool else ''
    return f'<div class="bb {side}">{txt}{t}</div>'
chat = '<div class="chat">' + bub('c', 'Hi, can I see the dentist tomorrow morning?') + bub('q', 'Yes. Tomorrow has 09:30 or 11:00 free. Which suits you?', 'looks up open slots') + bub('c', '09:30') + \
 bub('q', 'Booked: dental check-up, tomorrow 09:30. I’ll send your pass now.', 'books the appointment') + '<div class="day">next morning</div>' + bub('c', 'I’m here') + \
 bub('q', 'You’re checked in. Second in line, about 8 minutes.', 'checks in · reads position and wait') + '</div>'
tools = ['Book an appointment', 'Check in for today’s booking', 'Say where you are in the line', 'Estimate the wait', 'Report which stage a visit has reached', 'Send a payment link', 'Cancel a visit', 'Hand over to a person']
slide('Why we win', 'First edge: an AI that does the work in the chat, on the business’s own WhatsApp number',
 'Most chatbots answer questions. This one has eight actions it can take against the live queue and diary, so a customer can book, check in and pay without anyone at the front desk picking up a phone. The owner gets the same idea for settings: say what you want changed, in plain English.',
 '''<style>.chat{background:#EFEAE2;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px;width:310px;flex:none;border:1px solid var(--line)}
 .bb{max-width:86%;padding:7px 10px;border-radius:9px;font-size:12px;line-height:1.38;color:#111B21;background:#fff;align-self:flex-start;box-shadow:0 1px 1px rgba(0,0,0,.06)}
 .bb.c{background:#D9FDD3;align-self:flex-end}.bb .tl{margin-top:4px;font-size:10px;font-weight:600;color:var(--deep)}
 .day{align-self:center;font-size:10px;background:#fff;border-radius:6px;padding:2px 8px;color:#54656F}</style>''' +
 '<div class="col" style="flex:none;gap:6px">' + chat + '<div class="xs" style="width:310px">Illustrative conversation. Blue lines name the action the AI takes.</div></div>' +
 '<div class="col f1" style="gap:12px"><div class="card"><h3>Eight things the AI can do</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:5px 18px;margin-top:10px">' +
 ''.join(f'<div class="sm" style="display:flex;gap:8px;align-items:baseline"><span style="width:6px;height:6px;border-radius:50%;background:var(--blue);flex:none;transform:translateY(-1px)"></span>{t}</div>' for t in tools) + '</div></div>' +
 '''<div class="card f1"><h3>Kept on a short lead</h3><table class="t" style="margin-top:6px">
 <tr><td style="width:128px;padding-left:0">A person can take over</td><td style="padding-right:0">When staff reply, or the customer asks for a human, the AI goes quiet in that chat for two hours.</td></tr>
 <tr><td style="padding-left:0">Its own number</td><td style="padding-right:0">Each business connects its own WhatsApp Business account through Meta’s Cloud API. Customers see the business, not Qmova.</td></tr>
 <tr><td style="padding-left:0;border:0">Same rules as staff</td><td style="padding-right:0;border:0">A booking made by the AI goes through the same slot checks and payment rules as one made at the desk.</td></tr></table></div></div>''' +
 '''<div class="card" style="width:330px;flex:none;display:flex;flex-direction:column"><h3>And for the owner: Copilot</h3><p class="sm" style="margin:8px 0 12px">More than 60 settings can be changed by typing a request, such as “close the main branch at 1pm on Fridays”.</p>''' +
 ''.join(f'<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)"><span class="num" style="font-size:15px;width:16px;color:var(--blue)">{i}</span><div class="sm"><b>{a}</b> {b}</div></div>' for i, (a, b) in enumerate([
  ('Explains', 'what it understood and what will change.'), ('Shows the change', 'as a before-and-after, and waits for a yes.'), ('Applies and logs it', 'with who asked and when.'), ('Undoes it', 'in one click if it was wrong.')], 1)) + '''<div style="margin-top:auto;background:var(--paper);border:1px solid var(--line);border-radius:9px;padding:10px 12px"><div class="xs" style="font-weight:600;margin-bottom:5px">What step 2 looks like (illustration)</div><div class="sm"><b>Main branch, Friday hours</b></div><div class="sm mono" style="font-size:12px;margin-top:3px"><span style="background:var(--rsoft);padding:1px 6px;border-radius:4px;text-decoration:line-through">08:00 – 17:00</span> &nbsp;<span style="background:var(--gsoft);padding:1px 6px;border-radius:4px">08:00 – 13:00</span></div></div></div>''',
 V + ' &nbsp; The eight actions, the two-hour handover and the Copilot confirm-and-undo flow are in the shipped product. The conversation shown is an illustration written for this deck.')

# ───────────────────────── 10 free-first routing
def step(i, name, cost, when, w, tone):
    bg = {'g': 'var(--gsoft)', 'a': 'var(--asoft)'}[tone]; bd = {'g': '#BFE8D8', 'a': '#F6DFA8'}[tone]
    return f'<div style="display:flex;align-items:center;gap:12px"><div style="width:{w}px;background:{bg};border:1px solid {bd};border-radius:9px;padding:7px 13px;display:flex;justify-content:space-between;align-items:baseline;flex:none"><b style="font-size:13.5px">{i}. {name}</b><span class="num" style="font-size:15px">{cost}</span></div><span class="sm">{when}</span></div>'
ladder = step(1, 'Live screen', '$0', 'If the customer has the pass open, it updates and chimes. Nothing else is sent.', 300, 'g') + \
 step(2, 'Web push', '$0', 'If the tab is closed, a push notification goes to the phone.', 262, 'g') + \
 step(3, 'Email', '$0.0001', 'If push is off or fails, and an address is on file.', 224, 'g') + \
 step(4, 'WhatsApp', 'paid', 'Only if nothing free got through.', 186, 'a')
bill = [('South Africa', 74, 26), ('United States', 27, 9), ('India', 11, 4)]
bars = f'<svg width="470" height="196" viewBox="0 0 470 196">'
for i, (c, a, b) in enumerate(bill):
    y = 6 + i * 62; sc = 330 / 80
    bars += f'<text x="0" y="{y+12}" font-size="12" font-weight="700" fill="{INK}">{c}</text>'
    bars += f'<rect x="104" y="{y}" width="{a*sc:.0f}" height="17" rx="4" fill="{GREY}"/><text x="{104+a*sc+7:.0f}" y="{y+13}" font-size="12" font-weight="700" fill="{INK}">${a}</text>'
    bars += f'<rect x="104" y="{y+21}" width="{b*sc:.0f}" height="17" rx="4" fill="{BLUE}"/><text x="{104+b*sc+7:.0f}" y="{y+34}" font-size="12" font-weight="700" fill="{INK}">${b}</text>'
bars += f'<line x1="104" y1="0" x2="104" y2="176" stroke="{LINE}" stroke-width="1.5"/></svg>'
slide('Why we win', 'Second edge: free channels first, so a customer’s WhatsApp bill falls by about two-thirds',
 'Every alert tries the free routes before the paid one. The business pays Meta directly on its own account, so this routing lowers the customer’s bill and none of that bill is ever Qmova’s cost. Since Meta began charging for these messages in October 2026, it is a saving we can put a number on.',
 '<div class="col" style="width:600px;flex:none;gap:10px"><div class="card" style="display:flex;flex-direction:column;gap:7px;padding:13px 18px"><h3>The order every alert follows</h3>' + ladder + '</div>' +
 '''<div class="card f1" style="padding:12px 18px"><h3>Limits the owner sets</h3><table class="t" style="margin-top:2px">
 <tr><td style="width:150px;padding-left:0">Daily spend cap</td><td style="padding-right:0">WhatsApp stops for the day once the cap is reached. Default $10; adjustable from $1 to $100.</td></tr>
 <tr><td style="padding-left:0">Messages per visit</td><td style="padding-right:0">At most two WhatsApp messages a visit by default.</td></tr>
 <tr><td style="padding-left:0;border:0">Quiet hours</td><td style="padding-right:0;border:0">Each branch can hold non-urgent messages overnight.</td></tr></table></div></div>''' +
 '<div class="card f1" style="display:flex;flex-direction:column;gap:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>The customer’s monthly Meta bill</h3>' + M + '</div>' +
 f'<p class="sm">One clinic, 3,900 visits a month, two alerts a visit, at Meta’s October 2026 rates.</p><div style="display:flex;gap:16px;font-size:11.5px;font-weight:600;color:var(--ink2)"><span style="display:flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:3px;background:{GREY};display:inline-block"></i>Everything sent by WhatsApp</span><span style="display:flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:3px;background:{BLUE};display:inline-block"></i>Free channels first</span></div>' + bars +
 '<div class="note a"><p class="sm"><b>The 65% is a target, not a measurement.</b> The chart assumes 65% of alerts arrive on a free channel. The real share will come from the delivery logs of paying customers and will replace this figure.</p></div></div>',
 V + ' the routing order, caps and quiet hours. &nbsp; ' + P + ' Meta utility rates: $0.0095 South Africa, $0.0034 US, $0.0014 India. &nbsp; ' + M + ' the bills. In South Africa the saving is about R890 a month against a R1,399 plan.')

# ───────────────────────── 11 customer return
def wq(lam, c=4, mu=5.0):
    a = lam / mu; rho = a / c
    s0 = sum(a ** k / factorial(k) for k in range(c)); t = a ** c / factorial(c) / (1 - rho)
    return (t / (s0 + t)) / (c * mu - lam) * 60
X0, X1, Y0, Y1 = 52, 500, 268, 14
def px(u): return X0 + (u - 50) / (96 - 50) * (X1 - X0)
def py(mn): return Y0 - mn / 70 * (Y0 - Y1)
pts = ' '.join(f'{px(l/20*100):.1f},{py(wq(l)):.1f}' for l in [x / 10 for x in range(100, 192)] if wq(l) <= 70)
curve = f'<svg width="520" height="304" viewBox="0 0 520 304">'
for g in (0, 20, 40, 60):
    curve += f'<line x1="{X0}" y1="{py(g)}" x2="{X1}" y2="{py(g)}" stroke="{LINE}" stroke-width="1"/><text x="{X0-8}" y="{py(g)+4}" font-size="10.5" fill="{MUTE}" text-anchor="end">{g}</text>'
for u in (50, 60, 70, 80, 90):
    curve += f'<text x="{px(u)}" y="{Y0+16}" font-size="10.5" fill="{MUTE}" text-anchor="middle">{u}%</text>'
curve += f'<text x="{X0-8}" y="8" font-size="10.5" fill="{MUTE}" text-anchor="end">min</text><text x="{X1}" y="{Y0+32}" font-size="10.5" fill="{MUTE}" text-anchor="end">How full the clinic is at its busiest hour (share of capacity in use)</text>'
curve += f'<polyline points="{pts}" fill="none" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>'
curve += f'<line x1="{px(82.5)}" y1="{py(11)}" x2="{px(82.5)}" y2="{Y0}" stroke="{BLUE}" stroke-width="1" stroke-dasharray="3 3"/><line x1="{px(90)}" y1="{py(23.6)}" x2="{px(90)}" y2="{Y0}" stroke="{RED}" stroke-width="1" stroke-dasharray="3 3"/>'
curve += f'<circle cx="{px(90)}" cy="{py(23.6)}" r="6" fill="{RED}" stroke="#fff" stroke-width="2"/><circle cx="{px(82.5)}" cy="{py(11)}" r="6" fill="{BLUE}" stroke="#fff" stroke-width="2"/>'
curve += f'<text x="{px(90)-12}" y="{py(23.6)-12}" font-size="12" font-weight="700" fill="{INK}" text-anchor="end">Today: 23.6 min wait</text><text x="{px(90)-12}" y="{py(23.6)+3}" font-size="10.5" fill="{MUTE}" text-anchor="end">18 arrivals an hour</text>'
curve += f'<text x="{px(82.5)-14}" y="{py(11)-26}" font-size="12" font-weight="700" fill="{INK}" text-anchor="end" paint-order="stroke" stroke="#fff" stroke-width="4">Paced: 11.0 min wait</text><text x="{px(82.5)-14}" y="{py(11)-12}" font-size="10.5" fill="{MUTE}" text-anchor="end" paint-order="stroke" stroke="#fff" stroke-width="4">16.5 arrivals an hour</text></svg>'
slide('Customer return', 'For a clinic seeing 150 patients a day, five kept appointments pay for a year of Qmova',
 'The least obvious saving is waiting time. Near full capacity, a small change in how arrivals are spread makes a large change in the wait: trimming the peak by 8% cuts the average wait by more than half, with no extra staff or rooms.',
 '<div class="card" style="width:560px;flex:none;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Average wait rises steeply as a clinic fills up</h3>' + M + '</div><p class="xs">Four clinicians, 12 minutes a patient. Standard queueing formula (Erlang C).</p>' + curve + '</div>' +
 '''<div class="col f1" style="gap:12px"><div class="card f1" style="padding:12px 18px"><table class="t"><tr><th style="padding-left:0">Each month, one clinic</th><th>Result</th><th style="padding-right:0">Where it comes from</th></tr>
 <tr><td style="padding-left:0">Reception time</td><td style="white-space:nowrap"><b>64 to 92 hours</b> saved</td><td style="padding-right:0">The AI and live pass answer 40% to 60% of calls. QR check-in saves a minute on most arrivals.</td></tr>
 <tr><td style="padding-left:0">Kept appointments</td><td style="white-space:nowrap"><b>59 to 94</b> more</td><td style="padding-right:0">Reminders and deposits cut no-shows by 25% to 40%. A Cochrane review found reminders alone cut them by a third.</td></tr>
 <tr><td style="padding-left:0">Visits handled</td><td style="white-space:nowrap"><b>+2.4% to 3.5%</b></td><td style="padding-right:0">Kept visits, plus walk-ins taking a quarter of the slots that still fall empty.</td></tr>
 <tr><td style="padding-left:0;border:0">Peak waiting time</td><td style="white-space:nowrap;border:0"><b>23.6 → 11.0 min</b></td><td style="padding-right:0;border:0">The chart on the left.</td></tr></table></div>
 <div class="row" style="gap:12px"><div class="card f1" style="padding:12px 16px"><h4>Kept appointments needed to cover one month’s fee</h4><div style="display:flex;gap:22px;margin-top:8px;align-items:baseline"><div><span class="num" style="font-size:26px">0.5</span> <span class="sm">US</span></div><div><span class="num" style="font-size:26px">3</span> <span class="sm">South Africa</span></div><div><span class="num" style="font-size:26px">7</span> <span class="sm">India</span></div></div></div>
 <div class="card" style="width:270px;flex:none;padding:12px 16px"><h4>If we are 90% wrong</h4><p class="sm" style="margin-top:4px">With a tenth of the modeled benefit, the US clinic still gets back about 7 times its fee.</p></div></div></div>''',
 M + ' &nbsp; 3,900 visits a month, 60% booked; US no-show baseline 10%, $200 a slot; Growth plan at $99, R1,399 or ₹3,999. These are estimates until a paying clinic gives us a measured before and after.')

# ───────────────────────── 12 traction
biz = ''.join(f'<div style="flex:1;border-radius:10px;padding:12px 10px;text-align:center;{"background:var(--blue);color:#fff" if i < 3 else "border:1.5px dashed var(--blue);color:var(--deep)"}"><div class="num" style="font-size:22px">{i+1}</div><div style="font-size:11.5px;font-weight:600;margin-top:4px">{"Paying" if i < 3 else "In trial"}</div></div>' for i in range(5))
def li(items, col): return ''.join(f'<div style="display:flex;gap:9px;padding:9px 0;border-top:1px solid var(--line);font-size:13.5px;color:var(--ink2)"><span style="width:7px;height:7px;border-radius:50%;flex:none;margin-top:6px;{col}"></span><span>{t}</span></div>' for t in items)
slide('Traction', 'Two founders shipped a production platform: five businesses signed, three paying, used at a live event',
 'This is early. Five customers is not revenue traction and we do not present it as such. What it shows is that two people can build and sell a system of this scope, and that businesses will pay for it. The right-hand column lists what the next twelve months have to prove.',
 '<div class="col" style="width:390px;flex:none;gap:12px"><div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Five partner businesses</h3><span class="xs">Reported by the founders</span></div><div style="display:flex;gap:7px;margin:12px 0 10px">' + biz + '</div><p class="sm">Clinics and schools in South Africa, signed in person by a founder on the ground.</p></div>' +
 '<div class="card"><h3>Used at one live event</h3><p class="sm" style="margin-top:6px">Qmova was used live at a South African school event. We quote no attendance or speed figures from it in this deck, because we have none we would stand behind.</p></div><p class="ser" style="padding:0 4px">The evidence on this slide is execution. Revenue evidence comes next.</p></div>' +
 '<div class="card f1"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Built, and checkable in the product</h3>' + V + '</div><div style="margin-top:8px">' +
 li(['<b>82</b> data models behind one multi-tenant system', '<b>14</b> industry blueprints and <b>10</b> kinds of stage', '<b>8</b> actions the WhatsApp AI can take', '<b>4</b> payment providers across 3 countries: Stripe, Paystack, Ozow, Razorpay', '<b>4</b> price lists: dollars, rupees, rand, euros', '<b>5</b> staff roles with per-branch access, plus single sign-on', 'Clinical notes and prescriptions encrypted field by field'], 'background:var(--green)') + '</div></div>' +
 '<div class="card f1"><h3>Not proven yet</h3><div style="margin-top:8px">' +
 li(['<b>Retention.</b> No customer has been with us for twelve months.', '<b>Payments use.</b> We do not yet know what share of customers take money online through Qmova.', '<b>Channel mix.</b> The share of alerts that go out free is a target, not a reading.', '<b>Cost to win a customer.</b> All five were founder-sold.', '<b>Measured outcome.</b> No before-and-after no-show figure from a customer yet.'], 'border:1.6px solid var(--amber)') +
 '</div><div class="note a" style="margin-top:10px"><p class="sm">Each of these has a milestone on slide 19.</p></div></div>',
 'Customer counts and the event are as reported by the founders. Product figures can be checked against the codebase and the live site.')

# ───────────────────────── 13 wedge
def wedge(n, img, head, pain, fit, status):
    return f'''<div class="card f1" style="padding:0;overflow:hidden;display:flex;flex-direction:column"><div style="height:150px;background:url(assets/{img}) center/cover;position:relative"><span class="num" style="position:absolute;left:14px;bottom:10px;background:#fff;border-radius:8px;padding:5px 10px;font-size:15px">{n}</span></div>
 <div style="padding:14px 18px 16px;display:flex;flex-direction:column;gap:8px;flex:1"><h3>{head}</h3><div><h4 class="mute">Why the pain is high</h4><p class="sm">{pain}</p></div><div style="flex:1"><h4 class="mute">What Qmova already does for it</h4><p class="sm">{fit}</p></div><div class="note {'g' if 'Signed' in status or 'Proven' in status else 'a'}"><p class="sm"><b>{status}</b></p></div></div></div>'''
slide('Focus', 'We sell where a visit has the most stages: clinics first, then auto service, then events and salons',
 'The product can be configured for fourteen kinds of business, and that breadth is a risk for a two-person company. So outbound effort goes to one vertical at a time, ranked by how many stages a visit has, how much a missed slot costs, and where we already have a paying customer.',
 wedge('First', 'industry-clinics.jpg', 'Clinics and diagnostics', 'A visit passes through triage, consult, lab and pharmacy. A missed slot costs a clinician’s time, and names must not appear on a waiting-room screen.',
       'Stage-by-stage journeys, encrypted notes and prescriptions, a ticket-only lobby screen. It runs beside the clinic’s existing record system and does not replace it.', 'Signed today: clinics are among the first five.') +
 wedge('Second', 'industry-auto.jpg', 'Auto and tech service', 'A job lasts days, waits on parts, and needs the customer’s approval before work continues. The front desk spends its day on status calls.',
       'Inspection forms with photos, a multi-day “awaiting parts” hold, quote approval over WhatsApp, and payment before the keys are released.', 'No customer yet. First target after clinics.') +
 wedge('Third', 'industry-salons.jpg', 'Events, venues and salons', 'Many people arrive at once, each entitled to something: a meal, a seat, a service. Handing things out twice, or not at all, is the daily failure.',
       'Entitlements sized to the party, counted at each scan, and impossible to redeem twice. Deposits for salon bookings.', 'Used once, at a live school event.'),
 'Banks, restaurants, retail and the other verticals are supported in the product and taken when they come to us. We do not spend sales time on them.')

# ───────────────────────── 14 market
sam = [('United States', 795, '630,000 sites × $1,260 a year'), ('India', 272, '590,000 sites × $460 a year'), ('South Africa', 50, '60,000 sites × $830 a year')]
mk = '<svg width="600" height="170" viewBox="0 0 600 170">'
for i, (c, val, how) in enumerate(sam):
    y = 6 + i * 56; w = val / 795 * 340
    mk += f'<text x="0" y="{y+14}" font-size="13" font-weight="700" fill="{INK}">{c}</text><text x="0" y="{y+30}" font-size="10.5" fill="{MUTE}">{how}</text>'
    mk += f'<rect x="170" y="{y}" width="{w:.0f}" height="34" rx="4" fill="{BLUE}"/><text x="{170+w+9:.0f}" y="{y+23}" font-size="15" font-weight="800" fill="{INK}">${val}M</text>'
mk += f'<line x1="170" y1="0" x2="170" y2="160" stroke="{LINE}" stroke-width="1.5"/></svg>'
cuts = [('Everything above', 1115, '$1.12B'), ('Subscriptions only, no payments', 955, '$955M'), ('Top three verticals only', 857, '$857M'), ('Healthcare only', 316, '$316M')]
ck = '<svg width="470" height="170" viewBox="0 0 470 170">'
for i, (c, val, lab) in enumerate(cuts):
    y = 4 + i * 42; w = val / 1115 * 200
    ck += f'<text x="0" y="{y+16}" font-size="12" font-weight="600" fill="{INK}">{c}</text><rect x="196" y="{y}" width="{w:.0f}" height="24" rx="4" fill="{BLUE if i == 0 else "#8DB8FF"}"/><text x="{196+w+8:.0f}" y="{y+17}" font-size="12.5" font-weight="800" fill="{INK}">{lab}</text>'
ck += f'<line x1="196" y1="0" x2="196" y2="166" stroke="{LINE}" stroke-width="1.5"/></svg>'
slide('Market', '1.28 million serviceable sites in three countries, most with no queue software: a $1.12B a year opportunity',
 'We count sites, not businesses, because Qmova is priced by branch. A site is in scope if it serves walk-in or booked customers and belongs to a group of 1 to 10 branches. Each country’s pool is multiplied by what a site would pay Qmova in a year, subscription and payments together.',
 '<div class="col f1" style="gap:12px"><div class="row" style="gap:16px"><div class="card f1"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px"><h3>Serviceable market by country, per year</h3>' + M + '</div>' + mk + '</div>' +
 '<div class="card" style="width:510px;flex:none"><h3 style="margin-bottom:10px">The same market under tougher assumptions</h3>' + ck + '</div></div>' +
 '''<div class="row" style="gap:16px;flex:1"><div class="card f1" style="border-color:var(--blue);border-width:1.5px"><h4 class="blue">Where we start</h4><div class="num" style="font-size:28px;margin:6px 0">$322M</div><p class="sm">South Africa and India. WhatsApp is the default channel, rivals bill in dollars, and all of our customers are here.</p></div>
 <div class="card f1"><h4 class="mute">Where we expand</h4><div class="num" style="font-size:28px;margin:6px 0">$795M</div><p class="sm">The United States is 71% of the market and we have no customers there. It opens once we have SOC 2, a HIPAA agreement and an SMS channel.</p></div>
 <div class="card f1"><h4 class="mute">Three-to-five-year target</h4><div class="num" style="font-size:28px;margin:6px 0">$17M–$34M</div><p class="sm">Annual revenue at 1.5% to 3% of sites: 19,200 to 38,400 branches.</p></div>
 <div class="card f1"><h4 class="mute">How much is already taken</h4><div class="num" style="font-size:28px;margin:6px 0">under 15%</div><p class="sm">Our estimate of small businesses using any queue software. No census exists, so treat this as a judgment.</p></div></div></div>''',
 M + ' &nbsp; Site pools and revenue per site are our estimates. Cross-checks from published data: 218,066 US physician-office establishments (Census, 2023); 5.36 lakh facilities on India’s ABDM registry (July 2026); global queue-software market $945M (Grand View Research, 2026).')

# ───────────────────────── 15 business model
tiers = [('Basic', '$49', '₹1,999 · R699 · €49', '1 branch, up to 3 stages', 'the first real journey step: a lab, a form, a payment gate', 262),
 ('Growth', '$99', '₹3,999 · R1,399 · €89', 'Unlimited stages, WhatsApp AI, voice on the lobby TV', 'the second branch', 296),
 ('Plus', '$199', '₹7,999 · R2,499 · €179', '3 branches, analytics across branches', 'the fourth branch, single sign-on, own domain', 330),
 ('Enterprise', '$399', '₹14,999 · R4,999 · €349', 'Up to 10 branches, single sign-on, API', 'each branch above ten adds $39 a month (from Q1 2027)', 364)]
stair = '<div style="display:flex;gap:10px;align-items:flex-end;flex:1">' + ''.join(
 f'<div class="card f1" style="height:{h}px;padding:13px 14px;display:flex;flex-direction:column;gap:4px;{"border-color:var(--blue);border-width:1.5px" if n == "Growth" else ""}"><h4 class="{"blue" if n == "Growth" else "mute"}">{n}</h4><div><span class="num" style="font-size:27px">{pr}</span><span class="xs"> a month</span></div><div class="xs">{oth}</div><p style="margin-top:8px;flex:1;font-size:13.5px;line-height:1.4;color:var(--ink)">{inc}</p><div class="sm" style="border-top:1px solid var(--line);padding-top:8px;font-size:12px"><b style="font-size:12px">{"Then" if n == "Enterprise" else "Outgrown at"}</b> {trig}</div></div>'
 for n, pr, oth, inc, trig, h in tiers) + '</div>'
mg = '<svg width="390" height="104" viewBox="0 0 390 104">'
for i, (c, val, lo, hi) in enumerate([('United States', 88, 80, 92), ('South Africa', 84, 74, 89), ('India', 75, 58, 83)]):
    y = 4 + i * 34; sc = 2.3
    mg += f'<text x="0" y="{y+15}" font-size="12" font-weight="600" fill="{INK}">{c}</text><rect x="100" y="{y}" width="{val*sc:.0f}" height="22" rx="4" fill="{BLUE}"/><line x1="{100+lo*sc:.0f}" y1="{y+11}" x2="{100+hi*sc:.0f}" y2="{y+11}" stroke="{INK}" stroke-width="2"/><line x1="{100+lo*sc:.0f}" y1="{y+6}" x2="{100+lo*sc:.0f}" y2="{y+16}" stroke="{INK}" stroke-width="2"/><line x1="{100+hi*sc:.0f}" y1="{y+6}" x2="{100+hi*sc:.0f}" y2="{y+16}" stroke="{INK}" stroke-width="2"/><text x="{100+92*sc+10:.0f}" y="{y+16}" font-size="13" font-weight="800" fill="{INK}">{val}%</text>'
mg += '</svg>'
slide('Business model', 'A flat monthly price that grows with branches, plus a share of payments taken online',
 'There is no charge per visit and none per message. A bill goes up when the customer adds stages, staff or branches, which is when Qmova is doing more for them. The second engine, a fee on money collected online, has to lift revenue per customer over time.',
 '<div class="col" style="width:690px;flex:none;gap:10px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Four plans, each outgrown for a clear reason</h3>' + V + '</div>' + stair + '<p class="xs">Annual billing costs ten months. A 14-day trial of Growth needs no card.</p></div>' +
 '<div class="col f1" style="gap:12px"><div class="card"><h3>Second engine: payments</h3><p class="sm" style="margin-top:6px">A target net fee of <b>1.5% to 2.5%</b> on money a business chooses to take online: deposits, prepayments and no-show fees. The rate is set per customer. <b>Cash, card-terminal and EFT payments at the counter cost nothing.</b></p></div>' +
 '<div class="card f1"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Software margin on a Growth account</h3>' + M + '</div><p class="xs" style="margin:4px 0 8px">Price less about $12 a month for AI, hosting and email. Line shows the range if cost is $8 to $20.</p>' + mg +
 '<p class="sm" style="margin-top:8px">India is lowest because costs are in dollars and the price is in rupees. WhatsApp is not in this cost at all: customers pay Meta themselves.</p></div></div>',
 'Why payments matter: if 10% of Growth customers add a branch each year and 12% of revenue churns, subscriptions alone hold net revenue near 98%. Reaching the 105% to 115% that investors look for depends on payments. That attach rate is not yet measured.')

# ───────────────────────── 16 competition: cost
rng = [('Qmova Growth', 1100, 1360, BLUE, '$1,100 to $1,360', 'Plan at $990, plus the clinic’s own Meta bill'), ('Waitwhile Business', 7900, 10900, GREY, '$7,900 to $10,900', '$550 to $690 a month, plus SMS by the segment'),
 ('Qminder Business', 9500, 11000, GREY, '$9,500 to $11,000', '$9,468 a year, plus an iPad and Apple TV'), ('Qmatic or Wavetec', 6000, 12000, None, '$6,000 to $12,000+', 'Quote only. Our estimate; cannot be checked')]
cs = '<svg width="720" height="338" viewBox="0 0 720 338">'
def cx(val): return 170 + val / 12000 * 380
for g in (0, 3000, 6000, 9000, 12000):
    cs += f'<line x1="{cx(g)}" y1="0" x2="{cx(g)}" y2="306" stroke="{LINE}" stroke-width="1"/><text x="{cx(g)}" y="326" font-size="10.5" fill="{MUTE}" text-anchor="middle">${g:,}</text>'
for i, (n, lo, hi, col, lab, sub) in enumerate(rng):
    y = 14 + i * 74
    cs += f'<text x="0" y="{y+17}" font-size="13.5" font-weight="700" fill="{INK}">{n}</text><text x="0" y="{y+34}" font-size="10.5" fill="{MUTE}">{sub[:40]}</text>'
    if col: cs += f'<rect x="{cx(lo):.0f}" y="{y}" width="{max(cx(hi)-cx(lo),8):.0f}" height="42" rx="4" fill="{col}"/>'
    else: cs += f'<rect x="{cx(lo):.0f}" y="{y}" width="{cx(hi)-cx(lo):.0f}" height="42" rx="4" fill="none" stroke="{GREY}" stroke-width="1.6" stroke-dasharray="5 4"/>'
    cs += f'<text x="{cx(hi)+9:.0f}" y="{y+26}" font-size="13.5" font-weight="800" fill="{INK}">{lab}</text>'
cs += '</svg>'
cs = cs.replace('Plan at $990, plus the clinic’s own Meta b', 'Plan $990 + the clinic’s Meta bill').replace('$550 to $690 a month, plus SMS by the se', '$550–$690 a month, plus SMS').replace('$9,468 a year, plus an iPad and Apple TV', '$9,468 a year, plus Apple devices').replace('Quote only. Our estimate; cannot be chec', 'Quote only; our estimate')
slide('Competition', 'Same clinic, same volume: Qmova costs about 85% less than Waitwhile or Qminder',
 'One branch in the United States, 4,500 visits a month, compared over a year with every vendor’s messaging costs included. The rivals’ prices come from their own pricing pages. We also show where the claim stops being true.',
 '<div class="card" style="width:770px;flex:none;display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Yearly cost for one busy branch</h3><span>' + P + ' &nbsp; ' + M + '</span></div><p class="xs">Bars run from the low to the high estimate. The dashed bar is a vendor that publishes no prices.</p>' + cs + '</div>' +
 '''<div class="col f1" style="gap:12px"><div class="card"><h4 class="mute">Against the two cloud rivals</h4><div class="num blue" style="font-size:34px;margin:6px 0 4px">83% to 89%</div><p class="sm">less in the US. In India and South Africa, where they bill in dollars and we bill in local currency, 89% to 95% less.</p></div>
 <div class="card f1"><h4 class="mute">Where the claim stops</h4><p class="sm" style="margin-top:6px"><b>Chains.</b> Qminder’s plan covers unlimited locations. For five branches Qmova costs about $4,500 to $5,800 a year against Qminder’s $9,468, so the saving is 39% to 52%, not 85%.</p>
 <p class="sm" style="margin-top:8px"><b>Compliance.</b> Waitwhile and Qminder both list SOC 2 Type II and HIPAA. Qmova has neither yet. In the US that will decide some sales against us.</p></div></div>''',
 'Waitwhile: $69 a month, or $55 billed annually, per 500-visit block, assuming price scales evenly to ten blocks; SMS at $0.00811 a segment. Qminder Business: $869 a month. Qmova’s Meta bill: $110 a year with free-first routing, $370 without. Vendor pages read 20 December 2026.')

# ───────────────────────── 17 competition: features
def cell(val):
    kind, _, txt = val.partition('|')
    g = {'y': f'<span style="width:11px;height:11px;border-radius:50%;background:{GREEN};display:inline-block;flex:none"></span>',
         'p': f'<span style="width:11px;height:11px;border-radius:50%;background:linear-gradient(90deg,{AMBER} 50%,#fff 50%);border:1.6px solid {AMBER};display:inline-block;flex:none"></span>',
         'n': f'<span style="width:11px;height:11px;border-radius:50%;border:1.6px solid {GREY};display:inline-block;flex:none"></span>', 'x': ''}[kind]
    return f'<div style="display:flex;gap:7px;align-items:center">{g}<span>{txt}</span></div>'
rows = [('Bookings and walk-ins in one queue', 'y|Yes', 'y|Yes', 'y|Yes', 'p|Partly', 'n|No'),
 ('Visits with several stages', 'y|10 kinds, branching', 'p|Flow builder', 'p|Service lines', 'y|Yes', 'n|No'),
 ('WhatsApp built in', 'y|Yes', 'p|Via Zapier', 'n|SMS only', 'y|Wavetec', 'n|No'),
 ('AI that books and checks in by chat', 'y|Yes', 'p|Wait estimates', 'p|Analytics only', 'p|Partly', 'n|No'),
 ('Staff workspace shaped by role', 'y|Yes', 'p|Assignment', 'p|Dashboard', 'n|No', 'n|No'),
 ('Deposits and payments on local rails', 'y|Yes', 'p|Via Square', 'n|None listed', 'x|Quote', 'p|Stripe, PayPal'),
 ('Kiosk and lobby screen', 'y|Any browser', 'y|Any device', 'p|iPad, Apple TV', 'p|Vendor kiosks', 'n|No'),
 ('Priced in local currency', 'y|Yes', 'n|Dollars', 'n|Dollars', 'x|Quote', 'n|Dollars'),
 ('SOC 2 and HIPAA', 'n|Not yet', 'y|Both', 'y|Both', 'x|Not checked', 'x|Not checked')]
ft = '<table class="t fm"><tr><th style="width:262px"></th><th class="q">Qmova</th><th>Waitwhile</th><th>Qminder</th><th>Qmatic / Wavetec</th><th>Calendly</th></tr>' + ''.join(
 '<tr><td>' + r[0] + '</td>' + ''.join(f'<td class="{"q" if i == 0 else ""}">{cell(c)}</td>' for i, c in enumerate(r[1:])) + '</tr>' for r in rows) + '</table>'
slide('Competition', 'Feature by feature: rivals match parts of the visit, and none covers the whole of it at this price',
 'Every row below was read from the vendor’s own pages. Where a rival does something, we say so, including the last row where they are ahead of us. A half-filled mark means the feature exists in a narrower form, described beside it.',
 '''<style>.fm td,.fm th{padding:11.5px 14px;font-size:13.5px}.fm td.q,.fm th.q{background:var(--bsoft)}.fm th.q{color:var(--deep);font-size:12.5px;font-weight:700}.fm td.q span{font-weight:600;color:var(--ink)}.fm tr:last-child td{border-bottom:0}</style>
 <div class="card f1" style="padding:8px 14px">''' + ft + '</div>',
 P + ' &nbsp; Waitwhile and Qminder read from their pricing and product pages on 20 December 2026. “None listed” means their public pages did not show it that day, which is not proof it does not exist. Qmatic, Wavetec and Calendly cells were not re-checked this month.')

# ───────────────────────── 18 go-to-market
from math import cos, sin, radians
LC, LR = (270, 192), 150
def lp(deg): return LC[0] + LR * cos(radians(deg)), LC[1] + LR * sin(radians(deg))
loop = f'<svg width="540" height="384" viewBox="0 0 540 384"><defs><marker id="al" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{BLUE}"/></marker></defs>'
for a0, a1 in [(-52, -22), (22, 60), (128, 158), (202, 240)]:
    (x0, y0), (x1, y1) = lp(a0), lp(a1)
    loop += f'<path d="M{x0:.1f} {y0:.1f} A{LR} {LR} 0 0 1 {x1:.1f} {y1:.1f}" fill="none" stroke="{BLUE}" stroke-width="2.4" marker-end="url(#al)"/>'
for (x, y, a, b, c) in [(270, 42, 'A business runs', 'its visits on Qmova', ''), (430, 192, 'Its customers get a pass,', 'a WhatsApp ticket, and', 'watch the lobby screen'), (270, 342, 'Some of those customers', 'run a business too', ''), (110, 192, 'They start a free trial', 'from a ready blueprint', '')]:
    h = 66 if c else 50
    loop += f'<rect x="{x-92}" y="{y-h/2}" width="184" height="{h}" rx="10" fill="#fff" stroke="{BLUE}" stroke-width="1.5"/>'
    lines = [l for l in (a, b, c) if l]
    for j, l in enumerate(lines):
        loop += f'<text x="{x}" y="{y - (len(lines)-1)*8 + j*16 + 4}" font-size="12.5" font-weight="{700 if j == 0 else 500}" fill="{INK}" text-anchor="middle">{l}</text>'
loop += f'<text x="270" y="182" font-size="13.5" font-weight="800" fill="{INK}" text-anchor="middle">The built-in loop</text><text x="270" y="200" font-size="11" fill="{MUTE}" text-anchor="middle">designed,</text><text x="270" y="214" font-size="11" fill="{MUTE}" text-anchor="middle">not yet measured</text></svg>'
cac = '<svg width="330" height="100" viewBox="0 0 330 100">'
for i, (c, val) in enumerate([('United States', 800), ('South Africa', 500), ('India', 240)]):
    y = 2 + i * 33
    cac += f'<text x="0" y="{y+15}" font-size="12" font-weight="600" fill="{INK}">{c}</text><rect x="100" y="{y}" width="{val/800*160:.0f}" height="22" rx="4" fill="{BLUE}"/><text x="{100+val/800*160+8:.0f}" y="{y+16}" font-size="13" font-weight="800" fill="{INK}">${val}</text>'
cac += '</svg>'
slide('Go-to-market', 'Every ticket, live pass and lobby screen shows Qmova to the next business owner',
 'At $49 to $99 a month, a single-branch customer cannot pay for a salesperson’s visit in any of our three countries. So the product has to sell itself to small businesses, partners have to carry it to clinics, and founders’ time is kept for chains.',
 '<div style="flex:none;display:flex;align-items:center">' + loop + '</div>' +
 '''<div class="col f1" style="gap:12px"><div class="card f1" style="padding:12px 18px"><table class="t">
 <tr><td style="width:120px;padding-left:0">Self-serve</td><td style="padding-right:0">A 14-day trial of Growth with no card. The owner picks an industry blueprint and can be taking bookings the same day.</td></tr>
 <tr><td style="padding-left:0">Built-in loop</td><td style="padding-right:0">A dentist’s patient may own a salon. They see the pass, the WhatsApp ticket and the lobby screen as a customer first. Qmova’s name stays on those surfaces unless the business pays for white-label.</td></tr>
 <tr><td style="padding-left:0">Partners</td><td style="padding-right:0">People who already sell to our buyers: clinic consultants, card-terminal resellers, auto trade associations.</td></tr>
 <tr><td style="padding-left:0;border:0">Founder-led</td><td style="padding-right:0;border:0">Only for chains on Plus and Enterprise, where the fee can repay the time.</td></tr></table></div>
 <div class="card" style="display:flex;gap:20px;align-items:center"><div style="flex:1"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>The most we can spend to win a customer</h3></div><p class="sm" style="margin-top:6px">Worked back from a 3-to-1 return, assuming 4% of customers leave each month. These are ceilings, not what we spend today: all five customers so far were signed by a founder in person.</p><div style="margin-top:6px">''' + M + '</div></div>' + cac + '</div></div>',
 M + ' &nbsp; Ceilings use blended revenue per account of $105 (US), $69 (South Africa) and $38 (India) a month and a cost of about $9.60 an account. Benchmark: every vertical-software category in Tidemark’s 2025 survey acquires customers for under $5,000.')

# ───────────────────────── 19 team and plan
def founder(img, name, role, where, txt):
    return f'<div class="card" style="display:flex;gap:16px;align-items:center;padding:14px 16px"><img src="assets/{img}" style="width:104px;height:104px;border-radius:12px;object-fit:cover;flex:none"><div><h3>{name}</h3><div class="sm" style="font-weight:600;color:var(--deep);margin:2px 0 6px">{role}<br><span class="mute" style="font-weight:500">{where}</span></div><p class="sm">{txt}</p></div></div>'
gb = '<svg width="620" height="128" viewBox="0 0 620 128">'
for i, (lab, val, txt) in enumerate([('Today', 5, '5'), ('First goal', 25, '25'), ('Month 12', 100, '100'), ('Month 18', 150, '150+')]):
    x = 30 + i * 150; h = max(val / 150 * 74, 4)
    gb += f'<rect x="{x}" y="{100-h:.0f}" width="92" height="{h:.0f}" rx="4" fill="{BLUE if i == 0 else "#8DB8FF"}"/><text x="{x+46}" y="{100-h-7:.0f}" font-size="14" font-weight="800" fill="{INK}" text-anchor="middle">{txt}</text><text x="{x+46}" y="118" font-size="11.5" font-weight="600" fill="{INK}" text-anchor="middle">{lab}</text>'
gb += f'<line x1="10" y1="100" x2="610" y2="100" stroke="{LINE}" stroke-width="1.5"/></svg>'
slide('Team and plan', 'A builder in India and a seller in South Africa, with twelve months to prove the growth repeats',
 'The founders live in the two countries where Qmova sells first. One wrote the system; the other signed the customers face to face. Every line of the plan answers one of the unproven items on slide 12.',
 '<div class="col" style="width:470px;flex:none;gap:12px">' +
 founder('team-abhimanyu.png', 'Abhimanyu Negi', 'Co-founder and lead engineer', 'India', 'Computer Science student at Scaler School of Technology. Architected Qmova’s 82-model multi-tenant system from scratch.') +
 founder('team-eugene.png', 'Nkoto Eugene Innocent', 'Co-founder, business development and sales', 'South Africa', 'On-the-ground B2B sales lead in South Africa. Closed Qmova’s first five partner businesses across clinics and schools.') +
 '<div class="card f1" style="padding:12px 16px"><h4>The goal for eighteen months</h4><p class="ser" style="margin-top:4px">From 5 to 150 or more paying sites across South Africa and India, self-serve onboarding finished, and SOC 2 under way for entry to the United States.</p></div></div>' +
 '<style>.pl td{padding:6.5px 12px;font-size:12.3px}.pl th{padding:6px 12px}</style><div class="col f1" style="gap:12px"><div class="card" style="padding:12px 18px 8px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Paying sites</h3><span class="xs">Proposed targets</span></div>' + gb + '</div>' +
 '''<div class="card f1" style="padding:6px 18px"><table class="t pl"><tr><th style="padding-left:0;width:118px"></th><th>In the first twelve months</th><th style="padding-right:0">Unproven item it answers</th></tr>
 <tr><td style="padding-left:0">Customers</td><td>Convert both trials. Publish three case studies, each with a measured change in no-shows.</td><td style="padding-right:0">Measured outcome</td></tr>
 <tr><td style="padding-left:0">Money</td><td>Measure the share of customers taking payments online, and the real mix of free and paid alerts.</td><td style="padding-right:0">Payments use, channel mix</td></tr>
 <tr><td style="padding-left:0">Growth</td><td>Reach 25 paying sites, then 100, led by clinics and sold without a founder in the room.</td><td style="padding-right:0">Cost to win a customer, retention</td></tr>
 <tr><td style="padding-left:0;border:0">United States</td><td style="border:0">Start SOC 2 and add an SMS channel. These are the two gates to selling there.</td><td style="padding-right:0;border:0">Compliance gap on slide 16</td></tr></table></div></div>''',
 'Founder details as supplied by the founders. Site targets are proposals, not forecasts.')

# ───────────────────────── 20 hard questions
qa = [('Waitwhile has a free tier and SOC 2. Why will they not add WhatsApp and crush you?', 'Their free tier is 50 visits a month, about two a day. Their paid revenue is built on blocks of visits and reselling SMS, so matching a flat local-currency price means repricing their own customers. Their compliance lead in the US is real, which is why we start where WhatsApp and local payment rails decide the sale.'),
 ('Fourteen verticals with two people is no focus.', 'It is one visit engine with configuration on top. A new vertical is a blueprint and a set of record fields, not new code. All outbound effort goes to clinics. The other packs take customers who come to us.'),
 ('Meta controls your channel and has just raised prices.', 'Each customer connects its own WhatsApp Business account and pays Meta directly, so Meta’s pricing never touches our margin. When Meta began charging in October 2026, free-first routing became a saving we hand to the customer.'),
 ('Software for small businesses churns.', 'It does when it is a side tool. Tidemark’s 2025 data shows vertical software holding about 90% of revenue each year, and 96% once payments are attached. Qmova sits in the daily workflow, the staff screens and the payout path. We have no twelve-month cohort yet, so this is the first thing we have to prove.'),
 ('Five logos is not traction.', 'Agreed, on revenue. The evidence is execution: two people shipped a production system with payment rails in three countries, and three of the first five businesses pay. The next milestone is a measured fall in no-shows at those customers.'),
 ('Are you ready for US healthcare?', 'Not yet. Field-level encryption, tenant isolation and a ticket-only lobby screen are shipped. SOC 2 and a HIPAA business associate agreement are not. Both are on the roadmap, and the US waits for them.')]
slide('Hard questions', 'Six questions an investor should ask us, and our honest answers today',
 'We would rather raise these ourselves than have them found. Two of the answers are “not yet”.',
 '<div style="display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:14px;flex:1">' + ''.join(
 f'<div class="card" style="display:flex;flex-direction:column;gap:8px;padding:16px 18px"><h3 style="font-size:16px;line-height:1.3">“{q}”</h3><p class="ser" style="font-size:15.5px">{a}</p></div>' for q, a in qa) + '</div>',
 P + ' &nbsp; Waitwhile’s free tier and compliance listings from its own pages, December 2026. Retention benchmarks from Tidemark’s 2025 Vertical and SMB SaaS Benchmarks.')

# ───────────────────────── 21 appendix: unit economics
lt = '<svg width="430" height="150" viewBox="0 0 430 150">'
for i, (c, a, b) in enumerate([('United States', 2390, 4770), ('South Africa', 1485, 2970), ('India', 710, 1420)]):
    y = 4 + i * 48; sc = 250 / 4770
    lt += f'<text x="0" y="{y+13}" font-size="12" font-weight="700" fill="{INK}">{c}</text><rect x="100" y="{y}" width="{a*sc:.0f}" height="16" rx="4" fill="{GREY}"/><text x="{100+a*sc+7:.0f}" y="{y+12}" font-size="11.5" font-weight="700" fill="{INK}">${a:,}</text><rect x="100" y="{y+19}" width="{b*sc:.0f}" height="16" rx="4" fill="{BLUE}"/><text x="{100+b*sc+7:.0f}" y="{y+31}" font-size="11.5" font-weight="700" fill="{INK}">${b:,}</text>'
lt += f'<line x1="100" y1="0" x2="100" y2="142" stroke="{LINE}" stroke-width="1.5"/></svg>'
slide('Appendix', 'Unit economics: what one account earns, and what we can afford to pay for it',
 'Everything on this slide is a model built from our price list and stated assumptions. It exists to show the arithmetic is sound and to make clear which numbers the first year of data will replace.',
 '''<style>.ue td{padding:12.5px 12px;font-size:14px}</style><div class="card" style="width:600px;flex:none;padding:12px 18px"><table class="t ue"><tr><th style="padding-left:0">Per account</th><th class="r">United States</th><th class="r">South Africa</th><th class="r" style="padding-right:0">India</th></tr>
 <tr><td style="padding-left:0">Blended revenue a month</td><td class="r">$105</td><td class="r">$69</td><td class="r" style="padding-right:0">$38</td></tr>
 <tr><td style="padding-left:0">Gross profit a month</td><td class="r">$95</td><td class="r">$59</td><td class="r" style="padding-right:0">$28</td></tr>
 <tr><td style="padding-left:0">Lifetime value if 4% leave monthly</td><td class="r">$2,390</td><td class="r">$1,485</td><td class="r" style="padding-right:0">$710</td></tr>
 <tr><td style="padding-left:0">Lifetime value if 2% leave monthly</td><td class="r">$4,770</td><td class="r">$2,970</td><td class="r" style="padding-right:0">$1,420</td></tr>
 <tr><td style="padding-left:0">Most we can pay to win it (3-to-1)</td><td class="r"><b>$800</b></td><td class="r"><b>$500</b></td><td class="r" style="padding-right:0"><b>$240</b></td></tr>
 <tr><td style="padding-left:0">Same, for payback in 9 months</td><td class="r">$860</td><td class="r">$535</td><td class="r" style="padding-right:0">$255</td></tr>
 <tr><td style="padding-left:0;border:0">Growth plan margin</td><td class="r" style="border:0">88%</td><td class="r" style="border:0">84%</td><td class="r" style="padding-right:0;border:0">75%</td></tr></table>
 <p class="sm" style="margin-top:12px">Blended cost of about $9.60 an account, with 40% of accounts on Basic. A Growth account costs about $12 a month: roughly $6 of AI, $5 of hosting and $1 of email. Basic has no WhatsApp AI and costs about $6.</p></div>''' +
 '<div class="col f1" style="gap:12px"><div class="card"><h3>Lifetime value depends on how long customers stay</h3>' + f'<div style="display:flex;gap:16px;font-size:11.5px;font-weight:600;color:var(--ink2);margin:8px 0"><span style="display:flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:3px;background:{GREY};display:inline-block"></i>4% leave each month (25 months)</span><span style="display:flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:3px;background:{BLUE};display:inline-block"></i>2% leave (50 months)</span></div>' + lt + '</div>' +
 '''<div class="card f1"><h3>What the first year of data replaces</h3><table class="t" style="margin-top:4px"><tr><td style="padding-left:0;width:150px">The $12 cost</td><td style="padding-right:0">Real cost per customer, from the platform’s own unit-economics console.</td></tr>
 <tr><td style="padding-left:0">The 4% and 2%</td><td style="padding-right:0">Actual monthly churn, once a cohort has a year behind it.</td></tr>
 <tr><td style="padding-left:0;border:0">Blended revenue</td><td style="padding-right:0;border:0">The US and South Africa figures assume $22 and $8 a month of payments revenue per site. India’s is covered by subscriptions alone.</td></tr></table></div></div>''',
 M + ' &nbsp; Lifetime value is gross profit a month multiplied by expected months as a customer. Exchange rates as implied by the price list: R1,399 is about $76 and ₹3,999 about $48.')

# ───────────────────────── 22 appendix: architecture
def layer(name, sub, boxes, tone=''):
    bg = {'': '#fff', 'b': 'var(--bsoft)', 'g': 'var(--gsoft)'}[tone]
    return f'<div style="display:flex;gap:12px;align-items:stretch"><div style="width:118px;flex:none;display:flex;flex-direction:column;justify-content:center"><b style="font-size:13px">{name}</b><span class="xs">{sub}</span></div><div style="flex:1;display:flex;gap:7px">' + ''.join(f'<div style="flex:1;background:{bg};border:1px solid var(--line);border-radius:8px;padding:8px 9px;font-size:11.5px;line-height:1.3;color:var(--ink2);display:flex;flex-direction:column;justify-content:center;text-align:center"><b style="font-size:12px">{a}</b>{b}</div>' for a, b in boxes) + '</div></div>'
arch = layer('Screens', 'all in a browser', [('Customer pass', 'booking, tracking'), ('Service Desk', 'front desk'), ('Station', 'specialist'), ('Lobby screen', 'TV'), ('Kiosk', 'tablet'), ('WhatsApp', 'chat with the AI')]) + \
 '<div style="text-align:center;font-size:11px;color:var(--mute);margin:-2px 0 -2px 130px">every request carries a signed token that names the tenant</div>' + \
 layer('Application', 'NestJS 11', [('Visits and queues', ''), ('Journeys', '10 stage types'), ('Appointments', 'slots, waitlists'), ('Payments', 'fees, invoices'), ('Messaging', 'free-first routing'), ('AI', 'chat and Copilot')], 'b') + \
 layer('Data and real time', 'one system, many tenants', [('PostgreSQL', '82 models, row-level security'), ('Redis and BullMQ', 'jobs, locks, limits'), ('Socket.IO and SSE', 'live updates'), ('Outbox', 'no event is lost if a send fails')], 'g') + \
 layer('Connected services', 'each customer’s own accounts', [('Meta WhatsApp', 'Cloud API'), ('Stripe', ''), ('Paystack', ''), ('Ozow', ''), ('Razorpay', ''), ('Email', 'SES or own SMTP'), ('Google Calendar', 'two-way')])
slide('Appendix', 'Architecture: built as one system for many businesses from the first commit',
 'Separating one customer’s data from another’s is the hardest thing to add to software later, so it was built in first. Every query is limited to the tenant named in the signed login token, and the database enforces the same rule a second time underneath the application.',
 '<div class="card" style="width:800px;flex:none;display:flex;flex-direction:column;gap:10px;justify-content:space-between;padding:16px 18px">' + arch + '</div>' +
 '<div class="col f1" style="gap:12px"><div class="card f1"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3>Shipped</h3>' + V + '</div>' +
 li(['Tenant isolation in the application and again in the database', 'AES-256-GCM encryption on clinical notes, prescriptions and provider secrets', 'Five roles, access limited by branch', 'Single sign-on by SAML and OIDC', 'API keys and signed outgoing webhooks', 'An audit log of who changed what'], 'background:var(--green)').replace('padding:9px 0', 'padding:6px 0').replace('font-size:13.5px', 'font-size:12.5px') + '</div>' +
 '<div class="card"><h3>Not yet</h3>' + li(['SOC 2 report', 'HIPAA business associate agreement', 'External penetration test'], 'border:1.6px solid var(--amber)').replace('padding:9px 0', 'padding:6px 0').replace('font-size:13.5px', 'font-size:12.5px') + '</div></div>',
 V + ' &nbsp; Stack: Next.js 16, NestJS 11, PostgreSQL with Prisma, Redis, BullMQ, Socket.IO. Each customer connects its own Meta WhatsApp Business account and its own payment accounts.')

# ───────────────────────── 23 sources and method
def srcs(head, items): return f'<div class="card f1" style="padding:14px 16px"><h4 style="margin-bottom:6px">{head}</h4>' + ''.join(f'<p style="padding:6px 0;border-top:1px solid var(--line);color:var(--ink2);font-size:12.3px;line-height:1.4">{i}</p>' for i in items) + '</div>'
slide('Sources', 'How to read the numbers in this deck, and where each one comes from',
 'Every figure carries one of three marks. If a number has no mark and no source, treat it as a mistake and tell us.',
 '<div class="col" style="width:300px;flex:none;gap:12px">' +
 f'<div class="card" style="padding:11px 16px"><div>{V}</div><p class="sm" style="margin-top:3px">Counted in Qmova’s code or visible on the live site.</p></div>' +
 f'<div class="card" style="padding:11px 16px"><div>{P}</div><p class="sm" style="margin-top:3px">Stated by a third party, which we name.</p></div>' +
 f'<div class="card" style="padding:11px 16px"><div>{M}</div><p class="sm" style="margin-top:3px">Our arithmetic on stated assumptions, with a range where it rests on a guess.</p></div>' +
 '<div class="card f1" style="background:var(--asoft);border-color:#F6DFA8;padding:11px 16px"><h4>Known soft spots</h4><p class="sm" style="margin-top:3px">Customer counts and the school event are as reported by the founders. Site pools by country are estimates with no census behind them. The $200 no-show cost comes from a vendor.</p></div></div>' +
 srcs('Prices and rates, read 20 December 2026', ['Waitwhile plan table and SMS rates: waitwhile.com/pricing and help.waitwhile.com', 'Qminder plans: qminder.com/pricing', 'Meta WhatsApp rate card effective 1 October 2026, as reproduced by whautomate.com, sleekflow.io and unipile.com', 'Wavetec WhatsApp queuing and Calendly payments: vendor pages', 'Qmova price list: in the product']) +
 srcs('Market and operations', ['No-shows at 23%: Dantas et al., systematic review of 105 studies', 'Reminders and attendance: Cochrane review', 'Line abandonment at 60%: Waitwhile consumer survey', 'Text or call preference: J.D. Power, 2024', 'Self-scheduling in US practices: MGMA Stat poll, July 2025', 'US physician offices: Census County Business Patterns 2023, NAICS 6211', 'India health facilities: PIB release on the ABDM registry, 20 July 2026', 'UPI volumes: NPCI, November 2026', 'WhatsApp reach in South Africa: DataReportal Digital 2026', 'Queue software market: Grand View Research, 2026 to 2033']) +
 srcs('Benchmarks', ['Retention and acquisition cost in vertical software: Tidemark 2025 Vertical and SMB SaaS Benchmarks', 'Toast, fourth-quarter 2025 results: net revenue retention 109%', 'ServiceTitan, fourth-quarter fiscal 2026 results: net retention above 110%', 'Phreesia, fourth-quarter fiscal 2026 results: payments 23% of revenue', 'Receptionist wages: US Bureau of Labor Statistics, May 2025', 'Fresha fees: merchantservicesinsider.com']),
 'Not re-checked this month and carried from earlier research: the Dantas, Cochrane, Waitwhile-survey and J.D. Power figures, and the site-pool estimates. Check Meta’s rates against Meta’s own page before quoting them.')
