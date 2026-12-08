import React, { useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarX2,
  Copy,
  MoreHorizontal,
  ShieldAlert,
  UserMinus,
  UserX,
  Wrench,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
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
  Textarea,
} from '../ui';

export interface CancellationReasonOption {
  id: string;
  label: string;
  icon:
    | 'customer'
    | 'noshow'
    | 'staff'
    | 'schedule'
    | 'duplicate'
    | 'equipment'
    | 'emergency'
    | 'other';
}

export const DEFAULT_CANCELLATION_REASONS: CancellationReasonOption[] = [
  { id: 'CUSTOMER_REQUEST', label: 'Customer Requested Cancellation', icon: 'customer' },
  { id: 'NO_SHOW', label: 'Customer No-Show / Unresponsive', icon: 'noshow' },
  { id: 'STAFF_UNAVAILABLE', label: 'Staff Member / Doctor Unavailable', icon: 'staff' },
  { id: 'SCHEDULE_CONFLICT', label: 'Schedule Conflict / Overbooking', icon: 'schedule' },
  { id: 'DUPLICATE_BOOKING', label: 'Duplicate or Accidental Booking', icon: 'duplicate' },
  { id: 'EQUIPMENT_MAINTENANCE', label: 'Equipment / Facility Offline', icon: 'equipment' },
  { id: 'EMERGENCY', label: 'Location Emergency / Forced Closure', icon: 'emergency' },
  { id: 'OTHER', label: 'Other / Administrative Decision', icon: 'other' },
];

function CancelReasonIcon({ icon }: { icon: CancellationReasonOption['icon'] }) {
  const cls = 'size-4 shrink-0';
  switch (icon) {
    case 'customer':
      return <UserX className={cls} />;
    case 'noshow':
      return <UserMinus className={cls} />;
    case 'staff':
      return <BadgeCheck className={cls} />;
    case 'schedule':
      return <CalendarX2 className={cls} />;
    case 'duplicate':
      return <Copy className={cls} />;
    case 'equipment':
      return <Wrench className={cls} />;
    case 'emergency':
      return <AlertTriangle className={cls} />;
    default:
      return <MoreHorizontal className={cls} />;
  }
}

interface CancelVisitModalProps {
  visit: AnyFixMe | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmCancel: (payload: {
    visitId: string;
    isToken: boolean;
    reasonCategory: string;
    customNotes: string;
    refundApplicable: boolean;
  }) => Promise<void>;
  isCancelling?: boolean;
}

export const CancelVisitModal: React.FC<CancelVisitModalProps> = ({
  visit,
  isOpen,
  onClose,
  onConfirmCancel,
  isCancelling = false,
}) => {
  const [reasonCategory, setReasonCategory] = useState<string>('CUSTOMER_REQUEST');
  const [customNotes, setCustomNotes] = useState<string>('');
  const [confirmText, setConfirmText] = useState<string>('');
  const [refundApplicable, setRefundApplicable] = useState<boolean>(false);

  if (!visit) return null;

  const ticketCode = visit.displayId || visit.ticketNumber || `#TKT-${visit.id.substring(0, 4)}`;

  const handleConfirm = async () => {
    if (!customNotes.trim() || confirmText.trim().toUpperCase() !== 'CANCEL') return;
    await onConfirmCancel({
      visitId: visit.id,
      isToken: !!visit.isToken,
      reasonCategory,
      customNotes: customNotes.trim(),
      refundApplicable,
    });
    setCustomNotes('');
    setConfirmText('');
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isCancelling) onClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={isCancelling ? undefined : onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container text-on-surface-variant">
            <XCircle className="size-4" />
          </div>
          <div>
            <DialogTitle>Cancel Booking / Visit</DialogTitle>
            <DialogDescription>
              Customer: <strong className="text-on-surface">{visit.customer?.name || 'Walk-in'}</strong>{' '}
              • Ticket: <span className="font-mono font-semibold text-primary">{ticketCode}</span>
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-medium text-on-surface">
            Select Cancellation Reason <span className="text-danger">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DEFAULT_CANCELLATION_REASONS.map((reason) => {
              const isSelected = reasonCategory === reason.id;
              return (
                <button
                  key={reason.id}
                  type="button"
                  onClick={() => setReasonCategory(reason.id)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-left text-xs font-medium transition-colors',
                    isSelected
                      ? 'border-primary bg-info-soft text-primary'
                      : 'border-border bg-surface-container-low text-on-surface-variant hover:border-outline-variant hover:text-on-surface',
                  )}
                >
                  <CancelReasonIcon icon={reason.icon} />
                  <span className="leading-tight">{reason.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Field
          label="Cancellation Reason & Explanation"
          required
          hint="Recorded in audit logs and sent to the customer."
        >
          <Textarea
            value={customNotes}
            onChange={(e) => setCustomNotes(e.target.value)}
            placeholder="Enter detailed explanation. This note is recorded in audit logs and sent directly to the customer."
            rows={3}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface-container-low p-3">
          <input
            type="checkbox"
            checked={refundApplicable}
            onChange={(e) => setRefundApplicable(e.target.checked)}
            className="mt-0.5 size-4 cursor-pointer rounded border-input accent-primary"
          />
          <div className="text-xs">
            <span className="block font-semibold text-on-surface">Payment Refund Applicable</span>
            <span className="text-on-surface-variant">
              Flags this booking for refund review. Refunds are handled case by case.
            </span>
          </div>
        </label>

        <div className="space-y-2 rounded-xl border border-border bg-surface-container-low p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
            <ShieldAlert className="size-4 text-on-surface-variant" />
            <span>
              Type <strong>CANCEL</strong> below to confirm cancellation
            </span>
          </div>
          <Input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type CANCEL"
            className="font-mono text-xs font-bold uppercase"
          />
        </div>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isCancelling}>
          Keep Booking
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={
            isCancelling || !customNotes.trim() || confirmText.trim().toUpperCase() !== 'CANCEL'
          }
          onClick={handleConfirm}
          loading={isCancelling}
        >
          <XCircle className="size-4" />
          {isCancelling ? 'Cancelling...' : 'Confirm & Cancel Booking'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
};
