import React, { useState } from 'react';
import { addMonths, addYears, format } from 'date-fns';
import { Button, Dialog, DialogDescription, DialogTitle, Field, Input, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { CalBlock } from './calendar-logic';

export interface BlockOffDraft {
  start: Date;
  end: Date;
}

export type RepeatEvery = 'DAY' | 'WEEKDAY' | 'WEEK';

export interface BlockOffValues {
  start: Date;
  end: Date;
  reason: string;
  /** `until` is the last day, yyyy-MM-dd. */
  repeat?: { every: RepeatEvery; until: string };
}

interface BlockOffDialogProps {
  draft: BlockOffDraft | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (values: BlockOffValues) => void;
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

  const [every, setEvery] = useState<'' | RepeatEvery>('');
  const [until, setUntil] = useState(() => format(addMonths(draft.start, 3), 'yyyy-MM-dd'));

  const firstDay = format(draft.start, 'yyyy-MM-dd');
  const lastDay = format(addYears(draft.start, 1), 'yyyy-MM-dd');
  const start = withTime(draft.start, startTime);
  const end = withTime(draft.start, endTime);
  const badTime = !startTime || !endTime || end <= start;
  const badUntil = !!every && (!until || until < firstDay || until > lastDay);
  const invalid = badTime || badUntil;

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()} className="max-w-md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid)
            onSubmit({ start, end, reason: reason.trim(), ...(every ? { repeat: { every, until } } : {}) });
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
          <Field label="To" required error={badTime && startTime && endTime ? 'End must be after start' : undefined}>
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

        <div className="grid grid-cols-2 gap-3">
          <Field label="Repeat">
            <select
              value={every}
              onChange={(e) => setEvery(e.target.value as '' | RepeatEvery)}
              className={cn(fieldBase, 'h-9 cursor-pointer')}
            >
              <option value="">Does not repeat</option>
              <option value="DAY">Every day</option>
              <option value="WEEKDAY">Monday to Friday</option>
              <option value="WEEK">Every {format(draft.start, 'EEEE')}</option>
            </select>
          </Field>
          {every && (
            <Field label="Until" required error={badUntil ? 'Choose a day within a year' : undefined}>
              <Input
                type="date"
                value={until}
                min={firstDay}
                max={lastDay}
                onChange={(e) => setUntil(e.target.value)}
              />
            </Field>
          )}
        </div>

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

/** What a blocked time is, and how to free it again. */
export function BlockDetailsDialog({
  block,
  title,
  canRemove,
  busy,
  onClose,
  onRemove,
}: {
  block: CalBlock | null;
  title: string;
  canRemove: boolean;
  busy: boolean;
  onClose: () => void;
  onRemove: (andLater: boolean) => void;
}) {
  if (!block) return null;
  const sameDay = format(block.start, 'yyyy-MM-dd') === format(block.end - 1, 'yyyy-MM-dd');
  const when = sameDay
    ? `${format(block.start, 'EEEE, MMM d')}, ${format(block.start, 'h:mm a')} to ${format(block.end, 'h:mm a')}`
    : `${format(block.start, 'EEE, MMM d, h:mm a')} to ${format(block.end, 'EEE, MMM d, h:mm a')}`;
  const why = block.fromGoogle
    ? 'This busy time comes from Google Calendar. Change it there.'
    : canRemove
      ? 'Nothing can be booked in this time.'
      : 'Nothing can be booked in this time. An owner or admin can remove it.';
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} className="max-w-md">
      <div className="space-y-4">
        <div className="space-y-1">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {when}
            {block.repeats && '. Repeats.'}
          </DialogDescription>
        </div>
        <p className="text-sm text-on-surface-variant">{why}</p>
        <div className="flex flex-wrap justify-end gap-2 pt-1 [&>button]:flex-1 sm:[&>button]:flex-none">
          <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={busy}>
            Close
          </Button>
          {canRemove && !block.fromGoogle && (
            <>
              {block.repeats && (
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onRemove(true)}>
                  Remove this and later
                </Button>
              )}
              <Button type="button" size="sm" variant="destructive" loading={busy} onClick={() => onRemove(false)}>
                {block.repeats ? 'Remove this one' : 'Remove'}
              </Button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
