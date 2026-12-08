import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

interface LinkServicesModalProps {
  isOpen: boolean;
  onClose: () => void;
  queue: AnyFixMe;
}

export function LinkServicesModal({ isOpen, onClose, queue }: LinkServicesModalProps) {
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (queue && queue.services) {
      setSelectedServiceIds(queue.services.map((s: AnyFixMe) => s.id));
    }
  }, [queue, isOpen]);

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const saveMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/queue/${queue.id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      toast.success('Services linked to queue');
      onClose();
    },
    onError: () => toast.error('Error linking services'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedServiceIds.length === 0) {
      toast.error('Please select at least one service');
      return;
    }
    saveMutation.mutate({ serviceIds: selectedServiceIds });
  };

  const handleToggle = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      flush
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>Link Services to Queue</DialogTitle>
        <DialogDescription>
          Queue <strong className="text-on-surface">{queue?.name}</strong> needs at least one
          linked service to operate.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DialogBody className="space-y-3">
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-surface-container-low p-2.5">
            {services.length === 0 ? (
              <p className="p-4 text-center text-xs text-on-surface-variant">
                No services found. Create a service first.
              </p>
            ) : (
              services.map((service: AnyFixMe) => {
                const selected = selectedServiceIds.includes(service.id);
                return (
                  <label
                    key={service.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                      selected
                        ? 'border-primary/30 bg-info-soft/40'
                        : 'border-transparent hover:bg-surface-container',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => handleToggle(service.id)}
                      className="sr-only"
                    />
                    <div
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
                        selected
                          ? 'border-primary bg-primary text-white'
                          : 'border-outline-variant bg-surface-container-lowest',
                      )}
                    >
                      {selected && <Check strokeWidth={2.5} className="size-3" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-on-surface">
                        {service.name}
                      </span>
                      {service.description && (
                        <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
                          {service.description}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saveMutation.isPending || selectedServiceIds.length === 0}
            loading={saveMutation.isPending}
          >
            {saveMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            Link Services
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
