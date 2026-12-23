import { useMyDesk } from '../MyDeskContext';
import { useClinicalNote } from '@/hooks/useClinicalNote';
import { describeNote } from '@/lib/clinical-forms';
import { AllergyBanner } from '../../clinical/AllergyBanner';
import { RecordGuard } from '../../visit-sheet/RecordGuard';
import { Save, FileText, Activity, Stethoscope, ClipboardList } from 'lucide-react';
import {
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Textarea,
} from '@/components/ui';

export const ClinicalNotesWidget = () => {
  const { activeVisit } = useMyDesk();
  const record = useClinicalNote(activeVisit?.id ?? null);
  const { symptoms, vitals, diagnosis, plan } = record.form;
  const setVital = (patch: Partial<typeof vitals>) =>
    record.edit((form) => ({ ...form, vitals: { ...form.vitals, ...patch } }));

  if (record.errorStatus === 403) return null;

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No patient selected"
          description="Pick a patient from the queue to record clinical notes."
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard className="flex flex-col h-full overflow-hidden">
      <SectionCardHeader
        title="Clinical Notes"
        description={record.dirty ? 'Not saved yet' : undefined}
        icon={<FileText className="w-4 h-4 text-primary" />}
        actions={
          <Button
            size="sm"
            onClick={() => void record.save()}
            disabled={!record.canSave}
            loading={record.saving}
          >
            <Save className="w-4 h-4" />
            {record.saving ? 'Saving...' : 'Save Notes'}
          </Button>
        }
      />

      <SectionCardBody className="flex-1 overflow-y-auto space-y-5">
        <AllergyBanner customerId={activeVisit.customerId} />
        <RecordGuard record={record} what="clinical notes" describe={describeNote}>
          <div className="space-y-5">
            {/* Subjective */}
            <Field
              label={
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-on-surface-variant" />
                  Symptoms / Chief Complaint
                </span>
              }
            >
              <Textarea
                value={symptoms}
                onChange={(e) => record.edit({ symptoms: e.target.value })}
                placeholder="Patient reports feeling..."
                className="min-h-[80px]"
              />
            </Field>

            {/* Objective (Vitals) */}
            <div className="space-y-3 bg-muted/40 p-4 rounded-lg border border-border">
              <div className="flex items-center gap-1.5 text-xs font-medium text-on-surface">
                <Activity className="w-3.5 h-3.5 text-on-surface-variant" />
                Vitals &amp; Measurements
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Field label="Blood Pressure">
                  <Input
                    type="text"
                    value={vitals.bp}
                    onChange={(e) => setVital({ bp: e.target.value })}
                    placeholder="120/80"
                  />
                </Field>
                <Field label="Heart Rate">
                  <Input
                    type="text"
                    value={vitals.hr}
                    onChange={(e) => setVital({ hr: e.target.value })}
                    placeholder="72 bpm"
                  />
                </Field>
                <Field label="Temp (°C)">
                  <Input
                    type="text"
                    value={vitals.temp}
                    onChange={(e) => setVital({ temp: e.target.value })}
                    placeholder="37.0"
                  />
                </Field>
                <Field label="Weight (kg)">
                  <Input
                    type="text"
                    value={vitals.weight}
                    onChange={(e) => setVital({ weight: e.target.value })}
                    placeholder="70"
                  />
                </Field>
              </div>
            </div>

            {/* Assessment */}
            <Field
              label={
                <span className="inline-flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-on-surface-variant" />
                  Assessment / Diagnosis
                </span>
              }
            >
              <Textarea
                value={diagnosis}
                onChange={(e) => record.edit({ diagnosis: e.target.value })}
                placeholder="Doctor's evaluation and primary diagnosis..."
                className="min-h-[80px]"
              />
            </Field>

            {/* Plan */}
            <Field
              label={
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 text-on-surface-variant" />
                  Plan / Treatment / Rest
                </span>
              }
            >
              <Textarea
                value={plan}
                onChange={(e) => record.edit({ plan: e.target.value })}
                placeholder="Advised rest, follow up in 2 weeks, diet changes..."
                className="min-h-[80px]"
              />
            </Field>
          </div>
        </RecordGuard>
      </SectionCardBody>
    </SectionCard>
  );
};
