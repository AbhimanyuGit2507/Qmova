import React, { useEffect, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Loader2,
  MessageCircle,
  QrCode,
  Receipt,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn, getTenantUrl } from '../../lib/utils';
import { InvoiceModal } from './InvoiceModal';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
} from '../ui';

export interface VisitBill {
  visitId: string;
  currency: string;
  items: { name: string; quantity: number; unitPrice: number }[];
  total: number;
  paid: number;
  balanceDue: number;
  paymentTiming: 'BOOKING' | 'CHECKIN' | 'CHECKOUT' | 'NONE' | null;
  autoSendInvoice: boolean;
  allowUnpaidCheckout: boolean;
}

interface CheckoutBillModalProps {
  isOpen: boolean;
  bill: VisitBill | null;
  customerName?: string;
  customerPhone?: string;
  tenantId: string;
  tenantSubdomain: string;
  onClose: () => void;
  onSettled: (opts: { allowUnpaid: boolean }) => Promise<void> | void;
  onBillChange: (bill: VisitBill) => void;
}

const METHODS = [
  { id: 'CASH', label: 'Cash', icon: Banknote },
  { id: 'CARD_TERMINAL', label: 'Card machine', icon: CreditCard },
  { id: 'EFT', label: 'EFT / Transfer', icon: Landmark },
  { id: 'OTHER', label: 'Other', icon: Receipt },
] as const;

const money = (n: number, currency: string) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'ZAR' }).format(
    n / 100,
  );

