import { useState } from 'react';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, Field, Input } from '@/components/ui';
import type { TabProps } from './SeatingEditor';
import { wordsOf } from './types';

/** The same event again: next year, or for the next couple in the same hall. */
export function CopyDialog({ list, send, busy, onClose, onMade }: TabProps & { onClose: () => void; onMade: (id: string) => void }) {
  const w = wordsOf(list);
  const [form, setForm] = useState({ title: '', eventDate: '', guests: false });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Copy {list.title}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send('/copy', 'POST', { ...form, eventDate: form.eventDate || null })
            .then((made: { id: string }) => {
              onClose();
              onMade(made.id);
            })
            .catch(() => {});
        }}
      >
        <DialogBody className="space-y-4">
          <p className="text-sm text-on-surface-variant">The {w.spots}, the look and the settings are copied. The new list gets its own code, so print a new banner.</p>
          <Field label="New name" required>
            <Input required autoFocus maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={w.titleExample} />
          </Field>
          <Field label="Day">
            <Input type="date" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-on-surface">
            <input type="checkbox" className="size-4 accent-primary" checked={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.checked })} />
            Also copy the {w.people}, without their answers
          </label>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Make the copy
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
