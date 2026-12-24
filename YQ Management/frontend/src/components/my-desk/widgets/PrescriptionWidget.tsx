import { useState } from 'react';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { useSafeRecord } from '@/hooks/useSafeRecord';
import {
  describeRx,
  EMPTY_MEDICATION,
  EMPTY_RX,
  rxToForm,
  type Medication,
  type RxForm,
} from '@/lib/clinical-forms';
import { AllergyBanner } from '../../clinical/AllergyBanner';
import { RecordGuard } from '../../visit-sheet/RecordGuard';
import { Pill, Plus, Trash2, Save, Send } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Textarea,
} from '@/components/ui';

export const PrescriptionWidget = () => {
  const { activeVisit } = useMyDesk();
  const visitId: string | undefined = activeVisit?.id;
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Asked every time: the answer belongs to this patient and this message.
  const [agreed, setAgreed] = useState(false);
  const record = useSafeRecord<RxForm>({
    recordKey: visitId ? `${visitId}:prescription` : null,
    empty: EMPTY_RX,
    what: 'prescription',
    load: async () => rxToForm(await fetchApi(`/visits/${visitId}/prescription`)),
    fromServer: (raw) => rxToForm(raw as Parameters<typeof rxToForm>[0]),
    save: (form, { expectedUpdatedAt }) =>
      fetchApi(`/visits/${visitId}/prescription`, {
        method: expectedUpdatedAt ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...form, expectedUpdatedAt }),
        expectedStatuses: [409],
      }),
  });
  const { medications, notes } = record.form;

  const addMedication = () =>
    record.edit((form) => ({ ...form, medications: [...form.medications, { ...EMPTY_MEDICATION }] }));

  const updateMed = (index: number, field: keyof Medication, value: string) =>
    record.edit((form) => ({
      ...form,
      medications: form.medications.map((med, i) => (i === index ? { ...med, [field]: value } : med)),
    }));

  const removeMed = (index: number) =>
    record.edit((form) => ({ ...form, medications: form.medications.filter((_, i) => i !== index) }));

  /** True when what is on screen is what is saved. */
  const handleSave = async (): Promise<boolean> => {
    if (medications.some((m) => !m.name.trim())) {
      toast.error('Please enter a medication name for every row or remove blank rows.');
      return false;
    }
    const outcome = await record.save();
    if (outcome === 'saved') toast.success('Prescription saved');
    if (outcome === 'failed') toast.error('The prescription was not saved. Your text is still here, please try again.');
    return outcome === 'saved' || (outcome === 'skipped' && record.status === 'ready' && !record.dirty);
  };

  const handleSendToPatient = async () => {
    if (!activeVisit || !agreed) return;
    setSending(true);
    try {
      if (!(await handleSave())) return;
      const res = await fetchApi(`/visits/${activeVisit.id}/prescription/send`, {
        method: 'POST',
        body: JSON.stringify({ consentConfirmed: true }),
      });
      setConfirming(false);
      const channels: string[] = Array.isArray(res?.sentChannels) ? res.sentChannels : [];
      toast.success(
        channels.length > 0
          ? `Prescription sent via ${channels.join(' & ')}`
          : 'Prescription sent to patient',
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to send prescription');
    } finally {
      setSending(false);
    }
  };

  if (record.errorStatus === 403) return null;

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          icon={<Pill className="w-5 h-5" />}
          title="No patient selected"
          description="Pick a patient to prescribe medication."
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard className="flex flex-col h-full overflow-hidden">
      <SectionCardHeader
        title="e-Prescription (Rx)"
        description={record.dirty ? 'Not saved yet' : undefined}
        icon={<Pill className="w-4 h-4 text-primary" />}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={addMedication} disabled={!record.canEdit}>
              <Plus className="w-4 h-4" /> Add Med
            </Button>
            <Button
              size="sm"
              onClick={() => void handleSave()}
              disabled={!record.canSave}
              loading={record.saving}
            >
              <Save className="w-4 h-4" />
              {record.saving ? 'Saving...' : 'Save Rx'}
            </Button>
          </div>
        }
      />

      <SectionCardBody className="flex-1 overflow-y-auto space-y-4">
        <AllergyBanner customerId={activeVisit.customerId} />
        <RecordGuard record={record} what="prescription" describe={describeRx}>
        {medications.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border">
            <EmptyState
              icon={<Pill className="w-5 h-5" />}
              title="No medications prescribed yet"
              description="Add a medication to start building this prescription."
              action={
                <Button variant="outline" size="sm" onClick={addMedication}>
                  <Plus className="w-4 h-4" /> Add one now
                </Button>
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
            {medications.map((med, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-muted/40 rounded-lg border border-border space-y-3 relative group"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove medication"
                  onClick={() => removeMed(idx)}
                  className="absolute top-2.5 right-2.5 text-danger pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 hover:bg-danger/10"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pr-8">
                  <Field label="Medication Name">
                    <Input
                      type="text"
                      value={med.name}
                      onChange={e => updateMed(idx, 'name', e.target.value)}
                      placeholder="e.g. Amoxicillin"
                    />
                  </Field>
                  <Field label="Dosage">
                    <Input
                      type="text"
                      value={med.dosage}
                      onChange={e => updateMed(idx, 'dosage', e.target.value)}
                      placeholder="e.g. 500mg"
                    />
                  </Field>
                  <Field label="Frequency">
                    <Input
                      type="text"
                      value={med.frequency}
                      onChange={e => updateMed(idx, 'frequency', e.target.value)}
                      placeholder="e.g. 3 times a day"
                    />
                  </Field>
                  <Field label="Duration">
                    <Input
                      type="text"
                      value={med.duration}
                      onChange={e => updateMed(idx, 'duration', e.target.value)}
                      placeholder="e.g. 7 days"
                    />
                  </Field>
                </div>
                <Field label="Special Instructions (Optional)">
                  <Input
                    type="text"
                    value={med.instructions}
                    onChange={e => updateMed(idx, 'instructions', e.target.value)}
                    placeholder="e.g. Take after meals"
                  />
                </Field>
              </div>
            ))}

            <div className="pt-4 border-t border-border">
              <Field label="General Pharmacy Notes">
                <Textarea
                  value={notes}
                  onChange={(e) => record.edit({ notes: e.target.value })}
                  placeholder="Additional notes for the pharmacist..."
                  className="min-h-[60px]"
                />
              </Field>
            </div>

            {record.updatedAt && (
              <div className="pt-2 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  loading={sending}
                  disabled={record.saving || !record.canEdit || (medications.length === 0 && !notes.trim())}
                  onClick={() => {
                    setAgreed(false);
                    setConfirming(true);
                  }}
                >
                  <Send className="w-4 h-4" /> Send Rx to Patient
                </Button>
              </div>
            )}
          </div>
        )}
        </RecordGuard>
      </SectionCardBody>

      <Dialog open={confirming} onOpenChange={(open) => !sending && setConfirming(open)} size="sm">
        <DialogTitle>Send this prescription?</DialogTitle>
        <DialogDescription className="mt-1 text-sm">
          It goes to {activeVisit.customerName || activeVisit.customer?.name || 'the patient'} by WhatsApp or email.
          {record.dirty && ' Your changes are saved first.'}
        </DialogDescription>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm text-on-surface">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          The patient agreed to receive this by WhatsApp or email
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirming(false)} disabled={sending}>
            Cancel
          </Button>
          <Button onClick={() => void handleSendToPatient()} disabled={!agreed} loading={sending}>
            <Send className="w-4 h-4" /> Send
          </Button>
        </div>
      </Dialog>
    </SectionCard>
  );
};
