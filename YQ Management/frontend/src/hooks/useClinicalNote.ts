import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { EMPTY_NOTE, noteToForm, type NoteForm } from '@/lib/clinical-forms';
import { useSafeRecord } from './useSafeRecord';

/** The clinical note of one visit, for the Station widget and the visit drawer alike. */
export function useClinicalNote(visitId: string | null) {
  const record = useSafeRecord<NoteForm>({
    recordKey: visitId && `${visitId}:note`,
    empty: EMPTY_NOTE,
    what: 'clinical notes',
    load: async () => noteToForm(await fetchApi(`/visits/${visitId}/clinical-note`)),
    fromServer: (raw) => noteToForm(raw as Parameters<typeof noteToForm>[0]),
    save: (form, { expectedUpdatedAt }) =>
      fetchApi(`/visits/${visitId}/clinical-note`, {
        method: expectedUpdatedAt ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...form, expectedUpdatedAt }),
        expectedStatuses: [409],
      }),
  });
  const save = async () => {
    const outcome = await record.save();
    if (outcome === 'saved') toast.success('Clinical notes saved');
    if (outcome === 'failed') toast.error('Clinical notes were not saved. Your text is still here, please try again.');
    return outcome;
  };
  return { ...record, save };
}
