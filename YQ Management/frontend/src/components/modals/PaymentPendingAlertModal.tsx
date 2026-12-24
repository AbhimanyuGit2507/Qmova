import React from 'react';
import { formatMinorCurrency } from '@/lib/currency';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

export interface PendingPaymentAlertData {
  visit: Record<string, unknown>;
  actionType: 'COMPLETE_VISIT' | 'ADVANCE_STAGE';
  amount: number;
  currency: string;
  customerName: string;
  ticketNumber: string;
  serviceName: string;
  reason: string;
  stepName?: string;
  isToken?: boolean;
  pendingPaymentId?: string;
  onRecordPayment: () => void;
  onProceedUnpaid: () => Promise<void> | void;
  /** Finish the service now and leave the money to whoever takes payments. */
  onSendToPay?: () => Promise<void>;
  canTake: boolean;
  canWaive: boolean;
}

interface PaymentPendingAlertModalProps {
  data: PendingPaymentAlertData | null;
  isOpen: boolean;
  onClose: () => void;
}

export const PaymentPendingAlertModal: React.FC<PaymentPendingAlertModalProps> = ({
  data,
  isOpen,
  onClose,
}) => {
  const [busy, setBusy] = React.useState<'waive' | 'send' | null>(null);

  if (!data) return null;

  const isComplete = data.actionType === 'COMPLETE_VISIT';
  const amount = formatMinorCurrency(Math.round(Number(data.amount || 0) * 100), data.currency);

  const run = async (which: 'waive' | 'send', action: () => Promise<void> | void) => {
    setBusy(which);
    try {
      await action();
      onClose();
    } catch (err) {
      // The controller shows the reason; keep the choice open.
      console.error('Payment choice failed:', err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !busy && onClose()} size="md" flush>
      <DialogHeader onClose={busy ? undefined : onClose}>
        <DialogTitle>{amount} still to pay</DialogTitle>
        <DialogDescription>
          {data.customerName} ({data.ticketNumber}) for {data.stepName || data.serviceName}
        </DialogDescription>
      </DialogHeader>

      <DialogBody>
        <p className="text-sm text-on-surface-variant">
          {data.canTake
            ? `Take the payment now and the ${isComplete ? 'visit closes' : 'next stage starts'} by itself.`
            : 'You cannot take payments. An owner or admin can turn this on for you under Settings, Team.'}
        </p>
      </DialogBody>

      <DialogFooter className="flex-wrap gap-2">
        {data.canWaive && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => run('waive', data.onProceedUnpaid)}
            disabled={Boolean(busy)}
            loading={busy === 'waive'}
          >
            {isComplete ? 'Finish without payment' : 'Continue without payment'}
          </Button>
        )}
        {data.onSendToPay && (
          <Button
            type="button"
            variant={data.canTake ? 'outline' : 'default'}
            onClick={() => run('send', data.onSendToPay!)}
            disabled={Boolean(busy)}
            loading={busy === 'send'}
          >
            Pay at the front desk later
          </Button>
        )}
        {data.canTake && (
          <Button
            type="button"
            variant="success"
            onClick={() => {
              onClose();
              data.onRecordPayment();
            }}
            disabled={Boolean(busy)}
          >
            Take payment
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
};
