import React, { useState } from 'react';
import { AlertTriangle, CalendarX2, Copy, MoreHorizontal, UserMinus, UserX, Wrench, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getTicketLabel, getVisitName } from '../visit-sheet/helpers';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Textarea,
} from '../ui';

interface CancelReason {
  id: string;
  /** For the person who cancels. */
  label: string;
  /** The same, as the customer reads it in the message and on their ticket. */
  toCustomer?: string;
  icon: LucideIcon;
}

const REASONS: CancelReason[] = [
  { id: 'CUSTOMER_REQUEST', label: 'They asked to cancel', toCustomer: 'You asked us to cancel.', icon: UserX },
  { id: 'STAFF_UNAVAILABLE', label: 'Someone on the team is away', toCustomer: 'The person who was going to help you is away.', icon: UserMinus },
  { id: 'SCHEDULE_CONFLICT', label: 'We cannot do this time', toCustomer: 'We cannot help you at this time.', icon: CalendarX2 },
  { id: 'DUPLICATE_BOOKING', label: 'Booked twice or by mistake', toCustomer: 'It was booked twice or by mistake.', icon: Copy },
  { id: 'EQUIPMENT_MAINTENANCE', label: 'Something is broken', toCustomer: 'Something we need for this visit is not working.', icon: Wrench },
  { id: 'EMERGENCY', label: 'We have to close', toCustomer: 'We had to close.', icon: AlertTriangle },
  { id: 'OTHER', label: 'Something else', icon: MoreHorizontal },
];

export interface Cancellation {
  visitId: string;
  category: string;
  /** What the customer reads as the reason. */
  reason: string;
  message: string;
  refund: boolean;
}

interface CancelVisitModalProps {
  visit: AnyFixMe | null;
  onClose: () => void;
  onConfirm: (cancellation: Cancellation) => void;
  isCancelling?: boolean;
}

export function CancelVisitModal({ visit, onClose, onConfirm, isCancelling = false }: CancelVisitModalProps) {
  const [category, setCategory] = useState('CUSTOMER_REQUEST');
  const [message, setMessage] = useState('');
  const [refund, setRefund] = useState(false);

  if (!visit) return null;
  const paid = (visit.bookingPayments ?? []).some((p: AnyFixMe) => p.status === 'SUCCEEDED' && p.amount > 0);

  const confirm = () => {
    const words = message.trim();
    onConfirm({
      visitId: visit.id,
      category,
      reason: REASONS.find((r) => r.id === category)?.toCustomer ?? (words || 'Cancelled by staff'),
      message: words,
      refund: paid && refund,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isCancelling && onClose()} size="md" flush>
      <DialogHeader onClose={isCancelling ? undefined : onClose}>
        <DialogTitle>Cancel this visit?</DialogTitle>
        <DialogDescription>
          {getVisitName(visit, 'Walk-in')}, ticket {getTicketLabel(visit)}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-on-surface">Why?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {REASONS.map(({ id, label, icon: Icon }) => (
              <label
                key={id}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/25',
                  category === id
                    ? 'border-primary bg-info-soft text-primary'
                    : 'border-border text-on-surface hover:border-primary/40',
                )}
              >
                <input
                  type="radio"
                  name="cancel-reason"
                  value={id}
                  checked={category === id}
                  onChange={() => setCategory(id)}
                  className="sr-only"
                />
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Add a message for the customer" hint="It goes with the news that the visit is cancelled. You can leave it empty.">
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={500} />
        </Field>

        {paid && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm">
            <input
              type="checkbox"
              checked={refund}
              onChange={(e) => setRefund(e.target.checked)}
              className="mt-0.5 size-4 cursor-pointer accent-primary"
            />
            <span>
              <span className="block font-medium text-on-surface">Tell them they get their money back</span>
              <span className="text-on-surface-variant">You still send it back yourself, under Payments.</span>
            </span>
          </label>
        )}
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={isCancelling}>
          Keep the visit
        </Button>
        <Button variant="destructive" onClick={confirm} loading={isCancelling}>
          <XCircle className="size-4" />
          Cancel the visit
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
