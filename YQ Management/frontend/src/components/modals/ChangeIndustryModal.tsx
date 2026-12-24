import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { useBusinessTypes } from '@/lib/business-types';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Notice,
} from '../ui';
import { NativeSelect } from '@/components/journeys/parts';

interface ChangeIndustryModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  currentBusinessType: string;
  onSuccess?: () => void;
}

type ServiceChoice = 'KEEP' | 'ADD' | 'REPLACE';

/** Changes the words and the staff desk to fit another kind of business. */
export function ChangeIndustryModal({ isOpen, onClose, tenantId, currentBusinessType, onSuccess }: ChangeIndustryModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()} flush>
      {isOpen && (
        <ChangeForm
          onClose={onClose}
          tenantId={tenantId}
          currentBusinessType={currentBusinessType}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}

function ChangeForm({ onClose, tenantId, currentBusinessType, onSuccess }: Omit<ChangeIndustryModalProps, 'isOpen'>) {
  const queryClient = useQueryClient();
  const { industries, nameOf } = useBusinessTypes();
  const [type, setType] = useState('');
  const [services, setServices] = useState<ServiceChoice>('KEEP');
  const chosen = industries.flatMap((i) => i.subTypes).find((t) => t.key === type);

  const { data: impact } = useQuery({
    queryKey: ['tenant', tenantId, 'industry-migration-preview'],
    queryFn: () =>
      fetchApi(`/tenant/${tenantId}/industry-migration-preview`) as Promise<{
        services: { id: string; name: string }[];
        openVisits: number;
      }>,
    enabled: !!tenantId,
  });
  const current = impact?.services ?? [];
  const openVisits = impact?.openVisits ?? 0;
  const blocked = services === 'REPLACE' && openVisits > 0;

  const change = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${tenantId}/change-industry`, {
        method: 'POST',
        body: JSON.stringify({ businessType: type, services }),
      }),
    onSuccess: () => {
      for (const key of ['tenant', 'services', 'queues', 'service-flows']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast.success(`Your business type is now ${chosen?.name}.`);
      onSuccess?.();
      onClose();
    },
    onError: (e: AnyFixMe) => toast.error(e?.message || 'Could not change the business type'),
  });

  const starter = chosen?.services[0]?.name;
  const choices: { value: ServiceChoice; label: string; hint: string }[] = [
    { value: 'KEEP', label: 'Keep my services as they are', hint: 'Only the wording and the staff desk change.' },
    {
      value: 'ADD',
      label: `Keep them and add "${starter}"`,
      hint: 'It comes with the usual stages for this kind of business. You can edit or remove it.',
    },
    {
      value: 'REPLACE',
      label: `Archive my services and start with "${starter}"`,
      hint: current.length
        ? `Customers can no longer book ${current.map((s) => s.name).join(', ')}. Past visits and reports stay.`
        : 'You have no services yet.',
    },
  ];

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen && !blocked) change.mutate();
      }}
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>Change business type</DialogTitle>
        <DialogDescription>You are set up as {nameOf(currentBusinessType)}.</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-5">
        <Field label="New business type" hint={chosen?.description}>
          <NativeSelect value={type} onChange={(e) => setType(e.target.value)} required>
            <option value="">Choose the closest match</option>
            {industries.map((i) => (
              <optgroup key={i.key} label={i.name}>
                {i.subTypes
                  .filter((t) => t.key !== currentBusinessType)
                  .map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </NativeSelect>
        </Field>
        {chosen && (
          <fieldset className="space-y-1">
            <legend className="mb-1 text-sm font-medium text-on-surface">Your services</legend>
            {choices.map((c) => (
              <label key={c.value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-2">
                <input
                  type="radio"
                  name="services"
                  className="mt-0.5 size-4 accent-primary"
                  checked={services === c.value}
                  onChange={() => setServices(c.value)}
                />
                <span className="text-sm text-on-surface">
                  {c.label}
                  <span className="block text-on-surface-variant">{c.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {blocked && (
          <Notice tone="warning">
            {openVisits === 1 ? '1 visit is' : `${openVisits} visits are`} still open. Finish or cancel them before you replace
            your services.
          </Notice>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant={services === 'REPLACE' ? 'destructive' : 'default'} loading={change.isPending} disabled={!chosen || blocked}>
          {services === 'REPLACE' ? 'Change and archive services' : 'Change type'}
        </Button>
      </DialogFooter>
    </form>
  );
}
