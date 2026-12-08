import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Link as LinkIcon, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { ConfirmModal } from './ConfirmModal';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Notice,
  fieldBase,
} from '../ui';

interface QueueMigrationModalProps {
  unlinkedQueues: AnyFixMe[];
  services: AnyFixMe[];
  onComplete: () => void;
  tenantId?: string;
  onCreateService?: () => void;
}

export function QueueMigrationModal({
  unlinkedQueues,
  services,
  onComplete,
  onCreateService,
}: QueueMigrationModalProps) {
  const queryClient = useQueryClient();
  const [selectedServiceMap, setSelectedServiceMap] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingQueueId, setDeletingQueueId] = useState<string | null>(null);
  const [isPurgingAll, setIsPurgingAll] = useState(false);
  const [queueToDelete, setQueueToDelete] = useState<{ id: string; name: string } | null>(null);
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);

  const updateQueueMutation = useMutation({
    mutationFn: async ({ queueId, serviceId }: { queueId: string; serviceId: string }) =>
      fetchApi(`/queue/${queueId}`, {
        method: 'PATCH',
        body: JSON.stringify({ serviceIds: [serviceId] }),
      }),
  });

  const confirmDeleteSingleQueue = async () => {
    if (!queueToDelete) return;
    const { id: queueId, name: queueName } = queueToDelete;
    setDeletingQueueId(queueId);
    try {
      await fetchApi(`/queue/${queueId}`, { method: 'DELETE' });
      toast.success(`Queue "${queueName}" deleted`);
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });

      if (unlinkedQueues.length <= 1) {
        onComplete();
      }
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to delete queue');
    } finally {
      setDeletingQueueId(null);
      setQueueToDelete(null);
    }
  };

  const confirmPurgeAll = async () => {
    setIsPurgingAll(true);
    try {
      const res = await fetchApi('/queue/unlinked/purge', { method: 'DELETE' });
      toast.success(
        `Successfully purged ${res.deletedCount || unlinkedQueues.length} orphaned queues.`,
      );
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      setShowPurgeConfirm(false);
      onComplete();
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to purge orphaned queues');
    } finally {
      setIsPurgingAll(false);
    }
  };

  const handleSave = async () => {
    const missing = unlinkedQueues.some((q) => !selectedServiceMap[q.id]);
    if (missing) {
      toast.error('Please select a service for all queues, or delete the ones you do not need.');
      return;
    }

    setIsSubmitting(true);
    try {
      await Promise.all(
        unlinkedQueues.map((q) =>
          updateQueueMutation.mutateAsync({ queueId: q.id, serviceId: selectedServiceMap[q.id] }),
        ),
      );
      toast.success('Queues successfully linked!');
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      onComplete();
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to update queues');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) onComplete();
        }}
        size="md"
        flush
      >
        <DialogHeader onClose={onComplete}>
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
              <AlertCircle className="size-4" />
            </div>
            <div>
              <DialogTitle>Action Required: Link Queues</DialogTitle>
              <DialogDescription>
                Assign your {unlinkedQueues.length} unlinked{' '}
                {unlinkedQueues.length === 1 ? 'queue' : 'queues'} to a service or remove unused
                ones.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {services.length === 0 ? (
            <div className="space-y-4">
              <Notice tone="warning" title="No Active Services Found" className="text-xs">
                These {unlinkedQueues.length} queues remain from deleted services or locations. Purge
                them now or create a service first.
              </Notice>

              <div className="space-y-2">
                <p className="text-xs font-medium text-on-surface-variant">Orphaned Queues</p>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {unlinkedQueues.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low p-3"
                    >
                      <span className="text-sm font-medium text-on-surface">{q.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setQueueToDelete({ id: q.id, name: q.name })}
                        disabled={deletingQueueId === q.id}
                        title="Delete queue"
                        className="text-on-surface-variant hover:text-danger"
                      >
                        {deletingQueueId === q.id ? (
                          <Loader2 className="size-4 animate-spin text-danger" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            unlinkedQueues.map((q) => (
              <div
                key={q.id}
                className="space-y-2.5 rounded-xl border border-border bg-surface-container-low p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-on-surface-variant">Queue</p>
                    <p className="text-sm font-semibold text-on-surface">{q.name}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setQueueToDelete({ id: q.id, name: q.name })}
                    disabled={deletingQueueId === q.id}
                    title="Delete this queue"
                    className="text-on-surface-variant hover:text-danger"
                  >
                    {deletingQueueId === q.id ? (
                      <Loader2 className="size-4 animate-spin text-danger" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <LinkIcon className="size-4 shrink-0 text-on-surface-variant" />
                  <select
                    className={cn(fieldBase, 'h-9 flex-1 cursor-pointer')}
                    value={selectedServiceMap[q.id] || ''}
                    onChange={(e) =>
                      setSelectedServiceMap({ ...selectedServiceMap, [q.id]: e.target.value })
                    }
                  >
                    <option value="" disabled>
                      Select a Service...
                    </option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))
          )}
        </DialogBody>

        <DialogFooter className="flex-wrap justify-between">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="destructive-soft"
              size="sm"
              onClick={() => setShowPurgeConfirm(true)}
              disabled={isPurgingAll}
              loading={isPurgingAll}
            >
              {isPurgingAll ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Purge All
            </Button>
            {onCreateService && (
              <Button type="button" variant="outline" size="sm" onClick={onCreateService}>
                <Plus className="size-3.5" /> Create Service
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onComplete}>
              {services.length === 0 ? 'Dismiss' : 'Later'}
            </Button>
            {services.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={handleSave}
                disabled={isSubmitting || unlinkedQueues.some((q) => !selectedServiceMap[q.id])}
                loading={isSubmitting}
              >
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Save &amp; Continue
              </Button>
            )}
          </div>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={!!queueToDelete}
        onClose={() => setQueueToDelete(null)}
        onConfirm={confirmDeleteSingleQueue}
        title="Delete Queue"
        description={`Are you sure you want to permanently delete the queue "${queueToDelete?.name}"?`}
        confirmText="Delete Queue"
        variant="danger"
        isLoading={!!deletingQueueId}
      />

      <ConfirmModal
        isOpen={showPurgeConfirm}
        onClose={() => setShowPurgeConfirm(false)}
        onConfirm={confirmPurgeAll}
        title="Purge All Orphaned Queues"
        description={`Are you sure you want to delete all ${unlinkedQueues.length} orphaned queues? This action cannot be undone.`}
        confirmText="Purge All Queues"
        variant="danger"
        isLoading={isPurgingAll}
      />
    </>
  );
}
