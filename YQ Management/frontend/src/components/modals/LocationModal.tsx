import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { draftFromLocation, draftToPayload, type LocationDraft } from '@/lib/location-draft';
import { locationZone } from '@/lib/branch-time';
import { useLocation } from '@/components/LocationContext';
import { BranchDetailsFields, BranchHoursFields } from '../settings/BranchSettings';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (location: AnyFixMe) => void;
}

/** Create a branch. Existing branches are edited on Settings > Branch. */
export function LocationModal({ isOpen, onClose, onCreated }: LocationModalProps) {
  const queryClient = useQueryClient();
  const { allowedLocations, activeLocationId } = useLocation();
  // A second branch is most likely in the same zone as the first, wherever the browser is.
  const tenantZone = locationZone(allowedLocations, null, activeLocationId);
  const [draft, setDraft] = useState<LocationDraft>(() => draftFromLocation(null, tenantZone));
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setDraft(draftFromLocation(null, tenantZone));
  }
  const set = (patch: Partial<LocationDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const saveMutation = useMutation({
    mutationFn: () =>
      fetchApi('/location', { method: 'POST', body: JSON.stringify(draftToPayload(draft)) }),
    onSuccess: (created: AnyFixMe) => {
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      queryClient.invalidateQueries({ queryKey: ['location'] });
      toast.success('Branch created');
      onCreated?.(created);
      onClose();
    },
    onError: (err: AnyFixMe) => toast.error(err.message || 'Failed to create branch'),
  });

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="xl"
      flush
    >
      <DialogHeader onClose={onClose}>
        <DialogTitle>Create branch</DialogTitle>
        <DialogDescription>
          Name, timezone and opening hours. Message and check-in options can be changed later in
          Settings.
        </DialogDescription>
      </DialogHeader>

      <form
        id="location-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.name.trim()) saveMutation.mutate();
        }}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <DialogBody className="space-y-6">
          <BranchDetailsFields draft={draft} set={set} />
          <section className="space-y-3">
            <h4 className="border-b border-border pb-2 text-xs font-semibold text-on-surface-variant">
              Opening hours
            </h4>
            <BranchHoursFields draft={draft} set={set} />
          </section>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!draft.name.trim()} loading={saveMutation.isPending}>
            Create branch
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
