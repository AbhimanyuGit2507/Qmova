import { Save } from 'lucide-react';
import { Button, Field, Textarea } from '@/components/ui';
import { useClinicalNote } from '@/hooks/useClinicalNote';
import { describeNote } from '@/lib/clinical-forms';
import { VitalsFields } from '../clinical/VitalsFields';
import { AllergyBanner } from '../clinical/AllergyBanner';
import { EarlierVersions } from '../clinical/EarlierVersions';
import { RecordGuard } from './RecordGuard';
import { SavedPrescription } from './SavedRecords';
import { Section, type VisitTabProps } from './parts';

/** SOAP-style clinical note for the visit (same record as the Station widget). */
export function ClinicalTab({ visit }: VisitTabProps) {
  const record = useClinicalNote(visit.isToken ? null : visit.id);
  const { symptoms, vitals, diagnosis, plan } = record.form;
  const setVital = (patch: Partial<typeof vitals>) =>
    record.edit((form) => ({ ...form, vitals: { ...form.vitals, ...patch } }));
  if (visit.isToken || record.errorStatus === 403) return null;

  return (
    <div className="flex flex-col gap-4">
    <AllergyBanner customerId={visit.customerId || visit.customer?.id} />
    <RecordGuard record={record} what="clinical notes" describe={describeNote}>
    <div className="flex flex-col gap-4">
      <Field label="What the patient told you">
        <Textarea
          value={symptoms}
          onChange={(e) => record.edit({ symptoms: e.target.value })}
          placeholder="Symptoms, and since when"
          className="min-h-20"
        />
      </Field>

      <Section title="Vital signs">
        <VitalsFields visitId={visit.id} vitals={vitals} onChange={setVital} />
      </Section>

      <Field label="Diagnosis">
        <Textarea value={diagnosis} onChange={(e) => record.edit({ diagnosis: e.target.value })} placeholder="What you found, and what you think it is" />
      </Field>
      <Field label="Treatment plan">
        <Textarea value={plan} onChange={(e) => record.edit({ plan: e.target.value })} placeholder="Medicine, tests, rest, next visit" />
      </Field>

      <Button loading={record.saving} disabled={!record.canSave} onClick={() => void record.save()} className="self-end">
        <Save className="size-4" />
        Save note
      </Button>
    </div>
    </RecordGuard>
    <SavedPrescription visitId={visit.id} />
    <EarlierVersions visitId={visit.id} />
    </div>
  );
}
