import React from 'react';
import { Loader2, Play, ScanLine } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui';

interface StartServiceModalProps {
  visit: AnyFixMe | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenScanner: () => void;
  onStartManual: (visit: AnyFixMe, e: React.MouseEvent) => Promise<void>;
  isLoading?: boolean;
  formatAppointmentTime: (date: string | Date) => string;
}

export const StartServiceModal: React.FC<StartServiceModalProps> = ({
  visit,
  isOpen,
  onClose,
  onOpenScanner,
  onStartManual,
  isLoading = false,
  formatAppointmentTime,
}) => {
  if (!visit) return null;

  const ticketCode = visit.displayId || visit.ticketNumber || `#TKT-${visit.id.substring(0, 4)}`;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      flush
    >
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-info-soft text-primary">
            <Play className="size-4 fill-current" />
          </div>
          <div>
            <DialogTitle>Start Service</DialogTitle>
            <DialogDescription>
              Ticket <span className="font-mono font-semibold text-primary">{ticketCode}</span> •{' '}
              {visit.customer?.name || 'Walk-in'}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-4">
        <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-low p-3 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-on-surface-variant">Service:</span>
            <span className="font-medium text-on-surface">
              {visit.service?.name || 'Standard Service'}
            </span>
          </div>
          {visit.scheduledTime && (
            <div className="flex justify-between gap-4">
              <span className="text-on-surface-variant">Slot:</span>
              <span className="font-medium tabular-nums text-on-surface">
                {formatAppointmentTime(visit.scheduledTime)}
              </span>
            </div>
          )}
        </div>

        <p className="text-xs leading-relaxed text-on-surface-variant">
          Choose how you want to begin service for this customer. Scanning the customer ticket QR
          verifies physical presence.
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="button"
            block
            onClick={() => {
              onClose();
              onOpenScanner();
            }}
          >
            <ScanLine className="size-4" />
            Scan QR to Verify &amp; Start
          </Button>

          <Button
            type="button"
            variant="success"
            block
            disabled={isLoading}
            onClick={(e) => onStartManual(visit, e)}
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Starting Service...
              </>
            ) : (
              <>
                <Play className="size-4" />
                Start Without Scan (Manual Override)
              </>
            )}
          </Button>

          <Button type="button" variant="ghost" block size="sm" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </DialogBody>
    </Dialog>
  );
};
