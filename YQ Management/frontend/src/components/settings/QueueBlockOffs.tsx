import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { Clock, Trash2, Plus, AlertTriangle } from 'lucide-react';
import { PremiumFeatureGate } from '../PremiumFeatureGate';
import { useBranchZone } from '@/hooks/useBranchZone';
import { formatBranchDate, formatBranchTime, branchInstant } from '@/lib/branch-time';
import {
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';

/** `yyyy-MM-ddTHH:mm` from a datetime-local input. */
const splitLocal = (value: string) => value.split('T') as [string, string];

export function QueueBlockOffs({ queueId, locationId }: { queueId: string; locationId: string }) {
  const queryClient = useQueryClient();
  const timezone = useBranchZone(locationId);
  const branchStamp = (value: string) =>
    `${formatBranchDate(value, timezone)}, ${formatBranchTime(value, timezone)}`;
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [reason, setReason] = useState('');

  const { data: blockOffs = [], isLoading } = useQuery({
    queryKey: ['block-offs', queueId],
    queryFn: () => fetchApi(`/block-offs?queueId=${queueId}`),
  });

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/block-offs', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['block-offs', queueId] });
      toast.success('Block-off created successfully');
      setStartTime('');
      setEndTime('');
      setReason('');
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to create block-off'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/block-offs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['block-offs', queueId] });
      toast.success('Block-off removed');
    },
    onError: () => toast.error('Failed to remove block-off'),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTime || !endTime) return;
    createMutation.mutate({
      queueId,
      locationId,
      startTime: branchInstant(...splitLocal(startTime), timezone).toISOString(),
      endTime: branchInstant(...splitLocal(endTime), timezone).toISOString(),
      reason,
    });
  };

  return (
    <PremiumFeatureGate
      featureKey="customBranding"
      featureName="Queue Block-Offs"
      description="Block off specific times (like lunch breaks or emergencies) to prevent new customers from joining the queue."
    >
      <SectionCard className="mt-6">
        <SectionCardHeader
          icon={<Clock strokeWidth={1.75} />}
          title="Queue Block-Offs & Breaks"
          description="Schedule downtime or lunch breaks so walk-ins pause during unavailable windows."
        />

        <SectionCardBody className="space-y-5">
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface-container-low/50 p-4 md:grid-cols-4 md:items-end"
          >
            <Field label="Start Time" required>
              <Input
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </Field>
            <Field label="End Time" required>
              <Input
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </Field>
            <Field label="Reason">
              <Input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Lunch Break"
              />
            </Field>
            <Button type="submit" block loading={createMutation.isPending}>
              <Plus className="size-4" />
              Add Break
            </Button>
          </form>

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-outline">
              Active & Upcoming Blocks
            </h4>
            {isLoading ? (
              <div className="flex justify-center py-6">
                <Spinner />
              </div>
            ) : blockOffs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
                <EmptyState
                  icon={<Clock />}
                  title="No blocked times scheduled"
                  description="Add a break window above to pause walk-in ticket issuance during closed hours."
                />
              </div>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                {blockOffs.map((b: AnyFixMe) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-medium text-on-surface">
                        <AlertTriangle className="size-4 shrink-0 text-warning" strokeWidth={1.75} />
                        <span className="truncate">{b.reason || 'Blocked Time'}</span>
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-on-surface-variant">
                        {branchStamp(b.startTime)} – {branchStamp(b.endTime)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => deleteMutation.mutate(b.id)}
                      disabled={deleteMutation.isPending}
                      aria-label="Remove block-off"
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCardBody>
      </SectionCard>
    </PremiumFeatureGate>
  );
}
