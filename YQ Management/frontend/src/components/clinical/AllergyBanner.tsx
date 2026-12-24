import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CloudOff, Pencil, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Dialog, DialogDescription, DialogTitle, Field, Textarea } from '@/components/ui';
import { useSafeRecord } from '@/hooks/useSafeRecord';
import { fetchApi } from '@/lib/api';
import {
  describeProfile,
  EMPTY_PROFILE,
  formToProfile,
  profileToForm,
  type MedicalProfile,
  type ProfileForm,
} from '@/lib/clinical-forms';
import { cn } from '@/lib/utils';
import { RecordGuard } from '../visit-sheet/RecordGuard';

const url = (customerId: string) => `/clinical/customers/${customerId}/medical-profile`;
const profileKey = (customerId: string) => ['medical-profile', customerId];

/** Allergies of this patient, always in view while writing a note or a prescription. */
export function AllergyBanner({ customerId }: { customerId?: string | null }) {
  const [editing, setEditing] = useState(false);
  const { data, isPending, isError, error, isFetching, refetch } = useQuery({
    queryKey: profileKey(customerId ?? ''),
    queryFn: () => fetchApi<MedicalProfile | null>(url(customerId!)),
    enabled: Boolean(customerId),
  });

  if (!customerId) {
    return (
      <p className="rounded-lg border border-border px-3 py-2.5 text-sm text-on-surface-variant">
        No customer profile on this visit, so allergies are not known. Ask the patient.
      </p>
    );
  }
  if ((error as { status?: number } | null)?.status === 403) return null;
  if (isPending) {
    return <p className="rounded-lg border border-border px-3 py-2.5 text-sm text-on-surface-variant">Loading allergies…</p>;
  }
  // Old data is not trusted here: a missed allergy is worse than asking again.
  if (isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2.5 text-sm font-semibold text-danger">
        <CloudOff className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          Could not load allergies. Ask the patient.
          {data?.allergies?.length ? ` Last seen: ${data.allergies.join(', ')}.` : ''}
        </span>
        <Button size="sm" variant="outline" onClick={() => void refetch()} loading={isFetching}>
          Try again
        </Button>
      </div>
    );
  }

  const allergies = data?.allergies ?? [];
  const known = allergies.length > 0;
  const more = [
    ['Conditions', data?.conditions],
    ['Medicines', data?.medicines],
  ].filter((row): row is [string, string[]] => Boolean(row[1]?.length));

  return (
    <section
      aria-label="Allergies"
      data-testid="allergies"
      className={cn(
        'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm',
        known ? 'border-danger/40 bg-danger-soft' : 'border-border',
      )}
    >
      {known ? (
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
      ) : (
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-on-surface-variant" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className={known ? 'font-bold text-danger' : 'font-medium text-on-surface'}>
          {known ? `Allergies: ${allergies.join(', ')}` : 'No allergies recorded'}
        </p>
        {more.map(([label, list]) => (
          <p key={label} className="text-on-surface-variant">
            {label}: {list.join(', ')}
          </p>
        ))}
        {data?.notes && <p className="whitespace-pre-wrap text-on-surface-variant">{data.notes}</p>}
      </div>
      <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
        <Pencil className="size-3.5" />
        Edit
      </Button>
      {editing && <MedicalProfileDialog customerId={customerId} onClose={() => setEditing(false)} />}
    </section>
  );
}

const FIELDS: [keyof ProfileForm, string, string][] = [
  ['allergies', 'Allergies', 'One per line'],
  ['conditions', 'Conditions', 'One per line'],
  ['medicines', 'Regular medicines', 'One per line'],
  ['notes', 'Notes', 'Anything else to know'],
];

function MedicalProfileDialog({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const record = useSafeRecord<ProfileForm>({
    recordKey: `${customerId}:medical-profile`,
    empty: EMPTY_PROFILE,
    what: 'medical profile',
    load: async () => profileToForm(await fetchApi<MedicalProfile | null>(url(customerId))),
    fromServer: (raw) => profileToForm(raw as MedicalProfile),
    save: (form, { expectedUpdatedAt }) =>
      fetchApi(url(customerId), {
        method: 'PUT',
        body: JSON.stringify({ ...formToProfile(form), expectedUpdatedAt }),
        expectedStatuses: [409],
      }),
  });

  const save = async () => {
    const outcome = await record.save();
    if (outcome === 'failed') toast.error('Not saved. Your text is still here, please try again.');
    if (outcome !== 'saved') return;
    toast.success('Medical profile saved');
    await queryClient.invalidateQueries({ queryKey: profileKey(customerId) });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !record.saving && onClose()} className="max-h-[88dvh] overflow-y-auto">
      <DialogTitle>Medical profile</DialogTitle>
      <DialogDescription className="mt-1 text-sm">
        Shown on every visit of this patient. Text you do not save is kept while this page stays open.
      </DialogDescription>
      <div className="mt-4">
        <RecordGuard record={record} what="medical profile" describe={describeProfile}>
          <div className="space-y-4">
            {FIELDS.map(([key, label, placeholder]) => (
              <Field key={key} label={label}>
                <Textarea
                  rows={key === 'allergies' ? 3 : 2}
                  value={record.form[key]}
                  placeholder={placeholder}
                  onChange={(e) => record.edit({ [key]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        </RecordGuard>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={record.saving}>
          Close
        </Button>
        <Button onClick={() => void save()} disabled={!record.canSave} loading={record.saving}>
          Save
        </Button>
      </div>
    </Dialog>
  );
}
