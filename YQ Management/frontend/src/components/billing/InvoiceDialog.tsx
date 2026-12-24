import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Notice,
  Spinner,
} from '@/components/ui';
import { fetchApi } from '../../lib/api';
import {
  invoiceDate,
  partyLines,
  printInvoice,
  totalRows,
  type InvoiceDocument,
} from './invoice';
import { formatMinor } from './plan-display';

/** The invoice or receipt for one subscription payment, as the server has it. */
export function InvoiceDialog({
  transactionId,
  onClose,
}: {
  transactionId: string | null;
  onClose: () => void;
}) {
  const { data: doc, error } = useQuery<InvoiceDocument | null>({
    queryKey: ['billing-invoice', transactionId],
    queryFn: () => fetchApi(`/billing/transactions/${transactionId}/invoice`),
    enabled: !!transactionId,
    retry: false,
  });

  return (
    <Dialog open={!!transactionId} onOpenChange={(open) => !open && onClose()} size="md" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{doc?.documentType ?? 'Payment record'}</DialogTitle>
        {doc && (
          <DialogDescription>
            {doc.number ? `${doc.number} · ` : ''}
            {invoiceDate(doc.issuedAt)}
          </DialogDescription>
        )}
      </DialogHeader>
      <DialogBody>
        {error ? (
          <Notice tone="danger">{error.message}</Notice>
        ) : !doc ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { title: 'From', party: doc.seller },
                { title: 'To', party: doc.buyer },
              ].map(({ title, party }) =>
                party ? (
                  <div key={title} className="space-y-0.5 text-on-surface-variant">
                    <p>{title}</p>
                    <p className="font-semibold text-on-surface">{party.name}</p>
                    {partyLines(party).map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                ) : null,
              )}
            </div>
            <dl className="divide-y divide-border rounded-xl border border-border px-4 tabular-nums">
              {doc.lines.map((line, i) => (
                <div key={i} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-on-surface">
                    {line.description}
                    {line.serviceCode ? ` (${line.serviceCode})` : ''}
                  </dt>
                  <dd>{formatMinor(line.amount, doc.currency, true)}</dd>
                </div>
              ))}
              {totalRows(doc).map(([label, amount], i, all) => (
                <div
                  key={label}
                  className={
                    i === all.length - 1
                      ? 'flex justify-between gap-4 py-2.5 text-sm font-semibold text-on-surface'
                      : 'flex justify-between gap-4 py-2.5 text-on-surface-variant'
                  }
                >
                  <dt>{label}</dt>
                  <dd>{formatMinor(amount, doc.currency, true)}</dd>
                </div>
              ))}
            </dl>
            {doc.taxNote && <p className="text-on-surface-variant">{doc.taxNote}</p>}
            <p className="text-on-surface-variant">
              Paid {invoiceDate(doc.paidAt)}. Payment reference {doc.paymentRef}.
            </p>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        <Button type="button" size="sm" disabled={!doc} onClick={() => doc && printInvoice(doc)}>
          <Printer className="size-3.5" />
          Print or save as PDF
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
