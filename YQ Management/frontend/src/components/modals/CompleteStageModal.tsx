import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Pill,
  Stethoscope,
  User,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';
import { useBranchZone } from '@/hooks/useBranchZone';
import { formatBranchTime } from '@/lib/branch-time';

interface CompleteStageModalProps {
  isOpen: boolean;
  onClose: () => void;
  visit: AnyFixMe;
  currentStep: AnyFixMe;
  nextStep: AnyFixMe;
  timeInService: string;
  onConfirmAdvance: (outcome?: string, allowUnpaid?: boolean) => Promise<void>;
  onConfirmCompleteVisit: (allowUnpaid?: boolean) => Promise<void>;
  pendingPayment?: {
    amount: number;
    currency: string;
    reason: string;
    isCounter?: boolean;
    paymentId?: string;
  } | null;
  onRecordPayment?: (visit: AnyFixMe) => void;
  onRequestPaymentAlert?: (alertData: AnyFixMe) => void;
}

export default function CompleteStageModal({
  isOpen,
  onClose,
  visit,
  currentStep,
  nextStep,
  timeInService,
  onConfirmAdvance,
  onConfirmCompleteVisit,
  pendingPayment,
  onRecordPayment,
  onRequestPaymentAlert,
}: CompleteStageModalProps) {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [showEarlyCompleteConfirm, setShowEarlyCompleteConfirm] = React.useState(false);
  const tz = useBranchZone(visit?.locationId);

  if (!visit) return null;

  const isFinalStage = !nextStep;
  const customerName = visit.customer?.name || 'Walk-in Customer';
  const ticketNumber = visit.ticketNumber || visit.displayId || `#${visit.id?.substring(0, 6)}`;
  const serviceName = visit.service?.name || 'Service';
  const isAppt = visit.source === 'APPOINTMENT' || !!visit.scheduledTime;
  const slotTime = visit.scheduledTime
    ? formatBranchTime(visit.scheduledTime, tz, { hour: '2-digit', minute: '2-digit' })
    : null;

  const hasClinicalNotes = Array.isArray(visit.clinicalNotes) && visit.clinicalNotes.length > 0;
  const hasPrescriptions = Array.isArray(visit.prescriptions) && visit.prescriptions.length > 0;

  const handleConfirm = async () => {
    if (pendingPayment && onRequestPaymentAlert) {
      onClose();
      onRequestPaymentAlert({
        visit,
        actionType: currentStep && nextStep ? 'ADVANCE_STAGE' : 'COMPLETE_VISIT',
        amount: pendingPayment.amount,
        currency: pendingPayment.currency,
        customerName,
        ticketNumber,
        serviceName,
        reason: pendingPayment.reason,
        stepName: currentStep?.name,
        pendingPaymentId: pendingPayment.paymentId,
        onRecordPayment: () => {
          if (onRecordPayment) onRecordPayment(visit);
        },
        onProceedUnpaid: async () => {
          if (currentStep && nextStep) {
            await onConfirmAdvance('COMPLETED', true);
          } else {
            await onConfirmCompleteVisit(true);
          }
        },
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (currentStep && nextStep) {
        await onConfirmAdvance('COMPLETED', false);
      } else {
        await onConfirmCompleteVisit(false);
      }
      onClose();
    } catch (e) {
      console.error('Error advancing stage:', e);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) onClose();
        }}
        size="md"
        flush
      >
        <DialogHeader onClose={isSubmitting ? undefined : onClose}>
          <div className="flex items-center gap-3">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                pendingPayment
                  ? 'bg-warning-soft text-warning'
                  : isFinalStage
                    ? 'bg-info-soft text-primary'
                    : 'bg-success-soft text-success'
              }`}
            >
              {pendingPayment ? (
                <AlertTriangle className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
            </div>
            <div>
              <DialogTitle>
                {isFinalStage ? 'Complete Customer Visit' : 'Complete Stage & Advance'}
              </DialogTitle>
              <DialogDescription>
                {isFinalStage
                  ? 'Mark final checkout and complete the entire journey'
                  : 'Advance customer to the next stage in their flow'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="rounded-xl border border-border bg-surface-container-low p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <User className="size-4 text-primary" />
                <span className="text-sm font-semibold text-on-surface">{customerName}</span>
              </div>
              <Badge tone="info" size="sm" className="font-mono">
                {ticketNumber}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-xs text-on-surface-variant">
              <div>
                <span className="font-medium text-on-surface">Service: </span>
                <span className="block truncate">{serviceName}</span>
              </div>
              <div>
                <span className="font-medium text-on-surface">Type / Slot: </span>
                <span>{isAppt ? (slotTime ? `APT • ${slotTime}` : 'Appointment') : 'Walk-in'}</span>
              </div>
              <div className="col-span-2 mt-0.5 flex items-center gap-1.5">
                <Clock className="size-3.5 text-success" />
                <span className="font-medium text-on-surface">Total Time in Service:</span>
                <span className="font-mono font-semibold text-success">
                  {timeInService || '< 1 min'}
                </span>
              </div>
            </div>
          </div>

          {pendingPayment && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-soft p-3.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <AlertTriangle className="size-4 shrink-0 text-warning" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <span>Payment Pending:</span>
                    <span className="font-mono font-bold text-warning">
                      {pendingPayment.currency} {Number(pendingPayment.amount || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="truncate text-on-surface-variant">{pendingPayment.reason}</div>
                </div>
              </div>
              {onRecordPayment && (
                <Button
                  type="button"
                  size="xs"
                  onClick={() => {
                    onClose();
                    onRecordPayment(visit);
                  }}
                >
                  <CreditCard className="size-3.5" />
                  Record
                </Button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-success/25 bg-success-soft p-3">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-success">
                <CheckCircle2 className="size-3.5" />
                Current Stage
              </div>
              <div className="text-xs font-semibold text-on-surface">
                {currentStep?.name || 'In-Service Consultation'}
              </div>
            </div>

            <div className="rounded-xl border border-primary/25 bg-info-soft p-3">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
                <ArrowRight className="size-3.5" />
                Next Stage
              </div>
              <div className="text-xs font-semibold text-on-surface">
                {nextStep?.name || 'Final Discharge / Completed'}
              </div>
            </div>
          </div>

          {(hasClinicalNotes || hasPrescriptions) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {hasClinicalNotes && (
                <Badge tone="danger" size="sm">
                  <Stethoscope className="size-3" /> Clinical notes attached
                </Badge>
              )}
              {hasPrescriptions && (
                <Badge tone="info" size="sm">
                  <Pill className="size-3" /> Prescription attached
                </Badge>
              )}
            </div>
          )}

          <p className="rounded-lg border border-border bg-surface-container-low p-3 text-xs leading-relaxed text-on-surface-variant">
            {isFinalStage
              ? 'Confirming will officially conclude this visit. Feedback requests will trigger if enabled.'
              : 'Confirming advances the customer to the next station and updates their live pass right away.'}
          </p>
        </DialogBody>

        <DialogFooter className="flex-wrap justify-between">
          <div>
            {!isFinalStage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowEarlyCompleteConfirm(true)}
                disabled={isSubmitting}
                title="Conclude and complete the entire visit now"
              >
                <CheckCircle2 className="size-3.5 text-success" />
                Complete Visit Now
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isFinalStage && !pendingPayment ? 'default' : 'success'}
              onClick={handleConfirm}
              disabled={isSubmitting}
              loading={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Updating...
                </>
              ) : pendingPayment ? (
                <>
                  <AlertTriangle className="size-4" />
                  Review Pending Payment
                </>
              ) : isFinalStage ? (
                <>
                  <CheckCircle2 className="size-4" />
                  Confirm &amp; Complete Visit
                </>
              ) : (
                <>
                  <ArrowRight className="size-4" />
                  Confirm &amp; Move Next
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={showEarlyCompleteConfirm}
        onClose={() => setShowEarlyCompleteConfirm(false)}
        onConfirm={async () => {
          setIsSubmitting(true);
          try {
            await onConfirmCompleteVisit(false);
            setShowEarlyCompleteConfirm(false);
            onClose();
          } finally {
            setIsSubmitting(false);
          }
        }}
        title="Complete Entire Visit Early?"
        description="Are you sure you want to complete this entire visit early? Remaining journey stages will be marked as skipped."
        confirmText="Complete Visit"
        variant="warning"
        isLoading={isSubmitting}
      />
    </>
  );
}
