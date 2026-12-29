import { toast } from 'sonner';
import { eventDay, guestsByTable, heads, type SeatingList } from './types';

const safe = (text: string | null | undefined) =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function printPage(title: string, css: string, body: string) {
  const page = window.open('', '_blank', 'width=900,height=900');
  if (!page) {
    toast.error('Your browser blocked the print window. Allow pop-ups for this page and try again.');
    return;
  }
  page.document.write(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safe(title)}</title><style>*{box-sizing:border-box;margin:0}body{font-family:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:#0e1733;-webkit-print-color-adjust:exact;print-color-adjust:exact}${css}</style></head><body>${body}</body></html>`,
  );
  page.document.close();
  page.focus();
  setTimeout(() => page.print(), 250);
}

export interface BannerLook {
  color: string;
  onColor: string;
}

/** The banner at the door. It fills any paper, from A5 on a table to A1 on a stand. */
export function bannerHtml(list: SeatingList, qrSvg: string, look: BannerLook) {
  const details = [eventDay(list.eventDate), list.subtitle].filter(Boolean).map(safe).join('<br>');
  return `<main class="banner" style="--c:${safe(look.color)};--on:${safe(look.onColor)}">
    <div class="top"><p class="welcome">Welcome</p><h1>${safe(list.title)}</h1>${details ? `<p class="details">${details}</p>` : ''}</div>
    <div class="middle"><h2>Find your seat</h2><div class="qr">${qrSvg}</div>
    <ol><li>Scan the code with your phone camera</li><li>Type your name</li><li>See where you and your family sit</li></ol></div>
    <p class="address">${safe(list.url.replace(/^https?:\/\//, ''))}</p></main>`;
}

export const BANNER_CSS = `
.banner{container-type:size;width:100%;height:100%;display:flex;flex-direction:column;background:#fff;color:#0e1733;text-align:center;overflow:hidden}
.banner .top{background:var(--c);color:var(--on);padding:6cqh 7cqw 5cqh}
.banner .welcome{font-size:3.4cqw;font-weight:500;opacity:.9}
.banner h1{font-size:8.4cqw;line-height:1.08;font-weight:700;letter-spacing:-.02em;margin-top:1cqh;overflow-wrap:anywhere;text-wrap:balance}
.banner .details{font-size:3.2cqw;line-height:1.45;margin-top:1.6cqh}
.banner .middle{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4cqh;padding:2cqh 7cqw}
.banner h2{font-size:7cqw;font-weight:700;letter-spacing:-.02em}
.banner .qr{width:min(48cqw,38cqh);aspect-ratio:1}
.banner .qr svg{width:100%;height:100%;display:block}
.banner ol{list-style:none;padding:0;display:grid;gap:.8cqh;font-size:3.3cqw;line-height:1.35;counter-reset:n}
.banner li{counter-increment:n}
.banner li::before{content:counter(n) ". ";font-weight:700}
.banner .address{font-size:2.6cqw;padding:0 5cqw 3cqh;color:#45506e;overflow-wrap:anywhere}`;

export function printBanner(list: SeatingList, qrSvg: string, look: BannerLook) {
  printPage(`${list.title}: banner`, `@page{margin:0}html,body{height:100%}${BANNER_CSS}.banner{height:100vh}`, bannerHtml(list, qrSvg, look));
}

/** For the person at the door when a phone is flat: everyone by name, then every table. */
export function printLists(list: SeatingList) {
  const tables = new Map(list.tables.map((t) => [t.id, t]));
  const rows = list.guests
    .map(
      (g) =>
        `<tr><td class="box"></td><td>${safe(g.name)}${g.extra ? ` +${g.extra}` : ''}</td><td>${safe(g.party)}</td><td>${safe(tables.get(g.tableId ?? '')?.name ?? 'No table yet')}${g.seat ? `, seat ${safe(g.seat)}` : ''}</td></tr>`,
    )
    .join('');
  const by = guestsByTable(list);
  const cards = list.tables
    .map((t) => {
      const here = by.get(t.id) ?? [];
      return `<section><h3>${safe(t.name)} <span>${heads(here)} of ${t.seats}</span></h3>${t.place ? `<p>${safe(t.place)}</p>` : ''}<ul>${here.map((g) => `<li>${safe(g.name)}${g.extra ? ` +${g.extra}` : ''}</li>`).join('')}</ul></section>`;
    })
    .join('');
  printPage(
    `${list.title}: guest list`,
    `@page{margin:14mm}body{font-size:11pt;line-height:1.4}h1{font-size:18pt}h2{font-size:14pt;margin:0 0 4mm}.sub{color:#45506e;margin:1mm 0 6mm}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:1.6mm 2mm;border-bottom:.3mm solid #d5dcec}tr{break-inside:avoid}.box{width:6mm}.box::before{content:"";display:block;width:4mm;height:4mm;border:.4mm solid #45506e;border-radius:.6mm}.tables{break-before:page;columns:3;column-gap:8mm}section{break-inside:avoid;margin-bottom:6mm}h3{font-size:12pt}h3 span{font-weight:400;color:#45506e;font-size:10pt}section ul{padding-left:4mm}`,
    `<h1>${safe(list.title)}</h1><p class="sub">${safe([eventDay(list.eventDate), list.subtitle].filter(Boolean).join(', '))}</p><table><thead><tr><th></th><th>Name</th><th>Family or group</th><th>Table</th></tr></thead><tbody>${rows}</tbody></table>${cards ? `<div class="tables">${cards}</div>` : ''}`,
  );
}
