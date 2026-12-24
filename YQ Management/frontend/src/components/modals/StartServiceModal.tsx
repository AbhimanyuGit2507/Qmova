import React from 'react';
import { Play, ScanLine } from 'lucide-react';
import { getTicketLabel, getVisitName } from '../visit-sheet/helpers';
import { Button, Dialog, DialogBody, DialogDescription, DialogHeader, DialogTitle } from '../ui';

interface StartServiceModalProps {
  visit: AnyFixMe | null;
  onClose: () => void;
  onOpenScanner: () => void;
  onStart: (visit: AnyFixMe) => void;
  isLoading?: boolean;
}

/** Shown when the stage asks for a scan, so staff know they help the right person. */
export function StartServiceModal({ visit, onClose, onOpenScanner, onStart, isLoading = false }: StartServiceModalProps) {
  if (!visit) return null;
  const service = visit.service?.name;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="sm" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Start with {getVisitName(visit, 'this customer')}</DialogTitle>
        <DialogDescription>
          Ticket {getTicketLabel(visit)}
          {service ? `, ${service}` : ''}. Scan their ticket to be sure it is the right person.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-2">
        <Button
          block
          onClick={() => {
            onClose();
            onOpenScanner();
          }}
        >
          <ScanLine className="size-4" />
          Scan their ticket
        </Button>
        <Button variant="outline" block loading={isLoading} onClick={() => onStart(visit)}>
          <Play className="size-4" />
          Start without a scan
        </Button>
      </DialogBody>
    </Dialog>
  );
}
