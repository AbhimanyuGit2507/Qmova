import React, { useEffect, useRef, useState } from 'react';
import { Banknote, CreditCard, FileCheck, Landmark, Receipt } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, getBackendUrl } from '../../lib/api';
import { cn } from '@/lib/utils';
import { formatMinorCurrency, getCurrencySymbol } from '@/lib/currency';
import {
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

const METHODS: { id: PaymentMethodType; label: string; icon: React.ElementType; reference: string }[] = [
  { id: 'CARD_TERMINAL', label: 'Card', icon: CreditCard, reference: 'Slip or approval number' },
  { id: 'CASH', label: 'Cash', icon: Banknote, reference: 'Receipt number' },
  { id: 'EFT', label: 'EFT', icon: Landmark, reference: 'Bank reference' },
  { id: 'OTHER', label: 'Other', icon: Receipt, reference: 'Voucher or reference' },
];

const toMinor = (text: string) => Math.round((parseFloat(text) || 0) * 100);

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
  const [cashGiven, setCashGiven] = useState('');
  const [showExtra, setShowExtra] = useState(false);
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
      setCashGiven('');
      setShowExtra(false);
      setSendReceipt(whatsappConnected && !!visit?.customer?.phone);
      setBusy(false);
      setUploadingProof(false);
    }
  }, [isOpen, initialMethod, amount, visit?.customer?.phone, whatsappConnected]);

  if (!visit) return null;

  const charge = customAmountStr.trim() === '' ? amount : toMinor(customAmountStr);
  const change = toMinor(cashGiven) - charge;
  const symbol = getCurrencySymbol(currency).trim();
  const customerName = visit.customer?.name || 'Customer';
  const customerPhone = visit.customer?.phone;
  const ticketRef = visit.displayId || visit.ticketNumber || null;
  const chosen = METHODS.find((m) => m.id === method) || METHODS[0];

  const slipAttached = proofUrl.startsWith('/uploads/');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('This file is over 5 MB. Please choose a smaller one.');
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
        toast.success('Slip attached');
      } else {
        toast.error('Could not attach the slip. Please try again.');
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Could not attach the slip. Please try again.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    try {
      await onConfirm({
        method,
        amount: charge,
        proofUrl: proofUrl.trim() || undefined,
        description:
          description.trim() || (charge === 0 ? 'Complimentary / Free Service' : undefined),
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
        <DialogTitle>Take payment</DialogTitle>
        <DialogDescription>
          {customerName}
          {ticketRef && ` (${ticketRef})`}
          {visit.service?.name && `, ${visit.service.name}`}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-5">
          <div>
            <label htmlFor="pay-amount" className="text-sm font-medium text-on-surface">
              Amount
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-bold text-on-surface-variant">
                {symbol}
              </span>
              <Input
                id="pay-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                value={customAmountStr}
                onChange={(e) => setCustomAmountStr(e.target.value)}
                placeholder={(amount / 100).toFixed(2)}
                className={cn('h-14 text-2xl font-bold tabular-nums', symbol.length > 1 ? 'pl-16' : 'pl-9')}
              />
            </div>
            {amount > 0 && charge !== amount && (
              <p className="mt-1.5 text-sm text-on-surface-variant">
                {charge < amount && charge > 0
                  ? `${formatMinorCurrency(amount - charge, currency)} stays unpaid. `
                  : charge === 0
                    ? 'This will be recorded as free. '
                    : ''}
                <button
                  type="button"
                  className="min-h-6 font-medium text-primary underline underline-offset-2"
                  onClick={() => setCustomAmountStr((amount / 100).toFixed(2))}
                >
                  Use {formatMinorCurrency(amount, currency)}
                </button>
              </p>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-on-surface">Paid by</legend>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {METHODS.map(({ id, label, icon: Icon }) => (
                <label
                  key={id}
                  className={cn(
                    'flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                    method === id
                      ? 'border-primary bg-info-soft text-primary'
                      : 'border-border text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="pay-method"
                    value={id}
                    checked={method === id}
                    onChange={() => setMethod(id)}
                    className="sr-only"
                  />
                  <Icon className="size-5" aria-hidden />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {method === 'CASH' && charge > 0 && (
            <div className="flex items-end gap-4">
              <div className="flex-1">
                <label htmlFor="pay-cash" className="text-sm font-medium text-on-surface">
                  Cash handed over (optional)
                </label>
                <Input
                  id="pay-cash"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  value={cashGiven}
                  onChange={(e) => setCashGiven(e.target.value)}
                  className="mt-1.5 tabular-nums"
                />
              </div>
              <p className="flex-1 pb-2 text-sm text-on-surface-variant" aria-live="polite">
                {cashGiven !== '' && (
                  <>
                    {change >= 0 ? 'Change to give' : 'Still short'}
                    <span className={cn('block text-xl font-bold tabular-nums', change >= 0 ? 'text-on-surface' : 'text-danger')}>
                      {formatMinorCurrency(Math.abs(change), currency)}
                    </span>
                  </>
                )}
              </p>
            </div>
          )}

          {showExtra ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="pay-ref" className="text-sm font-medium text-on-surface">
                  {chosen.reference}
                </label>
                {slipAttached ? (
                  <p className="mt-1.5 flex items-center justify-between gap-2 text-sm text-on-surface">
                    <span className="flex items-center gap-1.5">
                      <FileCheck className="size-4 text-success" aria-hidden /> Slip attached
                    </span>
                    <a href={`${getBackendUrl()}${proofUrl}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                      View
                    </a>
                  </p>
                ) : (
                  <div className="mt-1.5 flex gap-2">
                    <Input id="pay-ref" value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} className="flex-1" />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} loading={uploadingProof}>
                      Attach a photo
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="pay-note" className="text-sm font-medium text-on-surface">
                  Note for your team
                </label>
                <Input id="pay-note" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5" />
              </div>
            </div>
          ) : (
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => setShowExtra(true)}>
              Add a slip number, photo or note
            </Button>
          )}

          {whatsappConnected && (
            <label className={cn('flex min-h-11 items-center gap-2.5 text-sm text-on-surface', customerPhone && 'cursor-pointer')}>
              <input
                type="checkbox"
                checked={sendReceipt && !!customerPhone}
                disabled={!customerPhone}
                onChange={(e) => setSendReceipt(e.target.checked)}
                className="size-5 rounded border-input accent-primary"
              />
              {customerPhone
                ? `Send a receipt on WhatsApp to ${customerPhone}`
                : 'No phone number saved, so no WhatsApp receipt'}
            </label>
          )}
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={busy || charge < 0}>
            {charge === 0 ? 'Record as free' : `Record ${formatMinorCurrency(charge, currency)}`}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
