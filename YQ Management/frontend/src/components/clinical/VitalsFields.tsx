import { useState } from 'react';
import { Field, Input } from '@/components/ui';
import { useVisitRecords } from '@/hooks/useVisitRecords';
import type { NoteForm } from '@/lib/clinical-forms';
import { hasContent, SavedRecord } from '../visit-sheet/SavedRecords';

const FIELDS: { key: keyof NoteForm['vitals']; label: string; placeholder: string }[] = [
  { key: 'bp', label: 'Blood pressure (mmHg)', placeholder: '120/80' },
  { key: 'hr', label: 'Heart rate (bpm)', placeholder: '72' },
  { key: 'temp', label: 'Temperature (°C)', placeholder: '36.8' },
  { key: 'weight', label: 'Weight (kg)', placeholder: '70' },
];

/** Vital signs on the doctor's note: what the nurse measured, or boxes to fill in. */
export function VitalsFields({
  visitId,
  vitals,
  onChange,
}: {
  visitId: string;
  vitals: NoteForm['vitals'];
  onChange: (patch: Partial<NoteForm['vitals']>) => void;
}) {
  const [againFor, setAgainFor] = useState<string | null>(null);
  const { data: records } = useVisitRecords(visitId);
  const measured = records?.find((r) => r.templateKey === 'vitals' && hasContent(r));
  const boxes = !measured || againFor === visitId || Object.values(vitals).some(Boolean);

  return (
    <div className="space-y-3">
      {measured && <SavedRecord record={measured} />}
      {boxes ? (
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input value={vitals[f.key]} onChange={(e) => onChange({ [f.key]: e.target.value })} placeholder={f.placeholder} />
            </Field>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAgainFor(visitId)}
          className="min-h-11 cursor-pointer text-sm font-medium text-primary hover:underline"
        >
          Measure again
        </button>
      )}
    </div>
  );
}
