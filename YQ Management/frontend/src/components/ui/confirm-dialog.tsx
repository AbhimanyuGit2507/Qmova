import * as React from 'react';
import { Button } from './button';
import { Dialog, DialogDescription, DialogTitle } from './dialog';

/** Asks before something that customers would notice or that cannot be undone. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger,
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription className="mt-2 text-sm">{children}</DialogDescription>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" size="touch" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          size="touch"
          variant={danger ? 'destructive' : 'default'}
          loading={loading}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
