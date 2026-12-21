#!/usr/bin/env python3
"""Qmova investor deck: cover + 11 pages, light mode, 16:9 (1280x720 per page).
Run:  python3 build_investor_deck.py            -> investor-deck.html + Qmova_Investor_Deck.pdf
      python3 build_investor_deck.py <dir>      -> also writes PNG previews of every page into <dir>
Numbers are either in the product, from a named published source, or labelled as our own estimate."""
import os, subprocess, sys

S = []
SKIP = {'Architecture'}   # pages left out of the PDF; empty the set to bring them back
def slide(sec, title, lede, body, foot=''):
    S.append(dict(sec=sec, title=title, lede=lede, body=body, foot=foot))

BLUE, DEEP, AMBER, GREEN, RED, INK, INK2, MUTE, LINE, GREY = '#1571FF', '#0B3FA6', '#D97706', '#0F9D75', '#D92D20', '#0C1A30', '#34445C', '#66758A', '#DCE4EE', '#A3B0C2'

ICONS = {
 'calendar': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 'users': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
 'chat': '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
 'flow': '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
 'tv': '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
 'card': '<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/>',
 'bell': '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0"/>',
 'spark': '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
 'layout': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
 'phone': '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
 'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
 'globe': '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
 'box': '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7L12 12l8.7-5M12 22V12"/>',
 'tag': '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><path d="M7 7h.01"/>',
 'check': '<path d="M20 6L9 17l-5-5"/>',
 'x': '<path d="M18 6L6 18M6 6l12 12"/>',
}
def ic(name, color=BLUE, size=22, sw=1.9):
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" style="flex:none">{ICONS[name]}</svg>'
def badge(name, color=BLUE, bg='var(--bsoft)'):
    return f'<span style="width:40px;height:40px;border-radius:10px;background:{bg};display:inline-flex;align-items:center;justify-content:center;flex:none">{ic(name, color)}</span>'
def browser(src, style=''):
    return f'<div class="browser" style="{style}"><div class="bar"><i></i><i></i><i></i></div><img src="assets/{src}"></div>'

CSS = r'''
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Geist+Mono:wght@500;600&display=swap');
@page{size:1280px 720px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--paper:#F6F8FB;--ink:#0C1A30;--ink2:#34445C;--mute:#66758A;--line:#DCE4EE;--blue:#1571FF;--deep:#0B3FA6;--bsoft:#EAF2FF;--amber:#D97706;--asoft:#FFF3DC;--green:#0F9D75;--gsoft:#E2F6EE;--red:#D92D20;--rsoft:#FDECEA}
body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:15px;line-height:1.48}
.s{width:1280px;height:720px;padding:28px 56px 20px;display:flex;flex-direction:column;position:relative;overflow:hidden;background:var(--paper);page-break-after:always}
.hd{display:flex;align-items:center;justify-content:space-between;height:22px;flex:none}
.hd img{height:15px;display:block}
.hd .sec{font-weight:600;font-size:13px;color:var(--mute)}
.tk{font:600 11.5px 'Geist Mono',monospace;color:var(--ink2);background:#fff;border:1px solid var(--line);border-left:3px dotted var(--line);border-radius:5px;padding:3px 9px 3px 10px}
.tk b{color:var(--blue);font-weight:600}
h1{font-size:32px;line-height:1.16;font-weight:800;letter-spacing:-.024em;margin:14px 0 6px;flex:none}
.lede{font:400 18.5px/1.42 'Newsreader',Georgia,serif;color:var(--ink2);max-width:1060px;flex:none}
.bd{flex:1;min-height:0;margin-top:14px;display:flex;gap:16px}
.ft{flex:none;display:flex;justify-content:space-between;align-items:flex-end;gap:30px;font-size:11px;line-height:1.4;color:var(--mute);padding-top:8px;margin-top:10px;border-top:1px solid var(--line)}
.ft .src{max-width:990px}.ft .url{white-space:nowrap;color:var(--ink2);font-weight:600}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px}
.col{display:flex;flex-direction:column;gap:14px;min-width:0}
.row{display:flex;gap:14px;min-width:0}
.f1{flex:1;min-width:0}
h3{font-size:17px;font-weight:700;letter-spacing:-.012em;line-height:1.25}
p{color:var(--ink2)}
.t15{font-size:15px;line-height:1.48}.t14{font-size:14px;line-height:1.46}.t13{font-size:13px;line-height:1.42}
.lab{font-size:13px;font-weight:600;color:var(--mute)}
.num{font-weight:800;letter-spacing:-.035em;line-height:1;font-variant-numeric:tabular-nums}
b,strong{font-weight:700;color:var(--ink)}
.tag{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:var(--ink2);white-space:nowrap}
.tag::before{content:"";width:7px;height:7px;flex:none;display:inline-block;border-radius:50%}
.tag.v::before{background:var(--green)}.tag.p::before{background:var(--blue);border-radius:0;transform:rotate(45deg);width:6px;height:6px}.tag.m::before{border:1.6px solid var(--amber)}
.browser{border:1px solid #C9D3E0;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 14px 30px -16px rgba(12,26,48,.38)}
.browser .bar{height:16px;background:#EEF2F7;display:flex;align-items:center;gap:4px;padding-left:9px;border-bottom:1px solid #DCE4EE}
.browser .bar i{width:5px;height:5px;border-radius:50%;background:#C3CEDC}
.browser img{width:100%;display:block}
.phone{border:6px solid #0C1A30;border-radius:26px;overflow:hidden;background:#fff;box-shadow:0 18px 34px -16px rgba(12,26,48,.55)}
.phone img{width:100%;display:block}
.tv{border:6px solid #10151F;border-radius:8px;overflow:hidden;background:#000}
.tv img{width:100%;display:block}
svg text{font-family:'Plus Jakarta Sans',sans-serif}
.cover{background:#fff}
.cover .bg{position:absolute;inset:0;background:url(assets/hero-ambient.jpg) center/cover;opacity:.55}
.cover>*{position:relative}
'''
V = '<span class="tag v">In the product</span>'
P = '<span class="tag p">Published source</span>'
M = '<span class="tag m">Our estimate</span>'

