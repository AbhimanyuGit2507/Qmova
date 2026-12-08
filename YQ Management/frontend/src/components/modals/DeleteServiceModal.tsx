import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AuthStorage, fetchApi, getBackendUrl } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Notice,
  fieldBase,
} from '../ui';

interface DeleteServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  service: AnyFixMe;
  services: AnyFixMe[];
}

export function DeleteServiceModal({
  isOpen,
  onClose,
  service,
  services,
}: DeleteServiceModalProps) {
  const queryClient = useQueryClient();
  const [strategy, setStrategy] = useState<'reassign' | 'delete_all'>('reassign');
  const [reassignToId, setReassignToId] = useState<string>('');
  const [keepHistory, setKeepHistory] = useState<boolean>(true);
  const [confirmInput, setConfirmInput] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [hasExported, setHasExported] = useState<boolean>(false);

  const availableServices = services.filter((s) => s.id !== service?.id);

  const { data: impact, isLoading: isImpactLoading } = useQuery({
    queryKey: ['service-deletion-impact', service?.id],
    queryFn: async () => {
      if (!service?.id) return null;
      return fetchApi(`/service/${service.id}/deletion-impact`);
    },
    enabled: isOpen && !!service?.id,
  });

  const handleDownloadBackup = async () => {
    if (!service?.id) return;
    setIsExporting(true);
    try {
      const token = AuthStorage.get();
      const directRes = await fetch(`${getBackendUrl()}/service/${service.id}/export`, {
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!directRes.ok) {
        throw new Error('Failed to generate export archive');
      }

      const blob = await directRes.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `service-backup-${service.name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')}-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      setHasExported(true);
      toast.success('Service backup archive (.ZIP) downloaded successfully!');
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to download service backup');
    } finally {
      setIsExporting(false);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async () => {
      let url = `/service/${service.id}?strategy=${strategy}`;
      if (strategy === 'reassign' && reassignToId) {
        url += `&reassignToId=${reassignToId}`;
      } else if (strategy === 'delete_all') {
        url += `&keepHistory=${keepHistory}`;
      }
      return fetchApi(url, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      toast.success('Service deleted successfully');
      onClose();
    },
    onError: (err: AnyFixMe) => {
      toast.error(err.message || 'Failed to delete service');
    },
  });

  if (!service) return null;

  const isDeleteConfirmed =
    strategy === 'reassign'
      ? Boolean(reassignToId)
      : confirmInput.trim().toUpperCase() === 'DELETE';

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !deleteMutation.isPending) onClose();
      }}
      size="lg"
      flush
    >
      <DialogHeader onClose={deleteMutation.isPending ? undefined : onClose}>
        <div className="flex items-center gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-danger/20 bg-danger-soft text-danger">
            <AlertTriangle className="size-5" />
          </div>
          <div>
            <DialogTitle>Delete Service: {service.name}</DialogTitle>
            <DialogDescription>
              Review dependencies, export backup data, and choose how to handle queues and
              workflows.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {isImpactLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-container-low p-4 text-xs text-on-surface-variant">
            <Loader2 className="size-4 animate-spin text-primary" />
            Calculating dependency impact...
          </div>
        ) : impact ? (
          <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4">
            <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
              <span>Dependency Impact</span>
              <span>{service.location?.name || 'Assigned Location'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-lg font-bold tabular-nums text-on-surface">
                  {impact.exclusiveQueuesCount}
                </p>
                <p className="text-[11px] text-on-surface-variant">Dedicated Queues</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-lg font-bold tabular-nums text-on-surface">
                  {impact.sharedQueuesCount}
                </p>
                <p className="text-[11px] text-on-surface-variant">Shared Queues</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-lg font-bold tabular-nums text-warning">
                  {impact.activeVisitsCount}
                </p>
                <p className="text-[11px] text-on-surface-variant">Active Visits</p>
              </div>
              <div className="rounded-lg border border-border bg-card p-2.5">
                <p className="font-mono text-lg font-bold tabular-nums text-on-surface">
                  {impact.appointmentsCount}
                </p>
                <p className="text-[11px] text-on-surface-variant">Appointments</p>
              </div>
            </div>
            <p className="text-xs text-on-surface-variant">
              {impact.exclusiveQueuesCount > 0
                ? `${impact.exclusiveQueuesCount} queue(s) only belong to this service and will be deleted with it.`
                : 'No exclusive queues will be lost.'}
              {impact.sharedQueuesCount > 0 &&
                ` ${impact.sharedQueuesCount} shared queue(s) will be unlinked safely.`}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-primary/20 bg-info-soft/40 p-4 sm:flex-row sm:items-center">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Download className="size-4 text-primary" />
              Save Data: Export Complete Service Backup
            </p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Downloads a .ZIP containing service settings, queues, visits, and appointments in CSV
              and JSON formats.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadBackup}
            disabled={isExporting}
            loading={isExporting}
          >
            {isExporting ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Generating ZIP...
              </>
            ) : hasExported ? (
              <>
                <CheckCircle2 className="size-3.5 text-success" />
                Downloaded ZIP
              </>
            ) : (
              <>
                <Download className="size-3.5" />
                Download Backup
              </>
            )}
          </Button>
        </div>

        <div className="space-y-3">
          <label
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
              strategy === 'reassign'
                ? 'border-primary bg-info-soft/40'
                : 'border-border bg-surface-container-low',
            )}
          >
            <input
              type="radio"
              name="strategy"
              value="reassign"
              checked={strategy === 'reassign'}
              onChange={() => setStrategy('reassign')}
              className="mt-1 accent-primary"
            />
            <div className="flex-1">
              <p className="text-sm font-semibold text-on-surface">Reassign Queues &amp; Workflows</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Keep linked queues and workflows, moving them onto another service.
              </p>
              {strategy === 'reassign' && (
                <div className="mt-3">
                  <select
                    value={reassignToId}
                    onChange={(e) => setReassignToId(e.target.value)}
                    className={cn(fieldBase, 'h-9 cursor-pointer')}
                  >
                    <option value="" disabled>
                      Select target service...
                    </option>
                    {availableServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </label>

          <label
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
              strategy === 'delete_all'
                ? 'border-danger bg-danger-soft/50'
                : 'border-border bg-surface-container-low',
            )}
          >
            <input
              type="radio"
              name="strategy"
              value="delete_all"
              checked={strategy === 'delete_all'}
              onChange={() => setStrategy('delete_all')}
              className="mt-1 accent-danger"
            />
            <div className="flex-1">
              <p className="text-sm font-semibold text-danger">Retire or Purge Service</p>
              <p className="mt-0.5 text-xs text-danger">
                Remove this service from live booking and dedicated queues. Choose whether to
                preserve historical analytics or purge records.
              </p>

              {strategy === 'delete_all' && (
                <div className="mt-3 space-y-3 border-t border-danger/20 pt-3">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={keepHistory}
                      onChange={(e) => setKeepHistory(e.target.checked)}
                      className="mt-0.5 rounded border-input accent-primary"
                    />
                    <div>
                      <span className="text-xs font-semibold text-on-surface">
                        Archive in-place (Recommended)
                      </span>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        Preserves historical visits and appointments for analytics &amp; accounting
                        while hiding it from booking portals.
                      </p>
                    </div>
                  </label>

                  {!keepHistory && (
                    <Notice tone="danger" icon={<AlertTriangle />} className="text-xs">
                      <strong>Permanent Hard Delete:</strong> Historical visits, customer records,
                      and appointments linked to this service will be permanently deleted.
                    </Notice>
                  )}

                  <div className="pt-1">
                    <label className="mb-1.5 block text-xs font-medium text-danger">
                      Type <span className="font-bold underline">DELETE</span> below to confirm{' '}
                      {keepHistory ? 'archiving' : 'permanent deletion'}:
                    </label>
                    <Input
                      type="text"
                      value={confirmInput}
                      onChange={(e) => setConfirmInput(e.target.value)}
                      placeholder="DELETE"
                      className="font-mono text-xs font-bold uppercase"
                    />
                  </div>
                </div>
              )}
            </div>
          </label>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={deleteMutation.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant={strategy === 'delete_all' ? 'destructive' : 'default'}
          onClick={() => deleteMutation.mutate()}
          disabled={deleteMutation.isPending || !isDeleteConfirmed}
          loading={deleteMutation.isPending}
        >
          {deleteMutation.isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Processing...
            </>
          ) : strategy === 'delete_all' ? (
            keepHistory ? (
              'Archive Service'
            ) : (
              'Permanently Delete Service & Data'
            )
          ) : (
            'Reassign & Delete'
          )}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
