import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileCheck,
  Hash,
  Landmark,
  Loader2,
  MessageSquare,
  Receipt,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, getBackendUrl } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '../ui';

export type PaymentMethodType = 'CARD_TERMINAL' | 'CASH' | 'EFT' | 'OTHER';

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  visit: {
    id: string;
    ticketNumber?: string;
    displayId?: string;
    customer?: {
      name?: string;
      phone?: string;
    };
    service?: {
      name?: string;
    };
  } | null;
  amount: number;
  currency: string;
  initialMethod?: PaymentMethodType;
  onConfirm: (data: {
    method: PaymentMethodType;
    amount?: number;
    proofUrl?: string;
    description?: string;
    sendReceipt: boolean;
  }) => Promise<void>;
  /** Receipts can only be offered when the business WhatsApp is connected. */
  whatsappConnected?: boolean;
}

const METHODS: {
  id: PaymentMethodType;
  label: string;
  icon: React.ElementType;
  helper: string;
}[] = [
  {
    id: 'CARD_TERMINAL',
    label: 'Card / POS',
    icon: CreditCard,
    helper: 'Card machine transaction approval code or terminal slip #',
  },
  {
    id: 'CASH',
    label: 'Cash',
    icon: Banknote,
    helper: 'Cash received at counter / cash drawer receipt ref',
  },
  {
    id: 'EFT',
    label: 'EFT / Bank',
    icon: Landmark,
    helper: 'Bank transfer confirmation or reference code',
  },
  {
    id: 'OTHER',
    label: 'Other',
    icon: Receipt,
    helper: 'Other payment method or voucher reference',
  },
];