export function CheckoutBillModal({
  isOpen,
  bill,
  customerName,
  customerPhone,
  tenantId,
  tenantSubdomain,
  onClose,
  onSettled,
  onBillChange,
}: CheckoutBillModalProps) {
  const [method, setMethod] = useState<string>('CASH');
  const [proofUrl, setProofUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [payLink, setPayLink] = useState<string | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);

  // Clear the form when the dialog closes.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (!isOpen) {
      setPayLink(null);
      setProofUrl('');
      setMethod('CASH');
    }
  }

  useEffect(() => {
    if (!isOpen || !payLink || !bill) return;
    const t = setInterval(async () => {
      try {
        const fresh = (await fetchApi(`/visits/${bill.visitId}/bill`)) as VisitBill;
        if (fresh.balanceDue <= 0) {
          clearInterval(t);
          onBillChange(fresh);
          toast.success('Payment received');
          await onSettled({ allowUnpaid: false });
        }
      } catch {
        /* keep polling */
      }
    }, 4000);
    return () => clearInterval(t);
  }, [isOpen, payLink, bill, onBillChange, onSettled]);

  if (!bill) return null;

  const markPaid = async () => {
    setBusy(true);
    try {
      await fetchApi('/tenant-payments/manual', {
        method: 'POST',
        body: JSON.stringify({
          visitId: bill.visitId,
          amount: bill.balanceDue,
          method,
          source: 'CHECKOUT',
          proofUrl: proofUrl || undefined,
          description: 'Payment at check-out',
        }),
      });
      toast.success('Payment recorded');
      await onSettled({ allowUnpaid: false });
    } catch (e: AnyFixMe) {
      toast.error(e?.message || 'Failed to record payment');
    } finally {
      setBusy(false);
    }
  };

  const createLink = async () => {
    setBusy(true);
    try {
      const res = await fetchApi('/tenant-payments/public/intent', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          amount: Math.round(bill.balanceDue),
          visitId: bill.visitId,
          description: 'Payment at check-out',
        }),
      });
      setPayLink(
        tenantSubdomain
          ? getTenantUrl(tenantSubdomain, `/pay/${res.paymentId}`)
          : `/pay/${res.paymentId}`,
      );
    } catch (e: AnyFixMe) {
      toast.error(e?.message || 'Failed to create payment link');
    } finally {
      setBusy(false);
    }
  };

  const waHref =
    payLink && customerPhone
      ? `https://wa.me/${customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
          `Please complete your payment of ${money(bill.balanceDue, bill.currency)}: ${payLink}`,
        )}`
      : null;

  return (
    <>
      <Dialog
        id="checkout-bill-modal"
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        size="sm"
        flush
      >
        <DialogHeader onClose={onClose}>
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
              <Receipt className="size-4" />
            </div>
            <div>
              <DialogTitle>Payment pending</DialogTitle>
              {customerName && <DialogDescription>{customerName}</DialogDescription>}
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {bill.items.length === 0 && (
              <p className="p-3 text-xs text-on-surface-variant">No priced items on this booking.</p>
            )}
            {bill.items.map((i, idx) => (
              <div key={idx} className="flex justify-between gap-3 px-3.5 py-2.5 text-xs">
                <span className="text-on-surface">
                  {i.quantity}× {i.name}
                </span>
                <span className="font-medium tabular-nums text-on-surface">
                  {money(i.quantity * i.unitPrice, bill.currency)}
                </span>
              </div>
            ))}
            <div className="space-y-1 bg-surface-container-low p-3.5 text-xs">
              <div className="flex justify-between text-on-surface-variant">
                <span>Total</span>
                <span className="tabular-nums">{money(bill.total, bill.currency)}</span>
              </div>
              {bill.paid > 0 && (
                <div className="flex justify-between text-success">
                  <span>Already paid</span>
                  <span className="tabular-nums">− {money(bill.paid, bill.currency)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-semibold text-on-surface">
                <span>Balance due</span>
                <span className="tabular-nums">{money(bill.balanceDue, bill.currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => setShowInvoice(true)}
            >
              <Receipt className="size-3.5" />
              View Tax Invoice
            </Button>
          </div>

          {!payLink ? (
            <div className="space-y-3">
              <div>
                <p className="mb-2 text-xs font-medium text-on-surface-variant">
                  Payment method used
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {METHODS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMethod(id)}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                        method === id
                          ? 'border-success bg-success-soft text-success'
                          : 'border-border bg-surface-container-lowest text-on-surface hover:bg-surface-container-low',
                      )}
                    >
                      <Icon className="size-4" /> {label}
                    </button>
                  ))}
                </div>
                <Input
                  value={proofUrl}
                  onChange={(e) => setProofUrl(e.target.value)}
                  placeholder="Proof / reference (optional)"
                  className="mt-2.5"
                />
              </div>

              <Button
                id="checkout-mark-paid"
                type="button"
                variant="success"
                block
                disabled={busy}
                loading={busy}
                onClick={markPaid}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Mark paid &amp; complete
              </Button>

              <Button
                id="checkout-stripe-link"
                type="button"
                variant="outline"
                block
                disabled={busy}
                onClick={createLink}
              >
                <QrCode className="size-4" /> Customer pays by card (QR / link)
              </Button>

              {bill.allowUnpaidCheckout && (
                <Button
                  type="button"
                  variant="ghost"
                  block
                  size="xs"
                  onClick={() => onSettled({ allowUnpaid: true })}
                  className="text-on-surface-variant underline"
                >
                  Complete without payment (balance stays due)
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(payLink)}`}
                alt="Payment QR"
                className="mx-auto size-40 rounded-xl border border-border"
              />
              <p className="flex items-center justify-center gap-1.5 text-xs text-on-surface-variant">
                <Loader2 className="size-3.5 animate-spin" /> Waiting for payment…
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    navigator.clipboard.writeText(payLink);
                    toast.success('Link copied');
                  }}
                >
                  <Copy className="size-3.5" /> Copy link
                </Button>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-emerald-700"
                  >
                    <MessageCircle className="size-3.5" /> WhatsApp
                  </a>
                )}
              </div>
              <Button type="button" variant="link" size="xs" onClick={() => setPayLink(null)}>
                Back
              </Button>
            </div>
          )}
        </DialogBody>
      </Dialog>

      <InvoiceModal
        isOpen={showInvoice}
        visitId={bill?.visitId || null}
        onClose={() => setShowInvoice(false)}
      />
    </>
  );
}