# ════════════════════════ cover
COVER = '''<div class="bg"></div>
<div style="display:flex;gap:36px;flex:1;min-height:0;align-items:center">
 <div style="width:560px;flex:none">
  <img src="assets/logo-light.png" style="height:32px;display:block;margin-bottom:34px">
  <div style="font-size:49px;line-height:1.06;font-weight:800;letter-spacing:-.03em">The operating system for every customer visit</div>
  <p style="font:400 20.5px/1.44 'Newsreader',Georgia,serif;margin-top:18px;max-width:530px">Bookings, walk-ins, staff screens, the waiting-room display and payments, all in one browser tab. Built for businesses with one to ten branches and priced in their own currency.</p>
  <div style="margin-top:26px;display:grid;grid-template-columns:auto 1fr;gap:10px 16px;align-items:baseline;font-size:15.5px;max-width:540px">
   <b>Live</b><span style="color:var(--ink2)">in production at qmova.yqbuddy.com</span>
   <b>No hardware</b><span style="color:var(--ink2)">runs on the phones, tablets and TVs a business already owns</span>
   <b>From $49</b><span style="color:var(--ink2)">a month, or ₹1,999, R699, €49</span>
  </div>
  <div style="display:flex;gap:14px;align-items:center;margin-top:28px">
   <img src="assets/qr-site.png" style="width:76px;height:76px;border:1px solid var(--line);border-radius:8px;padding:4px;background:#fff">
   <div class="t14"><b>Scan to open the live site</b><br>Investor deck, December 2026<br>Abhimanyu Negi and Nkoto Eugene Innocent, co-founders</div>
  </div>
 </div>
 <div style="flex:1;position:relative;height:580px">
  ''' + browser('n1-desk-kanban.png', 'position:absolute;right:0;top:44px;width:568px') + '''
  <div class="phone" style="position:absolute;left:0;bottom:8px;width:206px;height:372px"><img src="assets/n4-booking-phone.png"></div>
 </div>
</div>'''

# ════════════════════════ 1 problem
def pain(title, num, text, src, color=RED):
    return f'''<div class="card" style="display:flex;flex-direction:column;gap:6px;padding:15px 18px">
 <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><h3>{title}</h3><span class="tag p" style="font-weight:500;color:var(--mute)">{src}</span></div>
 <div style="display:flex;gap:16px;align-items:center;flex:1"><div class="num" style="font-size:50px;color:{color};flex:none;min-width:118px">{num}</div><p class="t14">{text}</p></div></div>'''
arrow = f'<svg width="26" height="16" viewBox="0 0 26 16" style="flex:none"><path d="M1 8h22M17 2l6 6-6 6" fill="none" stroke="{GREY}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
slide('The problem', 'Service businesses still run on phone calls, paper lists and guesswork',
 'Clinics, salons, repair centres and restaurants lose money in the same four places every day. Most of it never shows up in a report, because nobody records the customer who gave up.',
 '''<div style="width:292px;flex:none;border-radius:14px;overflow:hidden;position:relative;background:url(assets/waiting-room.jpg) 58% center/cover">
  <div style="position:absolute;left:0;right:0;bottom:0;padding:60px 18px 16px;background:linear-gradient(transparent,rgba(8,18,36,.88))"><div style="color:#fff;font-weight:700;font-size:17px;line-height:1.3">A full waiting room is not a busy business.</div><div style="color:#D5DEEA;font-size:13.5px;margin-top:4px;line-height:1.4">It is customers with no idea how long they will wait.</div></div></div>
 <div class="col f1" style="gap:12px">
  <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:12px;flex:1">''' +
  pain('Bookings are made by phone', '71%', 'of US medical groups say fewer than a quarter of their patients book for themselves. The rest call, so staff spend the day on the phone.', 'MGMA, 2025') +
  pain('No payment upfront, so people skip', '23%', 'of medical appointments are missed. With no deposit, skipping costs the customer nothing and costs the clinic about $200 a slot.', '105 studies') +
  pain('Long waits with no information', '60%', 'of consumers have walked out of a line before being served. Nobody tells them how long is left, so they leave.', 'Waitwhile survey') +
  pain('No updates, so customers keep asking', '68%', 'of car-service customers want a text update and only 16% want a call. Most businesses still phone, or say nothing.', 'J.D. Power, 2024', BLUE) +
  '''</div>
  <div class="card" style="display:flex;align-items:center;gap:14px;padding:12px 18px;background:var(--rsoft);border-color:#F6CFCB">
   <b style="font-size:15px;flex:none">What it adds up to</b>
   <span class="t14" style="color:var(--ink)">Empty slots and lost income</span>''' + arrow + '''<span class="t14" style="color:var(--ink)">Unhappy customers who go elsewhere next time</span>''' + arrow + '''<span class="t14" style="color:var(--ink)">Staff busy with calls, not customers</span></div>
 </div>''',
 'No-show rate: Dantas et al., a review of 105 studies. The $200 slot value is widely quoted and comes from a vendor (SCI Solutions). The bottom row is our reading of these figures, not a measured result.')

# ════════════════════════ 2 existing solutions
def mark(kind):
    return (f'<span style="width:20px;height:20px;border-radius:50%;background:var(--gsoft);display:inline-flex;align-items:center;justify-content:center;flex:none;margin-top:1px">{ic("check", GREEN, 12, 3)}</span>' if kind == 'y'
            else f'<span style="width:20px;height:20px;border-radius:50%;background:var(--rsoft);display:inline-flex;align-items:center;justify-content:center;flex:none;margin-top:1px">{ic("x", RED, 11, 3)}</span>')
SOLG = 'display:grid;grid-template-columns:172px 150px 1fr;gap:18px'
def sol(icon, name, eg, good, bads, last=False):
    bd = '' if last else 'border-bottom:1px solid var(--line);'
    li = ''.join(f'<div style="display:flex;gap:8px;align-items:flex-start">{mark("n")}<span class="t14" style="color:var(--ink)">{b}</span></div>' for b in bads)
    return f"""<div style="{SOLG};padding:10px 0;{bd}flex:1;align-items:center">
 <div>{badge(icon, INK2, '#EEF2F7')}<b style="font-size:15.5px;line-height:1.25;display:block;margin-top:7px">{name}</b><span class="t13" style="color:var(--mute)">{eg}</span></div>
 <div style="display:flex;gap:8px;align-items:flex-start">{mark('y')}<p class="t14">{good}</p></div>
 <div style="display:flex;flex-direction:column;gap:6px">{li}</div></div>"""
wa = '<svg width="356" height="134" viewBox="0 0 356 134">'
for i, (c, val, lab) in enumerate([('South Africa', 93, '93%'), ('Brazil', 90, '90%'), ('India', 88, '88%'), ('United Kingdom', 83, '83%')]):
    y = 2 + i * 34
    wa += f'<text x="0" y="{y+16}" font-size="13.5" font-weight="600" fill="{INK}">{c}</text><rect x="118" y="{y}" width="{val*1.9:.0f}" height="23" rx="4" fill="{GREEN}"/><text x="{118+val*1.9+8:.0f}" y="{y+17}" font-size="14.5" font-weight="800" fill="{INK}">{lab}</text>'
