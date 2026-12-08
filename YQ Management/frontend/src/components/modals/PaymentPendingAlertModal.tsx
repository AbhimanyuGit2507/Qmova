import React from 'react';
import { AlertTriangle, CreditCard, ShieldAlert } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Notice,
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
  const [isOverriding, setIsOverriding] = React.useState(false);

  if (!data) return null;

  const isComplete = data.actionType === 'COMPLETE_VISIT';
  const formattedAmount = `${data.currency} ${Number(data.amount || 0).toFixed(2)}`;

  const handleOverride = async () => {
    setIsOverriding(true);
    try {
      await data.onProceedUnpaid();
      onClose();
    } catch (err) {
      console.error('Failed to override unpaid payment:', err);
    } finally {
      setIsOverriding(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isOverriding) onClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={isOverriding ? undefined : onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <AlertTriangle className="size-4" />
          </div>
          <div>
            <DialogTitle>
              {isComplete ? 'Payment Pending: Complete Visit?' : 'Payment Pending: Advance Stage?'}
            </DialogTitle>
            <DialogDescription>
              Revenue gate protection: uncollected fee detected.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-4">
        <Notice
          tone="warning"
          title={`Confirm before you ${isComplete ? 'complete this visit' : 'advance to the next stage'}`}
        >
          Payment of <strong className="font-mono">{formattedAmount}</strong> is pending for{' '}
          <strong>{data.customerName}</strong> ({data.ticketNumber}).
        </Notice>

        <div className="space-y-2 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="text-on-surface-variant">Customer / Ticket</span>
            <span className="font-mono font-semibold text-on-surface">
              {data.customerName} • {data.ticketNumber}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-on-surface-variant">Service Booked</span>
            <span className="font-medium text-on-surface">{data.serviceName}</span>
          </div>
          {data.stepName && (
            <div className="flex items-center justify-between gap-4">
              <span className="text-on-surface-variant">Current Stage</span>
              <span className="font-medium text-primary">{data.stepName}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-border pt-2">
            <span className="text-on-surface-variant">Status / Reason</span>
            <span className="font-semibold text-warning">{data.reason}</span>
          </div>
          <div className="flex items-center justify-between gap-4 pt-1 text-sm font-semibold">
            <span className="text-on-surface">Amount Owed</span>
            <span className="font-mono font-bold text-danger">{formattedAmount}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-on-surface-variant">
          Collect and record payment before concluding service, or override if billed on account or
          waived.
        </p>
      </DialogBody>

      <DialogFooter className="flex-wrap justify-between">
        <Button type="button" variant="ghost" onClick={onClose} disabled={isOverriding}>
          Keep in Service
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleOverride}
            disabled={isOverriding}
            loading={isOverriding}
            title="Staff override: proceed without collecting payment now"
          >
            <ShieldAlert className="size-3.5 text-warning" />
            {isOverriding
              ? 'Processing...'
              : isComplete
                ? 'Complete Unpaid'
                : 'Advance Unpaid'}
          </Button>

          <Button
            type="button"
            variant="success"
            onClick={() => {
              onClose();
              data.onRecordPayment();
            }}
            disabled={isOverriding}
          >
            <CreditCard className="size-3.5" />
            Record Payment Now
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
};
