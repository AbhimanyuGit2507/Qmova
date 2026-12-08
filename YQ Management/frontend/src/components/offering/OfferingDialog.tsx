import * as React from 'react';
import { X } from 'lucide-react';
import { Button, Dialog, DialogClose, DialogDescription, DialogTitle } from '@/components/ui';
import { OfferingEditor, type OfferingEditorProps } from './OfferingEditor';

export interface OfferingDialogProps
  extends Pick<
    OfferingEditorProps,
    'service' | 'serviceId' | 'locationId' | 'initialSection' | 'onSaved'
  > {
  isOpen: boolean;
  onClose: () => void;
}

/** The offering editor in a dialog. Closes after a successful save. */
export function OfferingDialog({ isOpen, onClose, onSaved, ...editorProps }: OfferingDialogProps) {
  const editing = Boolean(editorProps.service || editorProps.serviceId);
  const dirtyRef = React.useRef(false);

  const requestClose = (open: boolean) => {
    if (open) return;
    if (dirtyRef.current && !window.confirm('Discard your unsaved changes?')) return;
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={requestClose}
      aria-label={editing ? 'Edit offering' : 'New offering'}
      className="flex max-h-[92vh] max-w-3xl flex-col overflow-hidden p-0"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
        <div>
          <DialogTitle>{editing ? 'Edit offering' : 'New offering'}</DialogTitle>
          <DialogDescription className="mt-1.5">
            {editing ? 'Update what you offer.' : 'Start with the basics. Open Advanced settings for more control.'}
          </DialogDescription>
        </div>
        <DialogClose
          render={
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Close">
              <X className="size-4" aria-hidden />
            </Button>
          }
        />
      </div>
      {isOpen && (
        <OfferingEditor
          {...editorProps}
          variant="modal"
          onDirtyChange={(d) => {
            dirtyRef.current = d;
          }}
          onSaved={(saved, meta) => {
            dirtyRef.current = false;
            onSaved?.(saved, meta);
            onClose();
          }}
          onCancel={() => {
            dirtyRef.current = false;
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}
