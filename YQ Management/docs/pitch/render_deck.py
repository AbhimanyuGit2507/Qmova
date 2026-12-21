#!/usr/bin/env python3
"""Runs build_reading_deck.py and writes reading-deck.html, then prints it to PDF.
Usage: python3 render_deck.py [first last]   (page range to also export as PNG previews in .preview/)"""
import subprocess, sys, os, glob
here = os.path.dirname(os.path.abspath(__file__)); os.chdir(here)
ns = {}; exec(open('build_reading_deck.py').read(), ns)
S, CSS = ns['S'], ns['CSS']
n = len(S); out = []
for i, s in enumerate(S, 1):
    if s['title'] is None:
        out.append(f'<section class="s {s["cls"]}">{s["body"]}</section>'); continue
    out.append(f'''<section class="s {s['cls']}"><div class="hd"><img src="assets/logo-light.png"><div style="display:flex;gap:14px;align-items:center"><span class="sec">{s['sec']}</span><span class="tk"><b>{i:02d}</b> / {n}</span></div></div>
<h1>{s['title']}</h1><p class="lede">{s['lede']}</p><div class="bd">{s['body']}</div>
<div class="ft"><div class="src">{s['foot']}</div><div class="url">qmova.yqbuddy.com</div></div></section>''')
open('reading-deck.html', 'w').write(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Qmova reading deck</title><style>{CSS}</style></head><body>{"".join(out)}</body></html>')
pdf = 'Qmova_Reading_Deck_Final.pdf'
subprocess.run(['google-chrome', '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=10000', f'--print-to-pdf={pdf}', f'file://{here}/reading-deck.html'], stderr=subprocess.DEVNULL)
print(n, 'slides ->', pdf)
if len(sys.argv) == 3:
    os.makedirs('.preview', exist_ok=True)
    for f in glob.glob('.preview/p-*.png'): os.remove(f)
    subprocess.run(['pdftoppm', '-r', '100', '-f', sys.argv[1], '-l', sys.argv[2], '-png', pdf, '.preview/p'])
    print(sorted(os.listdir('.preview')))
