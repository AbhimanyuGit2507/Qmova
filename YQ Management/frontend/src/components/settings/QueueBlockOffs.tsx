import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { useBranchZone } from '@/hooks/useBranchZone';
import { branchInstant, formatBranchDate, formatBranchTime, toBranchWall } from '@/lib/branch-time';
import { Button, Field, Input, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';

const pad = (n: number) => String(n).padStart(2, '0');
/** What a date and a time field want, on the branch's clock. */
const fieldsOf = (at: number, zone?: string) => {
  const d = toBranchWall(at, zone);
  return {
    day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
};

/** Times when nobody can join this line by themselves. */
export function QueueBlockOffs({ queueId, locationId }: { queueId: string; locationId: string }) {
  const queryClient = useQueryClient();
  const zone = useBranchZone(locationId);
  const [openedAt] = useState(() => Date.now());
  const [form, setForm] = useState<{ day?: string; from?: string; to?: string; reason: string }>({ reason: '' });
  const now = fieldsOf(openedAt, zone);
  const day = form.day ?? now.day;
  const from = form.from ?? now.time;
  const to = form.to ?? fieldsOf(openedAt + 30 * 60_000, zone).time;

  const { data: breaks } = useQuery<AnyFixMe[]>({
    queryKey: ['block-offs', queueId],
    queryFn: async () =>
      ((await fetchApi(`/block-offs?queueId=${queueId}`)) ?? []).filter(
        (b: AnyFixMe) => new Date(b.endTime).getTime() > Date.now(),
      ),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['block-offs', queueId] });
  const failed = (err: unknown) =>
    toast.error(err instanceof Error && err.message ? err.message : 'That did not work. Please try again.');

  const add = useMutation({
    mutationFn: () =>
      fetchApi('/block-offs', {
        method: 'POST',
        body: JSON.stringify({
          queueId,
          locationId,
          startTime: branchInstant(day, from, zone).toISOString(),
          endTime: branchInstant(day, to, zone).toISOString(),
          reason: form.reason.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      refresh();
      setForm({ reason: '' });
      toast.success('Break added');
    },
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => fetchApi(`/block-offs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh();
      toast.success('Break removed');
    },
    onError: failed,
  });

  const wrongOrder = Boolean(day && from && to) && to <= from;

  return (
    <SectionCard>
      <SectionCardHeader
        title="Breaks"
        description="Customers cannot join this line during a break. They see when it is over. For a break every day, leave a gap in your opening hours. To stop bookings too, block the time in the calendar."
      />
      <SectionCardBody className="space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wrongOrder) add.mutate();
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_1fr_auto] lg:items-start"
        >
          <Field label="Day">
            <Input
              type="date"
              required
              min={now.day}
              value={day}
              onChange={(e) => setForm({ ...form, day: e.target.value })}
            />
          </Field>
          <Field label="From">
            <Input type="time" required value={from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
          </Field>
          <Field label="Until" error={wrongOrder ? 'This has to be later.' : undefined}>
            <Input type="time" required value={to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
          </Field>
          <Field label="What for (only your team sees this)">
            <Input
              value={form.reason}
              maxLength={120}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Lunch"
            />
          </Field>
          <Button type="submit" className="lg:mt-6" loading={add.isPending} disabled={wrongOrder}>
            Add break
          </Button>
        </form>

        {breaks && breaks.length > 0 && (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {breaks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <p className="min-w-0 text-sm text-on-surface">
                  <span className="font-medium tabular-nums">
                    {formatBranchDate(b.startTime, zone)}, {formatBranchTime(b.startTime, zone)} to{' '}
                    {formatBranchTime(b.endTime, zone)}
                  </span>
                  {b.reason && <span className="text-on-surface-variant"> {b.reason}</span>}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove.mutate(b.id)}
                  disabled={remove.isPending}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCardBody>
    </SectionCard>
  );
}