wa += '</svg>'
slide('Existing solutions', 'Existing solutions: each one solves a part and leaves a gap',
 'Three kinds of tools are on the market today. Each does one thing well. None gives a small business the whole visit at a price it can afford.',
 f"""<div class="card f1" style="display:flex;flex-direction:column;padding:8px 20px">
  <div style="{SOLG};padding:8px 0 9px;border-bottom:1.5px solid var(--ink)"><span class="lab">Type of tool</span><span class="lab">What it gets right</span><span class="lab">Its weaknesses</span></div>""" +
  sol('calendar', 'Calendar and booking apps', 'such as Calendly, Fresha', 'Cheap, quick to start, and good at online booking.',
      ['No line for walk-ins', 'No waiting-room screen and no staff screens', 'Nothing tracks the visit after the customer arrives', 'Built for meetings or one industry, not any visit']) +
  sol('users', 'Cloud queue software', 'such as Waitwhile, Qminder', 'Virtual queues, text alerts and reports.',
      ['<b>$550 to $870 a month</b> for one busy clinic', 'Billed in US dollars, whatever the country', 'SMS first: WhatsApp is missing or an add-on', 'No AI chat assistant for customer care']) +
  sol('box', 'Enterprise hardware systems', 'such as Qmatic, Wavetec', 'Proven in banks, hospitals and government.',
      ['<b>Kiosks and ticket printers</b> to buy and install', 'Custom pricing, by quote only', 'Weeks to set up, with the vendor’s help', 'Too heavy and costly for a small business'], True) +
 """</div>
 <div class="col" style="width:400px;flex:none;gap:12px">
  <div class="card" style="padding:15px 18px"><h3>Customers already live on WhatsApp</h3><p class="t13" style="margin:3px 0 10px;color:var(--mute)">Share of people online who use it (Brazil: share of all adults)</p>""" + wa +
  """<div style="display:flex;gap:12px;align-items:center;border-top:1px solid var(--line);padding-top:9px;margin-top:4px"><div class="num" style="font-size:30px;color:var(--green)">530M+</div><p class="t14">users in <b>India</b>, the largest WhatsApp market in the world.</p></div>
  <div style="background:var(--gsoft);border-radius:9px;padding:8px 12px;margin-top:10px;font-size:14px;line-height:1.4;color:var(--ink)"><b>Qmova uses WhatsApp as its primary communication channel</b> for bookings, alerts and customer care.</div></div>
  <div class="card f1" style="padding:14px 18px;background:var(--bsoft);border-color:#C9DDFF"><div style="display:flex;gap:10px;align-items:center">""" + ic('spark', BLUE, 22) + """<h3>And AI customer care is thin</h3></div><p class="t14" style="margin-top:6px;color:var(--ink)">Today’s tools use AI for wait estimates and reports. Almost none offer a chat assistant that can book, check a customer in or take a payment.</p></div>
 </div>""",
 'Prices and features read from each vendor’s own pages, December 2026. WhatsApp: GWI survey, Q2 2026, published by DataReportal and We Are Social (India, South Africa, UK: internet users aged 16+); Pew, 2023 (Brazil). In the US about a third of adults use WhatsApp, so the US needs SMS.')

# ════════════════════════ 3 market gap (barbell)
bb = f'''<svg width="1168" height="236" viewBox="0 0 1168 236"><defs><pattern id="hz" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="{BLUE}"/><rect width="4" height="9" fill="#5C9CFF"/></pattern></defs>
<rect x="150" y="121" width="870" height="8" rx="4" fill="#C3CEDC"/>
<rect x="100" y="86" width="16" height="78" rx="5" fill="#C3CEDC"/><rect x="121" y="72" width="20" height="106" rx="6" fill="{GREY}"/><rect x="146" y="106" width="9" height="38" rx="3" fill="#8593A8"/>
<rect x="1014" y="106" width="9" height="38" rx="3" fill="#8593A8"/><rect x="1028" y="20" width="30" height="210" rx="7" fill="{INK}"/><rect x="1063" y="36" width="26" height="178" rx="7" fill="#162A4A"/><rect x="1094" y="56" width="22" height="138" rx="6" fill="#22395F"/><rect x="1121" y="78" width="16" height="94" rx="5" fill="#34507C"/>
<rect x="408" y="115" width="352" height="20" rx="10" fill="url(#hz)"/>
<text x="176" y="62" font-size="19" font-weight="800" fill="{INK}">Basic calendar apps</text>
<text x="176" y="84" font-size="14.5" fill="{MUTE}">for bookings and RSVPs</text>
<text x="584" y="56" font-size="23" font-weight="800" fill="{BLUE}" text-anchor="middle">The market gap</text>
<text x="584" y="80" font-size="14.5" fill="{INK2}" text-anchor="middle">businesses with 1 to 10 branches</text>
<text x="1002" y="62" font-size="19" font-weight="800" fill="{INK}" text-anchor="end">Enterprise kiosk setups</text>
<text x="1002" y="84" font-size="14.5" fill="{MUTE}" text-anchor="end">queue systems for banks and big chains</text>
<path d="M584 139v13" stroke="{BLUE}" stroke-width="2"/>
<rect x="446" y="152" width="276" height="36" rx="18" fill="{BLUE}"/><text x="584" y="175.5" font-size="15.5" font-weight="700" fill="#fff" text-anchor="middle">This is where Qmova comes in</text>
<text x="176" y="216" font-size="15" font-weight="700" fill="{INK}">Free to start</text>
<text x="584" y="216" font-size="15" font-weight="700" fill="{INK}" text-anchor="middle">$49 to $399 a month, local currency</text>
<text x="1002" y="216" font-size="15" font-weight="700" fill="{INK}" text-anchor="end">$550 to $870 a month, or by quote</text></svg>'''
def gap(head, tone, lines, pts, kind, eg, hl=False):
    st = 'border:1.5px solid var(--blue);background:#fff' if hl else ''
    li = ''.join(f'<div style="display:flex;gap:9px;align-items:flex-start;padding:3px 0">{mark(kind)}<span class="t14" style="color:var(--ink)">{t}</span></div>' for t in pts)
    return f'<div class="card f1" style="{st};padding:15px 20px;display:flex;flex-direction:column"><div class="lab" style="color:{tone}">{head[0]}</div><h3 style="margin:2px 0 6px;font-size:18px">{head[1]}</h3><p class="t15" style="margin-bottom:8px">{lines}</p>{li}<div class="t13" style="color:var(--mute);margin-top:auto;padding-top:8px">{eg}</div></div>'
