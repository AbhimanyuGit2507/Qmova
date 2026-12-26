/*
 * Draws the 1200x630 share images from the running site, so each one uses the
 * page's own colours, typeface and headline.
 *
 *   npm run dev, then: node scripts/og-images.mjs http://localhost:3001
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] || 'http://localhost:3001';
const out = path.join(import.meta.dirname, '../public/media/og');
const slugs = ['clinics', 'hospitals', 'salons', 'restaurants', 'events', 'banks', 'repair-shops', 'retail'];

function draw(general) {
  const page = document.querySelector('.iv-page');
  const css = page ? getComputedStyle(page) : null;
  const v = (n) => css?.getPropertyValue(n).trim();
  const title = general ? 'Queues and bookings, without the crowd at the desk' : document.querySelector('h1').textContent;
  const face = general ? getComputedStyle(document.documentElement).getPropertyValue('--font-jakarta') : v('--iv-face');
  const ground = general ? '#0E1733' : v('--iv-ground');
  const ink = general ? '#FFFFFF' : v('--iv-hero-ink');
  const photo = general ? '/media/industries/clinics/scene-1.webp' : [...document.querySelectorAll('.iv-page > section img')][0].getAttribute('src');
  const scale = general ? 1 : Number(v('--iv-scale') || 1);
  const box = document.createElement('div');
  box.id = 'og';
  box.style.cssText = `position:fixed;inset:0;z-index:99999;width:1200px;height:630px;background:${ground};color:${ink};display:grid;grid-template-columns:690px 510px;`;
  const left = document.createElement('div');
  left.style.cssText = 'padding:58px 40px 58px 64px;display:flex;flex-direction:column;justify-content:space-between';
  // The page's own header logo, so the letters and the dot already suit the colours.
  const logo = document.querySelector('header svg[aria-label="Qmova"]').cloneNode(true);
  logo.style.cssText = 'height:52px;width:auto;align-self:flex-start;overflow:visible';
  if (general) {
    const [letters, dot] = logo.querySelectorAll('path');
    letters.setAttribute('fill', '#FFFFFF');
    dot.setAttribute('fill', '#FFC629');
  }
  const h = document.createElement('p');
  // Words such as "check-in" stay on one line.
  for (const word of title.split(' ')) {
    const w = document.createElement('span');
    w.textContent = word;
    w.style.whiteSpace = 'nowrap';
    h.append(w, ' ');
  }
  h.style.cssText = `font-family:${face};font-weight:${general ? 700 : v('--iv-weight')};font-size:${Math.round(70 * scale)}px;line-height:1.05;letter-spacing:${general ? -0.035 : -0.02}em;word-spacing:0;text-wrap:balance;margin:0`;
  const foot = document.createElement('p');
  foot.textContent = location.pathname.startsWith('/for/') ? 'Try it free for 14 days' : 'Queue and appointment software';
  foot.style.cssText = 'font-size:26px;font-weight:600;margin:0';
  box.style.fontFamily = getComputedStyle(document.querySelector('.qmova-landing')).fontFamily;
  left.append(logo, h, foot);
  const pic = new Image();
  pic.src = photo;
  pic.style.cssText = 'width:510px;height:630px;object-fit:cover;object-position:55% 50%';
  box.append(left, pic);
  document.documentElement.append(box);
  return Promise.all([pic.decode(), document.fonts.ready]);
}

(async () => {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  await Promise.all(
    [...slugs.map((s) => [`/for/${s}`, s, false]), ['/pricing', 'qmova', true]].map(async ([route, name, general]) => {
      const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
      await page.goto(base + route, { waitUntil: 'load' });
      await page.waitForTimeout(1500); // let the page finish starting before drawing over it
      await page.evaluate(draw, general);
      await page.waitForTimeout(300);
      await page.locator('#og').screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 84 });
    }),
  );
  await browser.close();
})();
