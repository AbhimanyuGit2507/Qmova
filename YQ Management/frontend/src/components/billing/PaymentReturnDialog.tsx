import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Ban, CheckCircle2, Clock } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Spinner,
} from '@/components/ui';
import { fetchApi } from '../../lib/api';
import { paymentReturnState, type BillingTransaction } from './payment-return';

const REFRESHED = ['billing-subscription', 'current-subscription', 'workspace-billing'];
const POLL_MS = 3000;
const GIVE_UP_AFTER = 20;

const VIEWS = {
  checking: {
    icon: <Spinner className="size-6" />,
    title: 'Checking your payment',
    text: 'This can take a minute. Your plan starts once the payment is confirmed.',
  },
  slow: {
    icon: <Clock className="size-6 text-warning" />,
    title: 'Not confirmed yet',
    text: 'The payment provider has not confirmed this payment yet. Your plan will start by itself when it does. Please do not pay again.',
  },
  paid: {
    icon: <CheckCircle2 className="size-6 text-success" />,
    title: 'Payment received',
    text: 'Your plan is active.',
  },
  failed: {
    icon: <AlertCircle className="size-6 text-danger" />,
    title: 'Payment not completed',
    text: 'The payment did not go through and your plan has not changed. You can try again.',
  },
  cancelled: {
    icon: <Ban className="size-6 text-warning" />,
    title: 'Checkout cancelled',
    text: 'You left checkout before paying. Your plan has not changed.',
  },
};

/**
 * Shown when the browser comes back from checkout. The address only says where
 * it came from, so "paid" is shown only once the server has the payment.
 */
export function PaymentReturnDialog({
  status,
  reference,
  onClose,
}: {
  status?: string;
  reference?: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [polls, setPolls] = useState(0);
  const cameBack = status === 'success';
  const left = status === 'cancelled' || status === 'error';

  const { data } = useQuery({
    queryKey: ['payment-return', reference],
    queryFn: async () => {
      if (reference?.startsWith('qmova_sub_')) {
        // Paystack's own notice can be late or lost, so ask. The list below decides.
        await fetchApi('/payments/paystack/confirm', {
          method: 'POST',
          body: JSON.stringify({ reference }),
        }).catch((err) => console.warn('Could not check the payment', err));
      }
      const res = (await fetchApi('/billing/workspace')) as {
        transactions?: { transactions?: BillingTransaction[] };
      } | null;
      setPolls((n) => n + 1);
      return paymentReturnState(res?.transactions?.transactions ?? [], reference);
    },
    enabled: cameBack && !!reference && polls < GIVE_UP_AFTER,
    refetchInterval: (query) =>
      query.state.data && query.state.data !== 'checking' ? false : POLL_MS,
    retry: false,
  });

  useEffect(() => {
    if (data !== 'paid') return;
    for (const key of REFRESHED) queryClient.invalidateQueries({ queryKey: [key] });
  }, [data, queryClient]);

  useEffect(() => {
    if (!left || !reference) return;
    fetchApi('/payments/cancel', {
      method: 'POST',
      body: JSON.stringify({ transactionRef: reference }),
    })
      .then(() => queryClient.invalidateQueries({ queryKey: ['workspace-billing'] }))
      .catch((err) => console.error('Could not close the unpaid checkout', err));
  }, [left, reference, queryClient]);

  if (!cameBack && !left) return null;
  const waiting = !reference || polls >= GIVE_UP_AFTER ? 'slow' : 'checking';
  const state =
    status === 'cancelled'
      ? 'cancelled'
      : status === 'error'
        ? 'failed'
        : data && data !== 'checking'
          ? data
          : waiting;
  const view = VIEWS[state];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="sm" flush>
      <DialogBody className="flex flex-col items-center py-8 text-center">
        <div className="mb-4">{view.icon}</div>
        <DialogTitle>{view.title}</DialogTitle>
        <DialogDescription className="mt-1.5 max-w-xs">{view.text}</DialogDescription>
      </DialogBody>
      <DialogFooter>
        <Button type="button" block onClick={onClose}>
          Back to billing
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