slide('The market gap', 'The market gap: nothing fits the business in the middle',
 'Simple tools sit at one end and heavy enterprise systems at the other. The business with a few branches is left in between.',
 '<div class="col f1" style="gap:12px"><div style="flex:none;height:236px">' + bb + '</div><div class="row f1">' +
 gap(('Too little', 'A booking link, and nothing after'), MUTE, 'Fine for taking a booking. Once the customer walks in, the front desk is back to calling out names.', ['No line for walk-ins', 'No screens for staff or the waiting room'], 'n', 'Examples: Calendly, Fresha, paper tickets') +
 gap(('Just right', 'Qmova: big-system power, small-business price'), BLUE, 'The whole visit in one product, set up by the owner in a day.', ['Bookings and walk-ins in one line', 'WhatsApp, AI and local payments built in', 'No hardware to buy'], 'y', 'Billed in rand, rupees, euros or dollars', True) +
 gap(('Too much', 'Priced and built for large enterprises'), MUTE, 'Powerful, but out of reach for a clinic or salon with three branches.', ['Kiosks and devices to buy and install', 'Billed in dollars, or by quote only'], 'n', 'Examples: Waitwhile, Qminder, Qmatic, Wavetec') +
 '</div></div>',
 P + ' &nbsp; Waitwhile and Qminder prices from their own pricing pages, December 2026, for a clinic with 4,500 visits a month. Hardware vendors publish no prices.')

# ════════════════════════ 4 meet qmova
def cap(who, name, text):
    return f'<div style="margin-top:9px"><div class="lab">{who}</div><h3 style="margin:1px 0 3px">{name}</h3><p class="t14">{text}</p></div>'
slide('Meet Qmova', 'Meet Qmova: the whole customer visit, in any browser',
 'One visit, seen by four people at once. Every screen updates live, with no kiosks to buy and no app to download.',
 '''<div style="width:200px;flex:none"><div class="phone" style="width:200px;height:344px"><img src="assets/n4-booking-phone.png"></div>''' +
 cap('For the customer', 'Booking and live pass', 'Books or joins the line by WhatsApp, QR code or web, then follows their place on their phone.') + '''</div>
 <div class="col f1" style="gap:12px">
  <div class="row" style="gap:18px">
   <div class="f1">''' + browser('n1-desk-kanban.png') + cap('For the front desk', 'Service Desk', 'Receptionists see bookings and walk-ins on one board, call the next person and take payment.') + '''</div>
   <div class="f1">''' + browser('n2-station.png') + cap('For on-ground staff: doctors, stylists, mechanics, waiters', 'Station', 'Shows who they are serving now, their notes and who is next. Two or three taps per customer.') + '''</div>
  </div>
  <div class="card f1" style="display:flex;gap:16px;align-items:center;padding:10px 16px">
   <div class="tv" style="width:142px;flex:none"><img src="assets/04-lobby-tv.png"></div>
   <div style="flex:1.1"><div class="lab">For the waiting room</div><p class="t14"><b>Lobby screen.</b> Any smart TV shows who is next and calls tickets with a chime and a voice.</p></div>
   <div style="width:1px;align-self:stretch;background:var(--line)"></div>
   <div style="flex:1"><div class="lab">Also included</div><p class="t14">Self check-in on any tablet, a shared WhatsApp inbox, tax invoices and reports across branches.</p></div>
  </div>
 </div>''',
 V + ' &nbsp; Screenshots of the live product, taken in a demo workspace, December 2026.')

# ════════════════════════ 5 features
steps = ['Book', 'Arrive', 'Wait', 'Get called', 'Get served', 'Pay and review']
flow = '<div class="card" style="display:flex;align-items:center;gap:8px;padding:11px 18px;flex:none"><b style="font-size:15px;margin-right:8px">One visit, start to finish</b>'
for i, s in enumerate(steps):
    flow += f'<span style="display:inline-flex;align-items:center;gap:8px;background:var(--bsoft);border-radius:99px;padding:5px 14px 5px 6px;font-weight:600;font-size:14px;color:var(--deep)"><span style="width:22px;height:22px;border-radius:50%;background:var(--blue);color:#fff;font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center">{i+1}</span>{s}</span>'
    if i < 5: flow += arrow.replace('width="26"', 'width="20"')
flow += '</div>'
def feat(icon, title, text):
    return f'<div class="card" style="display:flex;flex-direction:column;gap:8px;padding:15px 17px">{badge(icon)}<h3 style="font-size:17.5px">{title}</h3><p class="t15">{text}</p></div>'
slide('Features', 'Everything a customer visit needs, in one product',
 'A customer books, arrives, waits, is served and pays. Qmova covers every one of those steps, so a business does not have to stitch five tools together.',
 '<div class="col f1" style="gap:12px">' + flow + '<div style="display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:1fr 1fr;gap:12px;flex:1">' +
 feat('phone', 'Book from anywhere', 'WhatsApp, a QR poster, a web page or a tablet at the door. No app and no account needed.') +
 feat('users', 'One line for everyone', 'Booked customers and walk-ins share one live queue, with a wait time each person can see.') +
 feat('flow', 'Visits with several steps', 'Owners build their own flow, such as check-in, doctor, lab, pharmacy. 14 industry templates are ready to use.') +
 feat('layout', 'A screen for every role', 'A board for the front desk and a simple screen for on-ground staff such as doctors, stylists or mechanics.') +
 feat('tv', 'Waiting-room display', 'Any smart TV shows who is next and calls tickets by voice. Names can be hidden for privacy.') +
 feat('card', 'Payments built in', 'Deposits, prepayment and no-show fees through Stripe, Paystack, Ozow and Razorpay. Cash is recorded at the counter.') +
 feat('bell', 'Smart alerts', '“Your turn” messages try free channels first and paid WhatsApp last, which keeps the bill low.') +
 feat('spark', 'AI built in', 'A WhatsApp assistant serves customers, and a Copilot changes settings for the owner in plain English.') +
 '</div></div>',
 V + ' &nbsp; Every feature on this page is live in the product today.')

# ════════════════════════ 6 differentiators
def bub(txt, me=False, act=''):
    a = f'<div style="font-size:11.5px;color:var(--deep);font-weight:600;margin-top:3px">{act}</div>' if act else ''
    al = 'align-self:flex-end;background:#D9FDD3' if me else 'align-self:flex-start;background:#fff'
    return f'<div style="{al};border-radius:10px;padding:7px 11px;max-width:86%;font-size:13.5px;line-height:1.38;color:var(--ink);box-shadow:0 1px 1px rgba(12,26,48,.1)">{txt}{a}</div>'
