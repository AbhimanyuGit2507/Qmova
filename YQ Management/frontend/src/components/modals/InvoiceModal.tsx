import React from 'react';
import { CheckCircle2, Download, FileText, Loader2, Printer, Receipt } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { formatMinorCurrency } from '../../lib/currency';
import { downloadInvoicePdf, invoiceIssuer, printInvoice } from '../../lib/invoicePdf';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

interface InvoiceModalProps {
  isOpen: boolean;
  visitId: string | null;
  onClose: () => void;
}

export function InvoiceModal({ isOpen, visitId, onClose }: InvoiceModalProps) {

  const { data: invoice, isFetching: loading } = useQuery<AnyFixMe>({
    queryKey: ['visit-invoice', visitId],
    queryFn: () =>
      fetchApi(`/invoice/visit/${visitId}`).catch((err: AnyFixMe) => {
        toast.error(err.message || 'The invoice could not be opened');
        return null;
      }),
    enabled: isOpen && !!visitId,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const money = (n: number) => formatMinorCurrency(n, invoice?.currency);

  const issuer = invoice ? invoiceIssuer(invoice) : null;

  const handleDownloadPdf = async () => {
    if (!(await downloadInvoicePdf(invoice))) toast.error('The PDF could not be made. Please try again.');
  };

  const handlePrint = async () => {
    if (!(await printInvoice(invoice))) toast.error('Your browser blocked the print window. Download the PDF instead.');
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      flush
    >
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Receipt className="size-4" />
          </div>
          <div>
            <DialogTitle>{issuer?.title ?? 'Invoice'}</DialogTitle>
            <DialogDescription>
              {invoice
                ? [invoice.invoiceNumber, issuer?.name, issuer?.legalName, invoice.address, issuer?.taxNumber].filter(Boolean).join(' • ')
                : 'Loading…'}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody>
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="size-7 animate-spin text-primary" />
          </div>
        ) : invoice ? (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h4 className="mb-1 text-xs font-semibold text-on-surface">Billed to</h4>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  <span className="font-semibold text-on-surface">
                    {invoice.customer?.name || 'Customer'}
                  </span>
                  {invoice.customer?.phone && (
                    <>
                      <br />
                      {invoice.customer.phone}
                    </>
                  )}
                  {invoice.customer?.email && (
                    <>
                      <br />
                      {invoice.customer.email}
                    </>
                  )}
                </p>
              </div>
              <div className="text-right">
                {(() => {
                  const rawStatus = (invoice.status || 'ISSUED').toUpperCase();
                  const isPaid = rawStatus === 'PAID';
                  const displayStatus = isPaid
                    ? 'Paid'
                    : rawStatus === 'VOID' || rawStatus === 'CANCELLED' || rawStatus === 'REFUNDED'
                      ? rawStatus.charAt(0) + rawStatus.slice(1).toLowerCase()
                      : 'Not paid yet';
                  return (
                    <Badge tone={isPaid ? 'success' : 'warning'} size="sm">
                      {isPaid ? (
                        <CheckCircle2 className="size-3" />
                      ) : (
                        <FileText className="size-3" />
                      )}
                      {displayStatus}
                    </Badge>
                  );
                })()}
                <p className="mt-2 text-xs tabular-nums text-on-surface-variant">
                  Date: {new Date(invoice.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low font-medium text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5">Item</th>
                    <th className="px-4 py-2.5 text-center">Qty</th>
                    <th className="px-4 py-2.5 text-right">Price</th>
                    <th className="px-4 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoice.lineItemsSnap?.map((item: AnyFixMe, i: number) => (
                    <tr key={i} className="text-on-surface">
                      <td className="px-4 py-2.5 font-medium">{item.name}</td>
                      <td className="px-4 py-2.5 text-center tabular-nums">{item.qty}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {money(item.unitPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {money(item.unitPrice * item.qty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-64 space-y-2 text-xs">
                <div className="flex justify-between text-on-surface-variant">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{money(invoice.subtotal)}</span>
                </div>
                {invoice.taxLines?.map((tax: AnyFixMe, i: number) => (
                  <div key={i} className="flex justify-between text-on-surface-variant">
                    <span>{tax.label}</span>
                    <span className="tabular-nums">{money(tax.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-on-surface">
                  <span>Total</span>
                  <span className="tabular-nums">{money(invoice.total)}</span>
                </div>
                {invoice.paidWith && (
                  <div className="flex justify-between text-on-surface-variant">
                    <span>Paid with</span>
                    <span>{invoice.paidWith}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-on-surface-variant">
            The invoice could not be opened. Close this and try again.
          </div>
        )}
      </DialogBody>

      <DialogFooter className="justify-between">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!invoice} onClick={handlePrint}>
            <Printer className="size-3.5" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!invoice}
            onClick={handleDownloadPdf}
          >
            <Download className="size-3.5" />
            Download PDF
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
}
