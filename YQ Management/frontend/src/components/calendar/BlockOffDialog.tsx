import React, { useState } from 'react';
import { format } from 'date-fns';
import { Button, Dialog, DialogDescription, DialogTitle, Field, Input, Select, SelectItem } from '@/components/ui';

export interface BlockOffDraft {
  start: Date;
  end: Date;
}

interface BlockOffDialogProps {
  draft: BlockOffDraft | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (values: { start: Date; end: Date; reason: string }) => void;
}

function toTimeValue(d: Date) {
  return format(d, 'HH:mm');
}

function withTime(base: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

/** Small dialog to confirm a block-off drawn on the empty grid. */
export function BlockOffDialog({ draft, ...rest }: BlockOffDialogProps) {
  if (!draft) return null;
  return <BlockOffForm key={`${draft.start.getTime()}-${draft.end.getTime()}`} draft={draft} {...rest} />;
}

function BlockOffForm({ draft, submitting, onCancel, onSubmit }: Omit<BlockOffDialogProps, 'draft'> & { draft: BlockOffDraft }) {
  const [reason, setReason] = useState('');
  const [startTime, setStartTime] = useState(() => toTimeValue(draft.start));
  const [endTime, setEndTime] = useState(() => toTimeValue(draft.end));

  const start = withTime(draft.start, startTime);
  const end = withTime(draft.start, endTime);
  const invalid = !startTime || !endTime || end <= start;

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()} className="max-w-md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) onSubmit({ start, end, reason: reason.trim() });
        }}
      >
        <div className="space-y-1">
          <DialogTitle>Block off time</DialogTitle>
          <DialogDescription>
            {format(draft.start, 'EEEE, MMM d')}. Nothing can be booked in this window, for the whole location.
          </DialogDescription>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="From" required>
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="To" required error={invalid && startTime && endTime ? 'End must be after start' : undefined}>
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        </div>

        <Field label="Reason">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Lunch break, maintenance, time off"
            maxLength={120}
          />
        </Field>

        <Field label="Repeat">
          <Select value="none" onValueChange={() => undefined}>
            <SelectItem value="none">Does not repeat</SelectItem>
          </Select>
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} disabled={invalid}>
            Block off
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