chat = ('<div style="background:#EFEAE2;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px;flex:1">' +
 bub('Hi, can I see the dentist tomorrow morning?', True) + bub('Yes. Tomorrow has 09:30 or 11:00 free. Which suits you?', act='looks up open slots') +
 bub('09:30', True) + bub('Booked for 09:30. Here is your pass.', act='books the appointment') +
 '<div style="align-self:center;font-size:11px;color:var(--mute);background:#fff;border-radius:6px;padding:1px 8px">next morning</div>' +
 bub('I’m here', True) + bub('You’re checked in. Second in line, about 8 minutes.', act='checks in, reads the queue') + '</div>')
def diff(icon, head, text, vs):
    return f'<div class="card" style="display:flex;flex-direction:column;gap:7px;padding:16px 20px">{badge(icon)}<h3 style="font-size:18.5px">{head}</h3><p style="font-size:15.5px;line-height:1.48">{text}</p><div class="t14" style="margin-top:auto;border-top:1px solid var(--line);padding-top:9px;color:var(--mute)">{vs}</div></div>'
slide('Why Qmova wins', 'What makes Qmova different',
 'Five things set Qmova apart, starting with an AI assistant that books, checks customers in, sends payment links and hands over to a person.',
 '''<div class="card" style="width:372px;flex:none;display:flex;flex-direction:column;gap:9px;padding:16px 16px 12px;border:1.5px solid var(--blue)">
  <div style="display:flex;gap:11px;align-items:center">''' + badge('chat') + '''<h3 style="font-size:17.5px">An AI that works on WhatsApp</h3></div>
''' + chat +
  '''<p class="t13" style="color:var(--mute)">Example chat. Blue lines are the AI’s actions.</p></div>
 <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:14px;flex:1">''' +
 diff('box', 'No hardware to buy', 'It runs in any browser. The phone, tablet and TV a business already owns become its check-in kiosk, staff screen and waiting-room display.', '<b>Others:</b> iPads and Apple TVs for kiosk and display (Qminder), or vendor kiosks (Qmatic, Wavetec).') +
 diff('bell', 'Lower message bills', 'Alerts go out on free channels first and paid WhatsApp last. Our model puts the saving at about two-thirds of a clinic’s WhatsApp bill.', '<b>Others:</b> Waitwhile bills every SMS on top of its plan.') +
 diff('flow', 'Any visit, any industry', 'Owners design their own visit steps without code, or start from one of 14 ready-made industry templates and be live the same day.', '<b>One product</b> for a clinic, a repair centre, a salon or a restaurant.') +
 diff('globe', 'Local prices, local payments', 'Billed in rand, rupees, euros or dollars at a flat monthly fee, with the payment providers each country already uses.', '<b>Others:</b> Waitwhile and Qminder bill in US dollars.') +
 '</div>',
 V + ' the AI actions, free-first alerts, templates and price lists. &nbsp;' + M + ' the two-thirds saving: it assumes 65% of alerts arrive on a free channel, which is a target and not yet a measurement.')

# ════════════════════════ 7 price comparison
def cx(v): return 222 + v / 12000 * 318
cs = '<svg width="712" height="386" viewBox="0 0 712 386">'
for g in (0, 3000, 6000, 9000, 12000):
    cs += f'<line x1="{cx(g)}" y1="0" x2="{cx(g)}" y2="350" stroke="{LINE}"/><text x="{cx(g)}" y="374" font-size="12.5" fill="{MUTE}" text-anchor="middle">${g:,}</text>'
for i, (name, sub, sub2, lo, hi, lab, col) in enumerate([
    ('Qmova Growth', '$99 a month, or $990 paid yearly', 'plus WhatsApp costs', 1100, 1360, '$1,100 to $1,360 a year', BLUE),
    ('Waitwhile Business', '$550 to $690 a month', 'plus SMS costs', 7900, 10900, '$7,900 to $10,900 a year', GREY),
    ('Qminder Business', '$869 a month, or $9,468 yearly', 'plus Apple devices', 9500, 11000, '$9,500 to $11,000 a year', GREY),
    ('Qmatic or Wavetec', 'Enterprise hardware systems', 'price by quote only', None, None, 'Custom pricing per business', None)]):
    y = 16 + i * 86
    cs += f'<text x="0" y="{y+14}" font-size="15.5" font-weight="700" fill="{INK}">{name}</text><text x="0" y="{y+33}" font-size="12.5" fill="{MUTE}">{sub}</text><text x="0" y="{y+50}" font-size="12.5" fill="{MUTE}">{sub2}</text>'
    if lo is None:
        cs += f'<rect x="{cx(0)+8}" y="{y}" width="{cx(12000)-cx(0)-8}" height="52" rx="5" fill="#fff" stroke="{GREY}" stroke-width="1.8" stroke-dasharray="6 4"/><text x="{(cx(0)+cx(12000))/2+4}" y="{y+32}" font-size="16" font-weight="800" fill="{INK}" text-anchor="middle">{lab}</text>'
    else:
        w = max(cx(hi) - cx(lo), 9)
        cs += f'<rect x="{cx(lo)}" y="{y}" width="{w}" height="52" rx="5" fill="{col}"/><text x="{cx(lo)+w+12}" y="{y+32}" font-size="15" font-weight="800" fill="{INK}">{lab}</text>'
cs += '</svg>'
slide('Price comparison', 'Same clinic, same volume: Qmova costs about 85% less',
 'One busy branch in the United States with 4,500 visits a month. Every figure is the cost for a full year, with each vendor’s messaging costs included.',
 '<div class="card f1" style="padding:18px 22px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h3 style="font-size:18px">Cost for a full year, one busy branch</h3><span>' + P + ' &nbsp; ' + M + '</span></div><p class="t13" style="color:var(--mute);margin:2px 0 14px">Each bar runs from the low to the high estimate. Enterprise hardware vendors publish no prices.</p>' + cs + '</div>' +
 """<div class="col" style="width:392px;flex:none">
  <div class="card" style="padding:18px 22px"><div class="lab">Against the two cloud rivals</div><div class="num" style="font-size:46px;color:var(--blue);margin:6px 0 8px">83% to 89%</div><p class="t15">less in the United States. In India and South Africa, where they bill in dollars and Qmova bills in local currency, it is <b>89% to 95% less</b>.</p></div>
  <div class="card f1" style="padding:18px 22px"><h3>Where the saving is smaller</h3><p class="t15" style="margin-top:6px"><b>Chains.</b> Qminder’s plan covers unlimited branches, so for five branches the saving is 39% to 52%.</p><p class="t15" style="margin-top:8px"><b>Certificates.</b> Both cloud rivals hold SOC 2 and HIPAA. Qmova does not yet, and it is on our roadmap.</p></div>
 </div>""",
 'Qmova Growth is $99 a month; paid yearly it costs ten months, $990. Waitwhile: $69 a month, or $55 billed yearly, per 500 visits; SMS at $0.00811 a segment. Qmova’s WhatsApp cost is the clinic’s own Meta bill: about $110 a year with free-first alerts, $370 without. Vendor pages read 20 December 2026.')

