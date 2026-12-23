import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { getLocale, tr } from '@/lib/i18n';
import { receiptCss } from '@/lib/kiosk-print';

export interface PrintedTicket {
  business?: string;
  number: string;
  service?: string;
  /** Place in line, when the server gave one. */
  position: number | null;
  issuedAt: number;
  statusUrl: string;
}

/** The paper ticket. On screen it is hidden; when printing it is the only thing on the page. */
export function ReceiptTicket({ ticket, width }: { ticket: PrintedTicket; width: 58 | 80 }) {
  return createPortal(
    <div id="receipt-ticket" data-testid="receipt-ticket">
      <style>{receiptCss(width)}</style>
      {ticket.business && <p>{ticket.business}</p>}
      <p>{tr('Your Ticket Number')}</p>
      <p className="number">{ticket.number}</p>
      {ticket.service && <p>{ticket.service}</p>}
      {ticket.position !== null && ticket.position > 0 && (
        <p>{tr('Place in line: {position}', { position: ticket.position })}</p>
      )}
      <p>{new Date(ticket.issuedAt).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' })}</p>
      <QRCodeSVG value={ticket.statusUrl} size={160} level="M" />
      <p>{tr('Scan to follow your place in line')}</p>
    </div>,
    document.body,
  );
}
