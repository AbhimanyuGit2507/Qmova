import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Layers,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AuthStorage, fetchApi, getBackendUrl } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Notice,
} from '../ui';

interface DeleteLocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  location: AnyFixMe;
}

export function DeleteLocationModal({ isOpen, onClose, location }: DeleteLocationModalProps) {
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');
  const [deleteQueues, setDeleteQueues] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [hasDownloadedBackup, setHasDownloadedBackup] = useState(false);

  const { data: impact, isLoading: isImpactLoading } = useQuery({
    queryKey: ['location-deletion-impact', location?.id],
    queryFn: () => fetchApi(`/location/${location.id}/deletion-impact`),
    enabled: isOpen && !!location?.id,
  });

  const deleteMutation = useMutation({
    mutationFn: async () =>
      fetchApi(`/location/${location.id}?deleteQueues=${deleteQueues}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success(`Location "${location.name}" and associated records deleted`);
      onClose();
    },
    onError: (err: AnyFixMe) => {
      toast.error(err.message || 'Failed to delete location');
    },
  });

  const handleDownloadBackup = async () => {
    if (!location?.id) return;
    setIsExporting(true);
    try {
      const token = AuthStorage.get();
      const res = await fetch(`${getBackendUrl()}/location/${location.id}/export`, {
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        throw new Error('Failed to generate export archive');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = location.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      a.download = `location_${safeName}_backup_${new Date().toISOString().split('T')[0]}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setHasDownloadedBackup(true);
      toast.success('Complete data backup downloaded (.ZIP)');
    } catch (err: AnyFixMe) {
      toast.error(err.message || 'Failed to download backup');
    } finally {
      setIsExporting(false);
    }
  };

  if (!location) return null;

  const isConfirmed = confirmText.trim().toUpperCase() === 'DELETE';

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
        <div className="flex items-start gap-3.5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-danger/20 bg-danger-soft text-danger">
            <AlertTriangle className="size-5" />
          </div>
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2">
              <Badge tone="danger" size="sm">
                Destructive Action
              </Badge>
            </div>
            <DialogTitle className="truncate">Delete Location: {location.name}</DialogTitle>
            <DialogDescription className="mt-0.5">
              Permanently removes this location&apos;s configuration. Review impact and export a
              backup below first.
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-5">
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
            <Layers className="size-3.5" /> Deletion Impact Breakdown
          </h3>

          {isImpactLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-container-low p-6 text-xs text-on-surface-variant">
              <Loader2 className="size-4 animate-spin text-primary" /> Calculating affected
              resources...
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="flex flex-col rounded-xl border border-border bg-surface-container-low p-3">
                <span className="text-[11px] font-medium text-on-surface-variant">Services</span>
                <span className="mt-0.5 font-mono text-lg font-bold tabular-nums text-on-surface">
                  {impact?.counts?.services || 0}
                </span>
                <span className="mt-auto pt-1 text-[10px] text-on-surface-variant">
                  Will be deleted
                </span>
              </div>

              <div className="flex flex-col rounded-xl border border-border bg-surface-container-low p-3">
                <span className="text-[11px] font-medium text-on-surface-variant">Queues</span>
                <span className="mt-0.5 font-mono text-lg font-bold tabular-nums text-on-surface">
                  {impact?.counts?.queues || 0}
                </span>
                <span className="mt-auto pt-1 text-[10px] text-on-surface-variant">
                  {impact?.counts?.exclusiveQueues || 0} dedicated
                </span>
              </div>

              <div className="flex flex-col rounded-xl border border-border bg-surface-container-low p-3">
                <span className="text-[11px] font-medium text-on-surface-variant">
                  Active Visits
                </span>
                <span
                  className={cn(
                    'mt-0.5 font-mono text-lg font-bold tabular-nums',
                    (impact?.counts?.activeVisits || 0) > 0 ? 'text-warning' : 'text-on-surface',
                  )}
                >
                  {impact?.counts?.activeVisits || 0}
                </span>
                <span className="mt-auto pt-1 text-[10px] text-on-surface-variant">In progress</span>
              </div>

              <div className="flex flex-col rounded-xl border border-border bg-surface-container-low p-3">
                <span className="text-[11px] font-medium text-on-surface-variant">
                  Total Records
                </span>
                <span className="mt-0.5 font-mono text-lg font-bold tabular-nums text-on-surface">
                  {(impact?.counts?.totalVisits || 0) + (impact?.counts?.totalAppointments || 0)}
                </span>
                <span className="mt-auto pt-1 text-[10px] text-on-surface-variant">
                  Visits &amp; bookings
                </span>
              </div>
            </div>
          )}

          {((impact?.counts?.services || 0) > 0 || (impact?.counts?.queues || 0) > 0) && (
            <Notice tone="warning" icon={<AlertCircle />} className="text-xs">
              <p className="font-semibold">
                This location has {impact?.counts?.services} services and {impact?.counts?.queues}{' '}
                linked queues.
              </p>
              {impact?.services && impact.services.length > 0 && (
                <p className="mt-0.5 text-[11px]">
                  Services: {impact.services.map((s: AnyFixMe) => s.name).join(', ')}
                </p>
              )}
            </Notice>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-info-soft/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                <Download className="size-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">
                  Export Complete Data Backup (.ZIP)
                </h4>
                <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                  Download visits, appointments, settings, and queue metrics as JSON &amp; CSV
                  before deleting.
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={handleDownloadBackup}
              disabled={isExporting}
              loading={isExporting}
            >
              {isExporting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Archiving...
                </>
              ) : hasDownloadedBackup ? (
                <>
                  <CheckCircle2 className="size-3.5" />
                  Downloaded
                </>
              ) : (
                <>
                  <Download className="size-3.5" />
                  Download Backup
                </>
              )}
            </Button>
          </div>

          {hasDownloadedBackup && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-success">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Backup downloaded to your computer. Records safely archived.</span>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface-container-low p-3.5">
          <input
            type="checkbox"
            checked={deleteQueues}
            onChange={(e) => setDeleteQueues(e.target.checked)}
            className="mt-0.5 size-4 rounded border-input accent-primary"
          />
          <div className="text-xs">
            <span className="block font-semibold text-on-surface">
              Cleanly delete queues dedicated to this location
            </span>
            <span className="mt-0.5 block text-on-surface-variant">
              Recommended. Removes dedicated desks so orphaned unlinked queues do not block
              navigation.
            </span>
          </div>
        </label>

        <div className="space-y-2 rounded-xl border border-danger/25 bg-danger-soft p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-danger">
            <Trash2 className="size-4 shrink-0" />
            <span>
              Type <strong>DELETE</strong> below to confirm permanent deletion:
            </span>
          </div>
          <Input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="font-mono text-xs font-bold uppercase"
          />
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
          variant="destructive"
          disabled={deleteMutation.isPending || !isConfirmed}
          loading={deleteMutation.isPending}
          onClick={() => deleteMutation.mutate()}
        >
          {deleteMutation.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Deleting Location...
            </>
          ) : (
            <>
              <Trash2 className="size-3.5" />
              Delete Location Permanently
            </>
          )}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
