import React, { useState, useEffect } from 'react';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { Save, FileText, Activity, Stethoscope, ClipboardList } from 'lucide-react';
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

export const ClinicalNotesWidget = () => {
  const { activeVisit } = useMyDesk();
  // Reload only when the visit changes, so edits are not lost when the queue refreshes.
  const visitId: string | undefined = activeVisit?.id;
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [noteId, setNoteId] = useState<string | null>(null);
  const [symptoms, setSymptoms] = useState('');
  const [vitals, setVitals] = useState({ bp: '', hr: '', temp: '', weight: '' });
  const [diagnosis, setDiagnosis] = useState('');
  const [plan, setPlan] = useState('');

  useEffect(() => {
    let cancelled = false;
    const reset = () => {
      if (cancelled) return;
      setNoteId(null);
      setSymptoms('');
      setVitals({ bp: '', hr: '', temp: '', weight: '' });
      setDiagnosis('');
      setPlan('');
    };
    if (!visitId) {
      queueMicrotask(reset);
      return () => {
        cancelled = true;
      };
    }

    const fetchNote = async () => {
      reset();
      setLoading(true);
      try {
        const data = await fetchApi(`/visits/${visitId}/clinical-note`);
        if (cancelled) return;
        if (data) {
          setNoteId(data.id);
          setSymptoms(data.symptoms || '');
          setDiagnosis(data.diagnosis || '');
          setPlan(data.plan || '');
          setVitals({
            bp: data.vitals?.bp || '',
            hr: data.vitals?.hr || '',
            temp: data.vitals?.temp || '',
            weight: data.vitals?.weight || '',
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch clinical note', err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchNote();
    return () => {
      cancelled = true;
    };
  }, [visitId]);

  const handleSave = async () => {
    if (!activeVisit) return;
    setSaving(true);
    try {
      const payload = {
        symptoms,
        diagnosis,
        plan,
        vitals
      };
      
      const res = await fetchApi(`/visits/${activeVisit.id}/clinical-note`, {
        method: noteId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      });
      
      if (!noteId && res.id) setNoteId(res.id);
      toast.success('Clinical note saved successfully');
    } catch {
      toast.error('Failed to save clinical note');
    } finally {
      setSaving(false);
    }
  };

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
        icon={<FileText className="w-4 h-4 text-primary" />}
        actions={
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || loading}
            loading={saving}
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Notes'}
          </Button>
        }
      />

      <SectionCardBody className="flex-1 overflow-y-auto space-y-5">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <>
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
                onChange={e => setSymptoms(e.target.value)}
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
                    onChange={e => setVitals({ ...vitals, bp: e.target.value })}
                    placeholder="120/80"
                  />
                </Field>
                <Field label="Heart Rate">
                  <Input
                    type="text"
                    value={vitals.hr}
                    onChange={e => setVitals({ ...vitals, hr: e.target.value })}
                    placeholder="72 bpm"
                  />
                </Field>
                <Field label="Temp (°C)">
                  <Input
                    type="text"
                    value={vitals.temp}
                    onChange={e => setVitals({ ...vitals, temp: e.target.value })}
                    placeholder="37.0"
                  />
                </Field>
                <Field label="Weight (kg)">
                  <Input
                    type="text"
                    value={vitals.weight}
                    onChange={e => setVitals({ ...vitals, weight: e.target.value })}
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
                onChange={e => setDiagnosis(e.target.value)}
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
                onChange={e => setPlan(e.target.value)}
                placeholder="Advised rest, follow up in 2 weeks, diet changes..."
                className="min-h-[80px]"
              />
            </Field>
          </>
        )}
      </SectionCardBody>
    </SectionCard>
  );
};