# ════════════════════════ 8 business model
def plan(name, made, eg, price, local, inc, h, hl=False):
    st = 'border:1.5px solid var(--blue)' if hl else ''
    return f"""<div class="card" style="flex:1;height:{h}px;align-self:flex-end;display:flex;flex-direction:column;padding:15px 16px;{st}">
 <b style="font-size:16px;color:{BLUE if hl else INK}">{name}</b>
 <div style="margin-top:7px"><span class="num" style="font-size:33px">{price}</span><span class="t13" style="color:var(--mute)"> a month</span></div>
 <div class="t13" style="color:var(--mute);margin-top:2px">{local}</div>
 <div style="margin-top:11px;background:#F3F6FA;border-radius:9px;padding:8px 10px"><div class="lab" style="font-size:12px">Made for</div><div style="font-size:14px;font-weight:700;line-height:1.3;margin-top:1px">{made}</div><div class="t13" style="margin-top:2px;color:var(--ink2)">{eg}</div></div>
 <p class="t14" style="margin-top:10px">{inc}</p></div>"""
def stream(icon, head, text):
    return f'<div style="display:flex;gap:11px;align-items:flex-start">{ic(icon, BLUE, 20)}<p class="t14" style="color:var(--ink)"><b>{head}</b><br>{text}</p></div>'
slide('Business model', 'Business model: businesses subscribe, their customers use it free',
 'Qmova is sold business to business (B2B). A business pays a flat monthly fee in its own currency, and its customers book, queue and follow their visit at no cost.',
 '<div class="row f1" style="gap:12px;align-items:flex-end;position:relative">' +
 """<div style="position:absolute;left:0;top:0;width:404px;background:var(--ink);border-radius:14px;padding:13px 18px"><div class="lab" style="color:#9DB4D6">B2B model</div><div style="color:#fff;font-size:16.5px;font-weight:700;line-height:1.32;margin-top:2px">The business pays. Its customers and staff use Qmova on devices they already own.</div></div>""" +
 plan('Basic', 'Single-counter shops', 'A barber, a solo doctor, a repair counter', '$49', '₹1,999 · R699 · €49', '1 branch and up to 3 visit steps.', 318) +
 plan('Growth', 'Busy single sites', 'A clinic with a lab, a service centre, a restaurant', '$99', '₹3,999 · R1,399 · €89', 'Unlimited visit steps, the WhatsApp AI assistant and voice calling on the waiting-room TV.', 366, True) +
 plan('Plus', 'Small chains', 'A dental group or salon brand with 2 to 3 branches', '$199', '₹7,999 · R2,499 · €179', '3 branches, with reports across all of them.', 414) +
 plan('Enterprise', 'Regional groups', 'Hospital or service networks with up to 10 branches', '$399', '₹14,999 · R4,999 · €349', 'Up to 10 branches, single sign-on and API access.', 462) +
 '</div>' +
 """<div class="col" style="width:330px;flex:none;gap:12px">
  <div class="card f1" style="padding:16px 18px;background:var(--bsoft);border-color:#C9DDFF;display:flex;flex-direction:column;gap:11px"><h3>Three revenue streams</h3>""" +
  stream('calendar', 'Monthly subscription', '$49 to $399 a month by plan. The main stream.') +
  stream('card', 'Fee on online payments', 'Target of 1.5% to 2.5% on deposits and prepayments taken through Qmova. Counter payments are free.') +
  stream('box', 'Extra branches', '$39 a month for each branch above ten, from early 2027.') +
  """</div>
  <div class="card" style="padding:13px 18px"><p class="t14"><b>14-day free trial</b> of Growth, with no card needed. Paying yearly costs ten months.</p></div>
  <div class="card" style="padding:13px 18px"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:15px">Healthy margins</b>""" + M + """</div><p class="t14" style="margin-top:3px">A Growth account keeps <b>75% to 88%</b> of its fee after AI, hosting and email costs.</p></div>
 </div>""",
 V + ' &nbsp; Plans and price lists are live in the product. “Made for” is how we position each plan. The payments fee is a target rate, set per customer.')

# ════════════════════════ 9 market
def tier(lab, num, text, tone, bg, ev, w):
    return f'''<div style="width:{w}%;background:{bg};border-radius:12px;padding:12px 18px;display:flex;gap:18px;align-items:center;flex:1">
 <div style="width:208px;flex:none"><div class="lab" style="color:{tone}">{lab}</div><div class="num" style="font-size:34px;margin-top:4px;color:{INK};white-space:nowrap">{num}</div></div>
 <p class="t14" style="color:var(--ink);flex:1">{text} {ev}</p></div>'''
mk = '<svg width="470" height="168" viewBox="0 0 470 168">'
for i, (c, sub, val, share) in enumerate([('United States', '630,000 sites', 795, '71%'), ('India', '590,000 sites', 272, '24%'), ('South Africa', '60,000 sites', 50, '5%')]):
    y = 4 + i * 56; w = val / 795 * 215
    mk += f'<text x="0" y="{y+17}" font-size="15" font-weight="700" fill="{INK}">{c}</text><text x="0" y="{y+35}" font-size="12.5" fill="{MUTE}">{sub}</text><rect x="126" y="{y}" width="{w:.0f}" height="38" rx="5" fill="{BLUE}"/><text x="{126+w+10:.0f}" y="{y+18}" font-size="17" font-weight="800" fill="{INK}">${val}M</text><text x="{126+w+10:.0f}" y="{y+35}" font-size="12.5" fill="{MUTE}">{share} of the total</text>'
