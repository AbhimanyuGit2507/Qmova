import type jsPDF from 'jspdf';
import { formatMinorCurrency } from './currency';

export interface InvoiceData {
  id?: string;
  invoiceNumber: string;
  status: string;
  createdAt: string;
  currency: string;
  subtotal: number;
  totalTax: number;
  total: number;
  taxLines?: Array<{ label: string; amount: number; rate?: number }>;
  lineItemsSnap?: Array<{ name: string; qty: number; unitPrice: number; taxable?: boolean }>;
  /** Street address of the branch. */
  address?: string;
  /** "Cash", "Card, Online". */
  paidWith?: string;
  customer?: {
    name?: string;
    phone?: string;
    email?: string;
  };
  tenant?: {
    name?: string;
    taxConfig?: AnyFixMe;
  };
  notes?: string;
}

export function formatMoney(cents: number, currency: string = 'ZAR'): string {
  return formatMinorCurrency(cents, currency);
}

/** The built-in PDF letters have no rupee sign, among others: use the code. */
function pdfMoney(cents: number, currency: string): string {
  const text = formatMoney(cents, currency);
  return /[^\x20-\xff€]/.test(text) ? `${currency} ${((cents || 0) / 100).toFixed(2)}` : text;
}

/** Who sends the invoice, as filled in under Settings > Tax and receipts. */
export function invoiceIssuer(invoice: Pick<InvoiceData, 'tenant' | 'totalTax' | 'status'>) {
  const tax = invoice.tenant?.taxConfig ?? {};
  const name = invoice.tenant?.name || '';
  const legalName = (tax.businessLegalName || '').trim();
  const taxNumber = (tax.taxNumber || '').trim();
  return {
    name: name || legalName,
    legalName: legalName && legalName !== name ? legalName : '',
    taxNumber: taxNumber ? `${tax.taxRegime || 'Tax'} number: ${taxNumber}` : '',
    // Only a registered business that charged tax may call it a tax invoice.
    title: taxNumber && invoice.totalTax > 0 ? 'Tax invoice' : invoice.status === 'PAID' ? 'Receipt' : 'Invoice',
  };
}

