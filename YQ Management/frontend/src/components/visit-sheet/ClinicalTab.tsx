import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Button, Field, Input, Skeleton, Textarea } from '@/components/ui';
import { Section, type VisitTabProps } from './parts';

const EMPTY_VITALS = { bp: '', hr: '', temp: '', weight: '' };

/** SOAP-style clinical note for the visit (same endpoints as the My Desk widget). */
export function ClinicalTab({ visit }: VisitTabProps) {
  const queryClient = useQueryClient();
  const visitId: string = visit.id;
  const key = ['visit-clinical-note', visitId];

  const { data: note, isPending } = useQuery({
    queryKey: key,
    queryFn: () => fetchApi(`/visits/${visitId}/clinical-note`).catch(() => null),
    enabled: !visit.isToken,
  });

  const [symptoms, setSymptoms] = useState('');
  const [vitals, setVitals] = useState(EMPTY_VITALS);
  const [diagnosis, setDiagnosis] = useState('');
  const [plan, setPlan] = useState('');

  // Reload only when the visit or the saved note changes, so typing is never overwritten by a list refresh.
  const syncKey = `${visitId}|${note?.id}|${note?.updatedAt}`;
  const [seenKey, setSeenKey] = useState('');
  if (seenKey !== syncKey) {
    setSeenKey(syncKey);
    setSymptoms(note?.symptoms || '');
    setDiagnosis(note?.diagnosis || '');
    setPlan(note?.plan || '');
    setVitals({
      bp: note?.vitals?.bp || '',
      hr: note?.vitals?.hr || '',
      temp: note?.vitals?.temp || '',
      weight: note?.vitals?.weight || '',
    });
  }

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/visits/${visitId}/clinical-note`, {
        method: note?.id ? 'PATCH' : 'POST',
        body: JSON.stringify({ symptoms, diagnosis, plan, vitals }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(key, res);
      toast.success('Clinical note saved successfully');
    },
    onError: () => toast.error('Failed to save clinical note'),
  });

  if (isPending && !visit.isToken) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="Symptoms / chief complaint">
        <Textarea
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder="Patient reports feeling..."
          className="min-h-20"
        />
      </Field>

      <Section title="Vitals & measurements">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Blood pressure">
            <Input value={vitals.bp} onChange={(e) => setVitals({ ...vitals, bp: e.target.value })} placeholder="120/80" />
          </Field>
          <Field label="Heart rate">
            <Input value={vitals.hr} onChange={(e) => setVitals({ ...vitals, hr: e.target.value })} placeholder="72 bpm" />
          </Field>
          <Field label="Temp (°C)">
            <Input value={vitals.temp} onChange={(e) => setVitals({ ...vitals, temp: e.target.value })} placeholder="37.0" />
          </Field>
          <Field label="Weight (kg)">
            <Input value={vitals.weight} onChange={(e) => setVitals({ ...vitals, weight: e.target.value })} placeholder="70" />
          </Field>
        </div>
      </Section>

      <Field label="Assessment / diagnosis">
        <Textarea value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Evaluation and primary diagnosis..." />
      </Field>
      <Field label="Plan / treatment / rest">
        <Textarea value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="Advised rest, follow up in 2 weeks, diet changes..." />
      </Field>

      <Button loading={save.isPending} onClick={() => save.mutate()} className="self-end">
        <Save className="size-4" />
        Save note
      </Button>
    </div>
  );
}