export function RecordPaymentModal({
  isOpen,
  onClose,
  visit,
  amount,
  currency,
  initialMethod = 'CARD_TERMINAL',
  onConfirm,
  whatsappConnected = false,
}: RecordPaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethodType>(initialMethod);
  const [customAmountStr, setCustomAmountStr] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [description, setDescription] = useState('');
  const [sendReceipt, setSendReceipt] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form each time the dialog opens
      setMethod(initialMethod);
      setCustomAmountStr(amount > 0 ? (amount / 100).toFixed(2) : '');
      setProofUrl('');
      setDescription('');
      setSendReceipt(whatsappConnected && !!visit?.customer?.phone);
      setBusy(false);
      setUploadingProof(false);
    }
  }, [isOpen, initialMethod, amount, visit?.customer?.phone, whatsappConnected]);

  if (!visit) return null;

  const currentAmountMinor = Math.round((parseFloat(customAmountStr) || 0) * 100);
  const customerName = visit.customer?.name || 'Customer';
  const customerPhone = visit.customer?.phone;
  const ticketRef = visit.displayId || visit.ticketNumber || `#TKT-${visit.id.substring(0, 4)}`;
  const currentMethodConfig = METHODS.find((m) => m.id === method) || METHODS[0];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File exceeds 5MB limit. Please upload a smaller receipt image.');
      return;
    }

    setUploadingProof(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res: AnyFixMe = await fetchApi('/upload', {
        method: 'POST',
        body: formData,
      });

      if (res?.url) {
        setProofUrl(res.url);
        toast.success('Proof receipt uploaded successfully!');
      } else {
        toast.error('Upload succeeded but no URL returned');
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to upload proof slip');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    const rawVal = customAmountStr.trim();
    const parsedCents = rawVal !== '' ? Math.round((parseFloat(rawVal) || 0) * 100) : amount;
    if (parsedCents < 0) {
      toast.error('Payment amount cannot be negative');
      return;
    }

    setBusy(true);
    try {
      await onConfirm({
        method,
        amount: parsedCents,
        proofUrl: proofUrl.trim() || undefined,
        description:
          description.trim() || (parsedCents === 0 ? 'Complimentary / Free Service' : undefined),
        sendReceipt: sendReceipt && whatsappConnected,
      });
      onClose();
    } catch {
      // Handled by caller toast
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={busy ? undefined : onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <DialogTitle>Confirm Payment Receipt</DialogTitle>
            <DialogDescription>Record counter transaction &amp; issue receipt</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-container-low p-3.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge tone="info" size="sm" className="font-mono">
                  {ticketRef}
                </Badge>
                <span className="flex items-center gap-1 text-xs font-semibold text-on-surface">
                  <User className="size-3 text-on-surface-variant" />
                  {customerName}
                </span>
              </div>
              <div className="text-xs text-on-surface-variant">
                {visit.service?.name || 'Service booking'}
              </div>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Total Amount
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-success">
                {currency} {(currentAmountMinor / 100).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-on-surface">
                Amount to Collect ({currency})
              </label>
              {amount > 0 && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setCustomAmountStr((amount / 100).toFixed(2))}
                >
                  Reset to base ({currency} {(amount / 100).toFixed(2)})
                </Button>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-on-surface-variant">
                {currency}
              </span>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={customAmountStr}
                onChange={(e) => setCustomAmountStr(e.target.value)}
                placeholder="0.00"
                className="pl-12 font-mono font-semibold"
              />
            </div>
            <p className="text-xs text-on-surface-variant">
              Enter the amount charged at the counter. Set to 0 if complimentary.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-on-surface">Payment Method</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const isSelected = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center rounded-lg border p-2.5 text-xs font-medium transition-colors',
                      isSelected
                        ? 'border-primary bg-info-soft text-primary'
                        : 'border-border bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                    )}
                  >
                    <Icon className="mb-1 size-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 text-xs font-medium text-on-surface">
                <Hash className="size-3.5 text-primary" />
                <span>
                  {method === 'CARD_TERMINAL'
                    ? 'Card Slip / POS Auth Code'
                    : method === 'EFT'
                      ? 'Bank Transfer Reference'
                      : 'Receipt / Cash Slip Number'}
                </span>
              </label>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingProof}
                  className="text-primary"
                >
                  {uploadingProof ? (
                    <>
                      <Loader2 className="size-3 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="size-3" />
                      Attach Slip / Photo
                    </>
                  )}
                </Button>
              </div>
            </div>

            <Input
              type="text"
              value={proofUrl}
              onChange={(e) => setProofUrl(e.target.value)}
              placeholder={
                method === 'CARD_TERMINAL'
                  ? 'e.g. POS-98241 or Auth 584920'
                  : method === 'EFT'
                    ? 'e.g. FNB-TXN-089234'
                    : 'e.g. Slip #0492 or Cash Drawer #1'
              }
              className="font-mono text-xs"
            />

            {proofUrl && proofUrl.startsWith('/uploads/') && (
              <div className="flex items-center justify-between rounded-lg border border-success/25 bg-success-soft p-2 text-xs text-success">
                <span className="flex items-center gap-1.5 truncate">
                  <FileCheck className="size-3.5 shrink-0" />
                  <span className="truncate">Slip image attached ({proofUrl})</span>
                </span>
                <a
                  href={`${getBackendUrl()}${proofUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 flex shrink-0 items-center gap-1 font-semibold underline"
                >
                  View <ExternalLink className="size-3" />
                </a>
              </div>
            )}

            <p className="text-xs text-on-surface-variant">{currentMethodConfig.helper}</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-on-surface">Staff Notes (Optional)</label>
            <Input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Terminal 2, card ending in 4111, customer paid in full"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface-container-low p-3">
            <input
              type="checkbox"
              checked={sendReceipt && !!customerPhone && whatsappConnected}
              disabled={!customerPhone || !whatsappConnected}
              onChange={(e) => setSendReceipt(e.target.checked)}
              className="mt-0.5 size-4 cursor-pointer rounded border-input accent-primary"
            />
            <div className="flex-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                <MessageSquare className="size-3.5 text-success" />
                <span>Send payment receipt to customer on WhatsApp</span>
              </div>
              {!whatsappConnected ? (
                <p className="mt-0.5 text-warning">
                  WhatsApp is not connected, so no receipt can be sent.
                </p>
              ) : customerPhone ? (
                <p className="mt-0.5 text-on-surface-variant">
                  Instant receipt will be sent to{' '}
                  <span className="font-mono font-semibold text-on-surface">{customerPhone}</span>
                </p>
              ) : (
                <p className="mt-0.5 text-warning">
                  No phone number recorded for this customer. Receipt cannot be sent via WhatsApp.
                </p>
              )}
            </div>
          </label>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy} loading={busy}>
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Recording...
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3.5" />
                Confirm &amp; Record Payment
              </>
            )}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
