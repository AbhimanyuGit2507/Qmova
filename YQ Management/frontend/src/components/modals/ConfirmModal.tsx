import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogTitle,
} from '../ui';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  isLoading = false,
}: ConfirmModalProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
      size="sm"
      flush
    >
      <DialogBody className="flex flex-col items-center p-5 text-center">
        <div
          className={cn(
            'mb-3 flex size-10 items-center justify-center rounded-xl border',
            variant === 'danger'
              ? 'border-danger/20 bg-danger-soft text-danger'
              : variant === 'warning'
                ? 'border-warning/20 bg-warning-soft text-warning'
                : 'border-primary/20 bg-info-soft text-primary',
          )}
        >
          <AlertTriangle className="size-4" />
        </div>

        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="mt-1.5 max-w-sm leading-relaxed">
          {description}
        </DialogDescription>

        <div className="mt-5 flex w-full items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className="flex-1"
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={variant === 'danger' ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={isLoading}
            loading={isLoading}
            className="flex-1"
          >
            {isLoading ? <Loader2 className="size-4 animate-spin" /> : confirmText}
          </Button>
        </div>
      </DialogBody>
    </Dialog>
  );
}
