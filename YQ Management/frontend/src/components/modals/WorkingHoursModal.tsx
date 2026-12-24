import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { OFFICE_WEEK, readWeek, type Week } from '@yq/shared';
import { ScheduleEditor } from '@/components/common/ScheduleEditor';
import { SwitchRow } from '@/components/settings/SwitchRow';
import {
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from '@/components/ui';
import { fetchApi } from '@/lib/api';

interface SavedPerson {
  id: string;
  weeklySchedule?: unknown;
  exceptionDates?: { date: string }[] | null;
  locationId?: string | null;
}

interface Props {
  staffId: string;
  name: string;
  onClose: () => void;
}

/** When one person works. Customers who choose this person only see these times. */
export function WorkingHoursModal({ staffId, name, onClose }: Props) {
  const { data: person } = useQuery<SavedPerson | null>({
    queryKey: ['staff', staffId],
    queryFn: () => fetchApi<SavedPerson>(`/staff/${staffId}`),
    staleTime: 0,
  });
  const { data: branches = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['locations'],
    queryFn: async () => (await fetchApi<AnyFixMe[]>('/location')) ?? [],
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="xl">
      <DialogHeader>
        <DialogTitle>When does {name} work?</DialogTitle>
        <DialogDescription>Customers who choose this person when they book only see these times.</DialogDescription>
      </DialogHeader>
      {person ? (
        <HoursForm
          person={person}
          branchWeek={
            readWeek((branches.find((b) => b.id === person.locationId) ?? branches[0])?.businessHours) ?? OFFICE_WEEK
          }
          onClose={onClose}
        />
      ) : (
        <DialogBody>
          <Skeleton className="h-64" />
        </DialogBody>
      )}
    </Dialog>
  );
}

function HoursForm({ person, branchWeek, onClose }: { person: SavedPerson; branchWeek: Week; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [week, setWeek] = useState<Week | null>(() => readWeek(person.weeklySchedule));
  const [daysOff, setDaysOff] = useState<string[]>(() => (person.exceptionDates ?? []).map((d) => d.date));

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/staff/${person.id}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({ weeklySchedule: week, exceptionDates: daysOff.map((date) => ({ date })) }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      toast.success('Working hours saved');
      onClose();
    },
    onError: (e: Error) => toast.error(e.message || 'The hours could not be saved. Please try again.'),
  });

  return (
    <>
      <DialogBody className="max-h-[65dvh] space-y-4 overflow-y-auto">
        <SwitchRow
          label="Same hours as the branch"
          checked={!week}
          onChange={(same) => setWeek(same ? null : branchWeek)}
        />
        {week && (
          <ScheduleEditor
            person
            schedule={week}
            onChange={setWeek}
            exceptionDates={daysOff}
            onChangeExceptions={setDaysOff}
          />
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={() => save.mutate()} loading={save.isPending}>
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
