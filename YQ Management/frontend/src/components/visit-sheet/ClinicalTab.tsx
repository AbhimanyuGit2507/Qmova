import { Save } from 'lucide-react';
import { Button, Field, Input, Textarea } from '@/components/ui';
import { useClinicalNote } from '@/hooks/useClinicalNote';
import { describeNote } from '@/lib/clinical-forms';
import { AllergyBanner } from '../clinical/AllergyBanner';
import { EarlierVersions } from '../clinical/EarlierVersions';
import { RecordGuard } from './RecordGuard';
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
      <Field label="Symptoms / chief complaint">
        <Textarea
          value={symptoms}
          onChange={(e) => record.edit({ symptoms: e.target.value })}
          placeholder="Patient reports feeling..."
          className="min-h-20"
        />
      </Field>

      <Section title="Vitals & measurements">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Blood pressure">
            <Input value={vitals.bp} onChange={(e) => setVital({ bp: e.target.value })} placeholder="120/80" />
          </Field>
          <Field label="Heart rate">
            <Input value={vitals.hr} onChange={(e) => setVital({ hr: e.target.value })} placeholder="72 bpm" />
          </Field>
          <Field label="Temp (°C)">
            <Input value={vitals.temp} onChange={(e) => setVital({ temp: e.target.value })} placeholder="37.0" />
          </Field>
          <Field label="Weight (kg)">
            <Input value={vitals.weight} onChange={(e) => setVital({ weight: e.target.value })} placeholder="70" />
          </Field>
        </div>
      </Section>

      <Field label="Assessment / diagnosis">
        <Textarea value={diagnosis} onChange={(e) => record.edit({ diagnosis: e.target.value })} placeholder="Evaluation and primary diagnosis..." />
      </Field>
      <Field label="Plan / treatment / rest">
        <Textarea value={plan} onChange={(e) => record.edit({ plan: e.target.value })} placeholder="Advised rest, follow up in 2 weeks, diet changes..." />
      </Field>

      <Button loading={record.saving} disabled={!record.canSave} onClick={() => void record.save()} className="self-end">
        <Save className="size-4" />
        Save note
      </Button>
    </div>
    </RecordGuard>
    <EarlierVersions visitId={visit.id} />
    </div>
  );
}