mk += f'<line x1="126" y1="0" x2="126" y2="158" stroke="{LINE}" stroke-width="1.5"/></svg>'
slide('Market', 'A $1.1 billion-a-year market in three countries, mostly unserved',
 'Large enterprises already buy queue software. Small businesses mostly do not, because nothing was built or priced for them. That unserved group is the market we size here.',
 '<div class="col" style="width:640px;flex:none;gap:9px">' +
 tier('Total market today', '$945M', 'What the world spends on queue software in 2026, growing 6.4% a year. Most of it comes from large enterprises.', MUTE, '#fff;border:1px solid var(--line)', P, 100) +
 tier('Serviceable market', '$1.12B', 'a year from <b>1.28 million sites</b> with 1 to 10 branches in the US, India and South Africa. Larger than today’s spend because most of them buy nothing yet.', DEEP, '#D6E6FF', M, 100) +
 tier('Our target market', '$322M', 'a year in <b>South Africa and India</b>, where we sell first: WhatsApp is the default channel and rivals bill in dollars.', DEEP, '#E3EEFF', M, 94) +
 tier('3 to 5 year goal', '$17M–$34M', 'in yearly revenue, by winning 1.5% to 3% of those sites.', DEEP, '#EEF4FF', M, 88) +
 '</div>' +
 '<div class="col f1" style="gap:12px"><div class="card" style="padding:16px 20px"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px"><h3>Serviceable market by country, a year</h3>' + M + '</div>' + mk + '</div>' +
 '''<div class="row f1" style="gap:12px">
  <div class="card f1" style="padding:14px 18px"><div class="lab">How much is already taken</div><div class="num" style="font-size:32px;margin:6px 0 5px">under 15%</div><p class="t14">of small businesses use any queue software today, by our estimate.</p></div>
  <div class="card f1" style="padding:14px 18px"><div class="lab">Next market</div><div class="num" style="font-size:32px;margin:6px 0 5px">$795M</div><p class="t14">The United States opens once we add SMS and security certificates.</p></div>
 </div></div>''',
 'Total market: Grand View Research, Queue Management System Market, 2026. Site counts and yearly revenue per site ($1,260 US, $460 India, $830 South Africa, subscription plus payments) are our own estimates. Cross-checks: 218,066 US physician offices (Census, 2023); 5.36 lakh health facilities on India’s ABDM registry (2026).')

# ════════════════════════ 10 industries
def ind(img, name, eg, painx, fix, tpl, pos='center'):
    return f'''<div class="card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;flex:1">
 <div style="height:142px;background:url(assets/{img}) {pos}/cover;flex:none"></div>
 <div style="padding:12px 16px 14px;display:flex;flex-direction:column;flex:1">
  <h3 style="font-size:17.5px">{name}</h3><div class="t13" style="color:var(--mute);margin-bottom:8px">{eg}</div>
  <div style="display:flex;gap:8px;align-items:flex-start">{mark('n')}<p class="t14"><b>The pain.</b> {painx}</p></div>
  <div style="display:flex;gap:8px;align-items:flex-start;margin-top:10px">{mark('y')}<p class="t14" style="color:var(--ink)"><b>With Qmova.</b> {fix}</p></div>
  <div class="t13" style="margin-top:auto;border-top:1px solid var(--line);padding-top:8px;color:var(--mute)">{tpl}</div>
 </div></div>'''
slide('Industries', 'Built for industries where a visit has many steps',
 'The same product is set up differently for each industry from ready-made templates. Our sales effort goes to the four below, starting with healthcare.',
 ind('industry-clinics.jpg', 'Healthcare', 'Clinics, labs and diagnostic centres', 'A patient moves from reception to doctor to lab to pharmacy and waits at each one. Names must stay private.', 'Each step is tracked, notes and prescriptions are encrypted, and the waiting-room screen shows ticket numbers only.', 'Ready-made template: 8 steps') +
 ind('industry-auto.jpg', 'Service centres', 'Car, phone and appliance repair', 'A job takes days, waits on parts and needs the customer’s approval. The front desk answers “is it ready?” all day.', 'Photo check-in forms, an “awaiting parts” hold, updates and approval over WhatsApp, and payment before handover.', 'Ready-made template: 5 steps') +
 ind('industry-salons.jpg', 'Salons and wellness', 'Salons, spas and barber shops', 'A no-show leaves a chair empty, while walk-ins wait without knowing how long.', 'Deposits at booking, customers pick their stylist, and walk-ins fill the gaps between appointments.', 'Ready-made template: 5 steps') +
 ind('industry-restaurants.jpg', 'Restaurants and events', 'Dining, venues and ticketed events', 'A rush at the door, and guests each owed a table, a meal or a seat. Items get handed out twice, or not at all.', 'A waitlist by QR code, ordering from a menu on the phone, and every pick-up counted so nothing is given twice.', 'Ready-made templates: 6 steps each'),
 V + ' &nbsp; 14 industry templates ship in the product, including banks, government offices, retail, education and logistics.')

# ════════════════════════ 11 architecture
def layer(name, sub, boxes, bg='#fff', bc='var(--line)'):
    return (f'<div style="display:flex;gap:14px;align-items:stretch;flex:1"><div style="width:138px;flex:none;display:flex;flex-direction:column;justify-content:center"><b style="font-size:15.5px;line-height:1.25">{name}</b><span class="t13" style="color:var(--mute)">{sub}</span></div><div style="flex:1;display:flex;gap:8px">' +
            ''.join(f'<div style="flex:1;background:{bg};border:1px solid {bc};border-radius:9px;padding:6px 8px;display:flex;flex-direction:column;justify-content:center;text-align:center"><b style="font-size:13.5px;line-height:1.25">{a}</b><span style="font-size:12px;color:var(--ink2);line-height:1.3">{b}</span></div>' for a, b in boxes) + '</div></div>')
def conn(txt):
    return f'<div style="display:flex;align-items:center;gap:8px;margin-left:152px;flex:none"><svg width="14" height="18" viewBox="0 0 14 18"><path d="M7 1v15M2 6l5-5 5 5M2 12l5 5 5-5" fill="none" stroke="{GREY}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="t13" style="color:var(--mute)">{txt}</span></div>'
arch = (layer('Screens', 'all in a browser', [('Customer', 'phone'), ('Front desk', 'Service Desk'), ('Staff', 'Station'), ('Waiting room', 'TV'), ('Check-in', 'tablet'), ('WhatsApp', 'chat')]) +
 conn('every request is signed and tied to one business') +
 layer('Qmova engine', 'one shared system', [('Visits', 'and queues'), ('Visit steps', 'custom flows'), ('Bookings', 'and waitlists'), ('Payments', 'and invoices'), ('Alerts', 'free-first'), ('AI', 'chat, Copilot')], 'var(--bsoft)', '#C9DDFF') +
 conn('every change is pushed live to all screens') +
 layer('Data', 'kept apart per business', [('Database', 'PostgreSQL, 82 data models'), ('Live updates', 'instant sync to screens'), ('Background jobs', 'reminders, retries')], 'var(--gsoft)', '#BFE8D6') +
 conn('each business connects its own accounts') +
 layer('Connected services', '', [('WhatsApp', 'Meta'), ('Stripe', ''), ('Paystack', ''), ('Ozow', ''), ('Razorpay', ''), ('Email', ''), ('Google', 'Calendar')]))
