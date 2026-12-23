import { formatMinor } from './plan-display';

interface InvoiceParty {
  name: string;
  address?: string[];
  countryCode?: string;
  taxNumber?: string;
  registrationNumber?: string;
}

/** What `/billing/transactions/:id/invoice` returns. Amounts are minor units. */
export interface InvoiceDocument {
  documentType: string;
  number: string | null;
  issuedAt: string;
  paidAt: string;
  currency: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  taxLines: { label: string; ratePercent: number; amount: number }[];
  taxNote?: string;
  lines: { description: string; serviceCode?: string; amount: number }[];
  seller: InvoiceParty | null;
  buyer: InvoiceParty;
  paymentRef: string;
}

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

export function invoiceDate(value: string): string {
  return new Date(value).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function partyLines(party: InvoiceParty): string[] {
  return [
    ...(party.address ?? []),
    ...(party.countryCode ? [party.countryCode] : []),
    ...(party.registrationNumber ? [`Registration number: ${party.registrationNumber}`] : []),
    ...(party.taxNumber ? [`Tax number: ${party.taxNumber}`] : []),
  ];
}

export function totalRows(doc: InvoiceDocument): [string, number][] {
  return [
    ...(doc.taxLines.length > 0 ? ([['Subtotal', doc.subtotal]] as [string, number][]) : []),
    ...doc.taxLines.map((t): [string, number] => [`${t.label} ${t.ratePercent}%`, t.amount]),
    ['Total paid', doc.total],
  ];
}

/** A page of its own for printing. Every value is escaped. */
export function invoiceHtml(doc: InvoiceDocument): string {
  const e = escapeHtml;
  const money = (n: number) => e(formatMinor(n, doc.currency, true));
  const party = (title: string, p: InvoiceParty) =>
    `<div><h2>${title}</h2><p><strong>${e(p.name)}</strong></p>${partyLines(p)
      .map((l) => `<p>${e(l)}</p>`)
      .join('')}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(
    [doc.documentType, doc.number].filter(Boolean).join(' '),
  )}</title><style>
body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:40px}
h1{font-size:22px;margin:0 0 8px}h2{font-size:12px;color:#555;margin:0 0 4px}p{margin:0}
.parties{display:flex;gap:40px;margin:28px 0}.parties div{flex:1}
table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #ddd}
td:last-child{text-align:right}tr.total td{font-weight:700;border-bottom:0}.note{margin-top:20px;color:#555}
</style></head><body><h1>${e(doc.documentType)}</h1>
${doc.number ? `<p>Number: ${e(doc.number)}</p>` : ''}
<p>Date: ${e(invoiceDate(doc.issuedAt))}</p>
<p>Paid: ${e(invoiceDate(doc.paidAt))}</p>
<p>Payment reference: ${e(doc.paymentRef)}</p>
<div class="parties">${doc.seller ? party('From', doc.seller) : ''}${party('To', doc.buyer)}</div>
<table>${doc.lines
    .map(
      (l) =>
        `<tr><td>${e(l.description)}${l.serviceCode ? ` (${e(l.serviceCode)})` : ''}</td><td>${money(l.amount)}</td></tr>`,
    )
    .join('')}${totalRows(doc)
    .map(
      ([label, amount], i, all) =>
        `<tr${i === all.length - 1 ? ' class="total"' : ''}><td>${e(label)}</td><td>${money(amount)}</td></tr>`,
    )
    .join('')}</table>
${doc.taxNote ? `<p class="note">${e(doc.taxNote)}</p>` : ''}</body></html>`;
}

/** Prints only the invoice, not the page behind it. */
export function printInvoice(doc: InvoiceDocument): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.onafterprint = () => frame.remove();
    win.focus();
    win.print();
  };
  frame.srcdoc = invoiceHtml(doc);
  document.body.appendChild(frame);
}
