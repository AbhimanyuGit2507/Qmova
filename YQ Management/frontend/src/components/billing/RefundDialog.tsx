import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
} from '@/components/ui';
import { fetchApi } from '../../lib/api';
import { formatMinor } from './plan-display';
import { parseRefundAmount, refundableOf } from './refund-amount';

export interface RefundablePayment {
  id: string;
  /** Minor units. */
  amount: number;
  refundedAmount?: number | null;
  currency?: string | null;
  /** The visit is cancelled already; only the money is left to settle. */
  toDecide?: boolean;
}

/** Full or part refund of one booking payment. */
export function RefundDialog({
  payment,
  onClose,
  onRefunded,
}: {
  payment: RefundablePayment | null;
  onClose: () => void;
  onRefunded?: () => void;
}) {
  return (
    <Dialog open={!!payment} onOpenChange={(open) => !open && onClose()} size="sm" flush>
      {payment && (
        <RefundForm key={payment.id} payment={payment} onClose={onClose} onRefunded={onRefunded} />
      )}
    </Dialog>
  );
}

function RefundForm({
  payment,
  onClose,
  onRefunded,
}: {
  payment: RefundablePayment;
  onClose: () => void;
  onRefunded?: () => void;
}) {
  const queryClient = useQueryClient();
  const left = refundableOf(payment);
  const currency = payment.currency || 'ZAR';
  const [text, setText] = useState((left / 100).toFixed(2));
  const [reason, setReason] = useState('');
  // One key per amount, so a retry after a lost answer cannot refund twice.
  const [keys] = useState(() => new Map<number, string>());
  const amount = parseRefundAmount(text, left);

  const refund = useMutation({
    mutationFn: (minor: number) => {
      const key = keys.get(minor) ?? crypto.randomUUID();
      keys.set(minor, key);
      return fetchApi(`/tenant-payments/${payment.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amount: minor,
          idempotencyKey: key,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      });
    },
    onSuccess: (result: { refund?: { status?: string; provider?: string } }) => {
      for (const queryKey of ['payments-records', 'visits', 'visit-detail']) {
        queryClient.invalidateQueries({ queryKey: [queryKey] });
      }
      toast.success(
        result?.refund?.provider === 'MANUAL'
          ? 'Refund recorded. Give the money back to the customer yourself.'
          : result?.refund?.status === 'COMPLETED'
            ? 'Refund sent'
            : 'Refund sent. The bank still has to confirm it.',
      );
      onRefunded?.();
      onClose();
    },
    onError: (err: Error & { status?: number }, minor) => {
      // A clear "no" means nothing was sent, so the next try is a new refund.
      if (err.status === 400) keys.delete(minor);
      toast.error(err.message || 'The refund did not go through');
    },
  });

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (amount) refund.mutate(amount);
      }}
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>Refund payment</DialogTitle>
        <DialogDescription>
          {formatMinor(left, currency, true)} can still be refunded.
          {amount === left && !payment.toDecide ? ' A full refund also cancels the visit.' : ''}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field
          label={`Amount (${currency})`}
          required
          error={
            amount === null
              ? `Enter an amount up to ${formatMinor(left, currency, true)}`
              : undefined
          }
        >
          <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Field label="Reason (optional)">
          <Input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="destructive"
          size="sm"
          disabled={amount === null}
          loading={refund.isPending}
        >
          Refund {amount ? formatMinor(amount, currency, true) : ''}
        </Button>
      </DialogFooter>
    </form>
  );
}
