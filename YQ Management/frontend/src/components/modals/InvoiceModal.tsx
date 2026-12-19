import React, { useState } from 'react';
import { CheckCircle2, Download, FileText, Loader2, Printer, Receipt } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { downloadInvoicePdf, printInvoice } from '../../lib/invoicePdf';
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

  const [downloading, setDownloading] = useState(false);
  const { data: invoice, isFetching: loading } = useQuery<AnyFixMe>({
    queryKey: ['visit-invoice', visitId],
    queryFn: () =>
      fetchApi(`/invoice/visit/${visitId}`).catch((err: AnyFixMe) => {
        toast.error(err.message || 'Failed to load invoice');
        return null;
      }),
    enabled: isOpen && !!visitId,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const money = (n: number) =>
    new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: invoice?.currency || 'ZAR',
    }).format(n / 100);

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    setDownloading(true);
    try {
      const ok = downloadInvoicePdf(invoice);
      if (ok) {
        toast.success(`Invoice ${invoice.invoiceNumber} downloaded as PDF`);
      } else {
        toast.info('Opening browser print to PDF dialog...');
        printInvoice(invoice);
      }
    } catch (err: AnyFixMe) {
      console.error('PDF generation error:', err);
      toast.error('Failed to generate PDF file, opening print dialog...');
      printInvoice(invoice);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (!invoice) return;
    printInvoice(invoice);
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
            <DialogTitle>Tax Invoice</DialogTitle>
            <DialogDescription>
              {invoice?.invoiceNumber || 'Loading...'}{' '}
              {invoice?.tenant?.name ? `• ${invoice.tenant.name}` : ''}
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
                <h4 className="mb-1 text-xs font-semibold text-on-surface">Billed To</h4>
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
                    ? 'PAID'
                    : rawStatus === 'VOID' || rawStatus === 'CANCELLED' || rawStatus === 'REFUNDED'
                      ? rawStatus
                      : 'UNPAID';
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
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-on-surface-variant">
            Invoice could not be loaded.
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
            disabled={!invoice || downloading}
            loading={downloading}
            onClick={handleDownloadPdf}
          >
            {downloading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            {downloading ? 'Generating PDF...' : 'Download PDF'}
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
}
