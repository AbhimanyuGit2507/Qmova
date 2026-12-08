import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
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
  Field,
  fieldBase,
} from '../ui';

interface SelectServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  onSelect: (url: string) => void;
  baseUrl: string;
  portalUrl: string;
  isCustomDomain: boolean;
  onCopy?: (url: string) => void;
}

export function SelectServiceModal({
  isOpen,
  onClose,
  tenantId,
  onSelect,
  baseUrl,
  portalUrl,
  isCustomDomain,
  onCopy,
}: SelectServiceModalProps) {
  const [services, setServices] = useState<AnyFixMe[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedQueueId, setSelectedQueueId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isOpen && tenantId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoading(true);
      fetchApi('/service')
        .then((data) => {
          setServices(Array.isArray(data) ? data : []);
          setIsLoading(false);
        })
        .catch((err) => {
          console.error('Failed to load services', err);
          setIsLoading(false);
        });
    }
  }, [isOpen, tenantId]);

  const selectedService = services.find((s) => s.id === selectedServiceId);
  const queues = selectedService?.queues || [];

  const handleGenerate = () => {
    const base = isCustomDomain ? `${portalUrl}/tv/${tenantId}` : `${baseUrl}/tv/${tenantId}`;
    const params = new URLSearchParams();
    if (selectedServiceId) params.append('serviceId', selectedServiceId);
    if (selectedQueueId) {
      params.append('queueId', selectedQueueId);
      const q = queues.find((item: AnyFixMe) => item.id === selectedQueueId);
      if (q && q.locationId) {
        params.append('locationId', q.locationId);
      }
    }
    return params.toString() ? `${base}?${params.toString()}` : base;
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
        <DialogTitle>TV Lobby Display</DialogTitle>
        <DialogDescription>
          Display all active tickets or scope the lobby monitor to a specific service or queue.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <Field
              label="Select Service (Optional)"
              hint="Choose whether to display all active tickets or restrict to a single service."
            >
              <select
                value={selectedServiceId}
                onChange={(e) => {
                  setSelectedServiceId(e.target.value);
                  setSelectedQueueId('');
                }}
                className={cn(fieldBase, 'h-9 cursor-pointer')}
              >
                <option value="">All Services (Global Display)</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>

            {selectedServiceId && queues.length > 0 && (
              <Field label="Select Queue (Optional)">
                <select
                  value={selectedQueueId}
                  onChange={(e) => setSelectedQueueId(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">All Queues in Service</option>
                  {queues.map((q: AnyFixMe) => (
                    <option key={q.id} value={q.id}>
                      {q.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {onCopy && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => onCopy(handleGenerate())}
            disabled={isLoading}
          >
            Copy Link
          </Button>
        )}
        <Button
          type="button"
          onClick={() => onSelect(handleGenerate())}
          disabled={isLoading}
        >
          Open TV Display
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
