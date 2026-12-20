import React, { useState, useEffect } from 'react';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { Pill, Plus, Trash2, Save, Send } from 'lucide-react';
import {
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
  Textarea,
} from '@/components/ui';

interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export const PrescriptionWidget = () => {
  const { activeVisit } = useMyDesk();
  // Reload only when the visit changes, so edits are not lost when the queue refreshes.
  const visitId: string | undefined = activeVisit?.id;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  
  const [rxId, setRxId] = useState<string | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let cancelled = false;
    const reset = () => {
      if (cancelled) return;
      setRxId(null);
      setMedications([]);
      setNotes('');
    };
    if (!visitId) {
      queueMicrotask(reset);
      return () => {
        cancelled = true;
      };
    }

    const fetchRx = async () => {
      reset();
      setLoading(true);
      try {
        const data = await fetchApi(`/visits/${visitId}/prescription`);
        if (cancelled) return;
        if (data) {
          setRxId(data.id);
          setMedications(data.medications || []);
          setNotes(data.notes || '');
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch prescription', err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchRx();
    return () => {
      cancelled = true;
    };
  }, [visitId]);

  const addMedication = () => {
    setMedications((prev) => [...prev, { name: '', dosage: '', frequency: '', duration: '', instructions: '' }]);
  };

  const updateMed = (index: number, field: keyof Medication, value: string) => {
    setMedications((prev) =>
      prev.map((med, i) => (i === index ? { ...med, [field]: value } : med)),
    );
  };

  const removeMed = (index: number) => {
    setMedications((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (): Promise<string | null> => {
    if (!activeVisit) return null;
    if (medications.some((m) => !m.name.trim())) {
      toast.error('Please enter a medication name for every row or remove blank rows.');
      return null;
    }
    setSaving(true);
    try {
      const payload = { medications, notes };
      const res = await fetchApi(`/visits/${activeVisit.id}/prescription`, {
        method: rxId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });
      const resolvedId = res?.id || rxId;
      if (resolvedId) setRxId(resolvedId);
      toast.success('Prescription saved successfully');
      return resolvedId;
    } catch {
      toast.error('Failed to save prescription');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSendToPatient = async () => {
    if (!activeVisit) return;
    setSending(true);
    try {
      const ensuredId = await handleSave();
      if (!ensuredId) return;
      const res = await fetchApi(`/visits/${activeVisit.id}/prescription/send`, {
        method: 'POST',
      });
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
        icon={<Pill className="w-4 h-4 text-primary" />}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={addMedication}>
              <Plus className="w-4 h-4" /> Add Med
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || loading}
              loading={saving}
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Rx'}
            </Button>
          </div>
        }
      />

      <SectionCardBody className="flex-1 overflow-y-auto space-y-4">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : medications.length === 0 ? (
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
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Additional notes for the pharmacist..."
                  className="min-h-[60px]"
                />
              </Field>
            </div>

            {rxId && (
              <div className="pt-2 flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  loading={sending}
                  disabled={saving || loading || (medications.length === 0 && !notes.trim())}
                  onClick={handleSendToPatient}
                >
                  <Send className="w-4 h-4" /> Send Rx to Patient
                </Button>
              </div>
            )}
          </div>
        )}
      </SectionCardBody>
    </SectionCard>
  );
};