/** The PDF maker is large, so it is only fetched once somebody wants a PDF. */
async function buildInvoice(invoice: InvoiceData): Promise<jsPDF> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const currency = invoice.currency || 'ZAR';

  // Top primary decorative bar
  doc.setFillColor(20, 36, 92); // navy
  doc.rect(0, 0, pageWidth, 5, 'F');

  // Header - Issuer (Left)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(30, 41, 59); // Slate 800
  const issuer = invoiceIssuer(invoice);
  doc.text(doc.splitTextToSize(issuer.name, 105).slice(0, 1), 14, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // Slate 500
  [issuer.legalName, invoice.address, issuer.taxNumber]
    .filter((line): line is string => Boolean(line))
    .forEach((line, i) => doc.text(doc.splitTextToSize(line, 105).slice(0, 1), 14, 26 + i * 4.5));

  // Header - Invoice Meta (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(30, 41, 59);
  doc.text(issuer.title, pageWidth - 14, 20, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(37, 99, 235);
  doc.text(invoice.invoiceNumber || 'INV-DRAFT', pageWidth - 14, 26, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const dateStr = invoice.createdAt
    ? new Date(invoice.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : new Date().toLocaleDateString();
  doc.text(`Date: ${dateStr}`, pageWidth - 14, 32, { align: 'right' });

  // Status Badge
  const rawStatus = (invoice.status || 'ISSUED').toUpperCase();
  const isPaid = rawStatus === 'PAID';
  const statusText = isPaid
    ? 'PAID'
    : rawStatus === 'VOID' || rawStatus === 'CANCELLED' || rawStatus === 'REFUNDED'
      ? rawStatus
      : 'UNPAID';
  if (isPaid) {
    doc.setFillColor(220, 252, 231); // green-100
    doc.setDrawColor(187, 247, 208);
    doc.setTextColor(21, 128, 61); // green-700
  } else {
    doc.setFillColor(254, 243, 199); // amber-100
    doc.setDrawColor(253, 230, 138);
    doc.setTextColor(180, 83, 9); // amber-700
  }
  const badgeWidth = 24;
  const badgeHeight = 6;
  const badgeX = pageWidth - 14 - badgeWidth;
  const badgeY = 35;
  doc.roundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(statusText, badgeX + badgeWidth / 2, badgeY + 4.2, { align: 'center' });

  // Divider
  doc.setDrawColor(226, 232, 240); // Slate 200
  doc.setLineWidth(0.3);
  doc.line(14, 46, pageWidth - 14, 46);

  // Billed To Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('BILLED TO:', 14, 53);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42); // Slate 900
  const customerName = invoice.customer?.name || 'Customer';
  doc.text(customerName, 14, 59);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  let billY = 64;
  if (invoice.customer?.phone) {
    doc.text(invoice.customer.phone, 14, billY);
    billY += 4.5;
  }
  if (invoice.customer?.email) {
    doc.text(invoice.customer.email, 14, billY);
    billY += 4.5;
  }

  // Line Items Table
  const tableBody = (invoice.lineItemsSnap || []).map((item, index) => [
    (index + 1).toString(),
    item.name || 'Service Item',
    (item.qty || 1).toString(),
    pdfMoney(item.unitPrice, currency),
    pdfMoney((item.unitPrice || 0) * (item.qty || 1), currency),
  ]);

  autoTable(doc, {
    startY: Math.max(billY + 4, 75),
    head: [['#', 'ITEM / SERVICE DESCRIPTION', 'QTY', 'UNIT PRICE', 'TOTAL']],
    body: tableBody.length > 0 ? tableBody : [['1', 'General Service', '1', pdfMoney(invoice.subtotal, currency), pdfMoney(invoice.subtotal, currency)]],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: [30, 41, 59],
      cellPadding: 3.5,
    },
    headStyles: {
      fillColor: [248, 250, 252], // Slate 50
      textColor: [71, 85, 105], // Slate 600
      fontStyle: 'bold',
      fontSize: 8.5,
      lineWidth: { bottom: 0.5 },
      lineColor: [203, 213, 225],
    },
    alternateRowStyles: {
      fillColor: [255, 255, 255],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', textColor: [148, 163, 184] },
      1: { cellWidth: 'auto', fontStyle: 'bold' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
    tableLineColor: [226, 232, 240],
    tableLineWidth: 0.2,
    margin: { left: 14, right: 14 },
  });

  // Summary / Totals Block
  const finalY = (doc as AnyFixMe).lastAutoTable?.finalY || 120;
  const summaryX = pageWidth - 80;
  let currentY = finalY + 8;

  // Subtotal
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Subtotal:', summaryX, currentY);
  doc.setTextColor(30, 41, 59);
  doc.text(pdfMoney(invoice.subtotal, currency), pageWidth - 14, currentY, { align: 'right' });
  currentY += 5.5;

  // Tax Lines
  if (invoice.taxLines && invoice.taxLines.length > 0) {
    invoice.taxLines.forEach((tax) => {
      doc.setTextColor(100, 116, 139);
      doc.text(`${tax.label}:`, summaryX, currentY);
      doc.setTextColor(30, 41, 59);
      doc.text(pdfMoney(tax.amount, currency), pageWidth - 14, currentY, { align: 'right' });
      currentY += 5.5;
    });
  } else if (invoice.totalTax > 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('Tax:', summaryX, currentY);
    doc.setTextColor(30, 41, 59);
    doc.text(pdfMoney(invoice.totalTax, currency), pageWidth - 14, currentY, { align: 'right' });
    currentY += 5.5;
  }

  // Divider line before total
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(summaryX, currentY, pageWidth - 14, currentY);
  currentY += 5.5;

  // Grand Total box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(summaryX - 4, currentY - 4, 70, 9, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Total:', summaryX, currentY + 2);
  doc.setTextColor(37, 99, 235);
  doc.text(pdfMoney(invoice.total, currency), pageWidth - 14, currentY + 2, { align: 'right' });

  if (invoice.paidWith) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Paid with:', summaryX, currentY + 11);
    doc.text(invoice.paidWith, pageWidth - 14, currentY + 11, { align: 'right' });
  }

  // Notes
  if (invoice.notes) {
    const noteY = Math.max(currentY + 18, 230);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Notes / Instructions:', 14, noteY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(invoice.notes, 14, noteY + 4.5);
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Thank you for your visit.', 14, pageHeight - 10);

  return doc;
}

const fileName = (invoice: InvoiceData) => `${invoiceIssuer(invoice).title.replace(/ /g, '-')}-${invoice.invoiceNumber || 'draft'}.pdf`;

/** Saves the invoice as a PDF file. */
export async function downloadInvoicePdf(invoice: InvoiceData): Promise<boolean> {
  try {
    (await buildInvoice(invoice)).save(fileName(invoice));
    return true;
  } catch (err) {
    console.error('Failed to generate PDF:', err);
    return false;
  }
}

/** Opens the same PDF in a new tab, ready to print. */
export async function printInvoice(invoice: InvoiceData): Promise<boolean> {
  // Opened at the click itself, or the browser blocks it as a pop-up.
  const tab = window.open('', '_blank');
  if (!tab) return false;
  try {
    const doc = await buildInvoice(invoice);
    doc.autoPrint();
    tab.location.href = String(doc.output('bloburl'));
    return true;
  } catch (err) {
    tab.close();
    console.error('Failed to print invoice:', err);
    return false;
  }
}