def tick(items, kind='y'):
    return ''.join(f'<div style="display:flex;gap:9px;align-items:flex-start;padding:5px 0">{mark(kind) if kind == "y" else f"<span style=\'width:20px;height:20px;border-radius:50%;border:1.8px solid {AMBER};flex:none;margin-top:1px\'></span>"}<span class="t14" style="color:var(--ink)">{t}</span></div>' for t in items)
slide('Architecture', 'Built as one secure platform for many businesses',
 'Every business’s data is kept apart from every other’s, in the app and again in the database underneath. One engine drives every screen, so they always agree.',
 '<div class="card f1" style="display:flex;flex-direction:column;gap:7px;padding:16px 20px">' + arch + '</div>' +
 '<div class="col" style="width:360px;flex:none;gap:12px"><div class="card f1" style="padding:15px 18px"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px"><h3>Security already in place</h3>' + V + '</div>' +
 tick(['Each business’s data is walled off, twice', 'Medical notes and prescriptions are encrypted', 'Staff roles and permissions, limited by branch', 'Company single sign-on', 'A record of who changed what', 'Access keys for connecting other software', 'Ticket-number-only mode for waiting-room screens']) + '</div>' +
 '<div class="card" style="padding:15px 18px"><h3 style="margin-bottom:4px">On the roadmap</h3>' + tick(['SOC 2 report', 'HIPAA agreement for US healthcare', 'Outside security test'], 'n') + '</div></div>',
 V + ' &nbsp; Built with Next.js, NestJS, PostgreSQL, Redis and Socket.IO. Encryption is AES-256-GCM; single sign-on supports SAML and OIDC.')

# ════════════════════════ 12 founders
def founder(img, name, role, where, bio, does):
    return f'''<div class="card f1" style="display:flex;gap:20px;align-items:center;padding:18px 20px">
 <img src="assets/{img}" style="width:148px;height:168px;border-radius:14px;object-fit:cover;flex:none">
 <div><h3 style="font-size:23px;letter-spacing:-.02em">{name}</h3><div style="font-size:15px;font-weight:700;color:var(--deep);margin-top:3px">{role}</div><div class="t13" style="color:var(--mute);margin-bottom:9px">{where}</div>
 <p class="t15">{bio}</p><p class="t15" style="margin-top:7px;color:var(--ink)"><b>At Qmova:</b> {does}</p></div></div>'''
def ms(n, head, text, last=False):
    line = '' if last else f'<div style="position:absolute;left:12px;top:27px;bottom:-9px;width:2px;background:#C9DDFF"></div>'
    return f'<div style="display:flex;gap:14px;position:relative;flex:1">{line}<span style="width:26px;height:26px;border-radius:50%;background:var(--blue);color:#fff;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex:none;position:relative">{n}</span><p class="t14" style="color:var(--ink)"><b style="font-size:15px">{head}</b><br>{text}</p></div>'
slide('Team', 'The team: a builder in India and a seller in South Africa',
 'Qmova is built and sold by two founders who live in its first two markets. One writes the product; the other puts it in front of business owners.',
 '<div class="col f1" style="gap:14px"><div class="row" style="gap:16px">' +
 founder('team-abhimanyu.png', 'Abhimanyu Negi', 'Co-founder and Lead Engineer', 'India', 'Computer Science student at Scaler School of Technology. Architected Qmova’s 82-model, multi-business platform from scratch.', 'leads product and engineering, from design to running the live system.') +
 founder('team-eugene.png', 'Nkoto Eugene Innocent', 'Co-founder, Business Development and Sales', 'South Africa', 'On-the-ground B2B sales lead in South Africa, working face to face with business owners.', 'leads sales, partnerships and customer onboarding.') +
 '</div><div class="row f1" style="gap:16px">' +
 """<div class="card" style="width:372px;flex:none;padding:18px 22px;background:var(--ink);border-color:var(--ink);display:flex;flex-direction:column;justify-content:center"><div class="lab" style="color:#9DB4D6">Our goal for 2027</div><div style="font:500 22px/1.32 'Newsreader',Georgia,serif;color:#fff;margin-top:6px">Win our first customers in South Africa, then take Qmova to India and the United States.</div></div>
 <div class="card f1" style="padding:15px 22px;display:flex;flex-direction:column"><h3 style="margin-bottom:9px">How we get there in 2027</h3><div style="display:flex;flex-direction:column;gap:9px;flex:1">""" +
 ms(1, 'Start with the people we know.', 'Pitch Qmova first to our existing business connections in South Africa.') +
 ms(2, 'Be found by owners who are already looking.', 'Search-intent marketing: show up when a business searches for a booking or queue tool.') +
 ms(3, 'Grow the network and demo live.', 'Local ads in South Africa, with a live demo call for every interested business so the pitch lands.') +
 ms(4, 'Then India and the United States.', 'After early traction, enter both with pricing and marketing built for each market.', True) +
 '</div></div></div></div>',
 'Founder details as supplied by the founders. The 2027 plan describes what we intend to do; it is not a forecast.')

# ════════════════════════ render
def render(preview_dir=None):
    here = os.path.dirname(os.path.abspath(__file__)); os.chdir(here)
    pages = [p for p in S if p['sec'] not in SKIP]
    n = len(pages); out = [f'<section class="s cover">{COVER}</section>']
    for i, s in enumerate(pages, 1):
        out.append(f'''<section class="s"><div class="hd"><img src="assets/logo-light.png"><div style="display:flex;gap:14px;align-items:center"><span class="sec">{s['sec']}</span><span class="tk"><b>{i:02d}</b> / {n}</span></div></div>
<h1>{s['title']}</h1><p class="lede">{s['lede']}</p><div class="bd">{s['body']}</div>
<div class="ft"><div class="src">{s['foot']}</div><div class="url">qmova.yqbuddy.com</div></div></section>''')
    open('investor-deck.html', 'w').write(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Qmova investor deck</title><style>{CSS}</style></head><body>{"".join(out)}</body></html>')
    pdf = 'Qmova_Investor_Deck.pdf'
    subprocess.run(['google-chrome', '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=10000', f'--print-to-pdf={pdf}', f'file://{here}/investor-deck.html'], stderr=subprocess.DEVNULL)
    print(f'cover + {n} pages -> {pdf}')
    if preview_dir:
        os.makedirs(preview_dir, exist_ok=True)
        subprocess.run(['pdftoppm', '-r', '100', '-png', pdf, os.path.join(preview_dir, 'p')])

if __name__ == '__main__':
    render(sys.argv[1] if len(sys.argv) > 1 else None)
