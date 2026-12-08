import React, { useState } from 'react';
import { AlertTriangle, MessageSquareWarning } from 'lucide-react';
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
  Notice,
  Textarea,
} from '../ui';

const CANCEL_REASONS = [
  { value: 'OVERBOOKED', label: 'Service Overbooked' },
  { value: 'CUSTOMER_REQUEST', label: 'Customer Request' },
  { value: 'NO_SHOW', label: 'No Show / Did Not Arrive' },
  { value: 'STAFF_UNAVAILABLE', label: 'Staff Unavailable' },
  { value: 'EMERGENCY_CLOSURE', label: 'Emergency / Closure' },
  { value: 'OTHER', label: 'Other' },
];

interface CancelBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, notes: string) => void;
  isPending?: boolean;
  customerName?: string;
  serviceName?: string;
  scheduledTime?: string;
}

export function CancelBookingModal({
  isOpen,
  onClose,
  onConfirm,
  isPending,
  customerName,
  serviceName,
  scheduledTime,
}: CancelBookingModalProps) {
  const [selectedReason, setSelectedReason] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleConfirm = () => {
    if (!selectedReason) {
      setError('Please select a reason for cancellation.');
      return;
    }
    setError('');
    onConfirm(selectedReason, notes);
  };

  const handleClose = () => {
    setSelectedReason('');
    setNotes('');
    setError('');
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isPending) handleClose();
      }}
      size="sm"
      flush
    >
      <DialogHeader onClose={isPending ? undefined : handleClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
            <AlertTriangle className="size-4" />
          </div>
          <div>
            <DialogTitle>Cancel Booking</DialogTitle>
            <DialogDescription>This action will notify the customer.</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {(customerName || serviceName || scheduledTime) && (
          <div className="space-y-1 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
            {customerName && (
              <p className="text-on-surface-variant">
                <strong className="font-medium text-on-surface">Customer:</strong> {customerName}
              </p>
            )}
            {serviceName && (
              <p className="text-on-surface-variant">
                <strong className="font-medium text-on-surface">Service:</strong> {serviceName}
              </p>
            )}
            {scheduledTime && (
              <p className="text-on-surface-variant">
                <strong className="font-medium text-on-surface">Scheduled:</strong> {scheduledTime}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-medium text-on-surface">
            Reason for Cancellation <span className="text-danger">*</span>
          </label>
          <div className="grid grid-cols-1 gap-2">
            {CANCEL_REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => {
                  setSelectedReason(r.value);
                  setError('');
                }}
                className={cn(
                  'cursor-pointer rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors',
                  selectedReason === r.value
                    ? 'border-danger bg-danger-soft text-danger'
                    : 'border-border bg-surface-container-lowest text-on-surface hover:bg-surface-container-low',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <Field label="Additional Notes" hint="Optional">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Staff member called in sick, customer was contacted..."
            rows={2}
          />
        </Field>

        {error && (
          <p className="text-xs font-medium text-danger" role="alert">
            {error}
          </p>
        )}

        <Notice tone="warning" icon={<MessageSquareWarning />} className="text-xs">
          The customer will be notified of this cancellation via WhatsApp and/or email. This action
          is logged in Analytics.
        </Notice>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
          Keep Booking
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={handleConfirm}
          disabled={isPending || !selectedReason}
          loading={isPending}
        >
          {isPending ? 'Cancelling...' : 'Confirm Cancellation'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
