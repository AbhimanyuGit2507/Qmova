import { useEffect, useId, useRef, useState } from 'react';
import { setGuard } from '@/lib/unsaved-guards';
import { LoadProblem } from '../../offline/LoadProblem';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import {
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Textarea,
} from '@/components/ui';

export const CustomFormWidget = ({ formId }: { formId?: string }) => {
  const { activeVisit, refetchVisits } = useMyDesk();
  const visitId = activeVisit?.id as string | undefined;
  const savedNotes = (activeVisit?.notes as string) || '';

  const [draft, setDraft] = useState<{ visitId: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const guardId = useId();

  const notes = visitId && draft?.visitId === visitId ? draft.text : savedNotes;
  const setNotes = (text: string) => {
    if (visitId) setDraft({ visitId, text });
  };

  const isDirty = Boolean(visitId) && notes !== savedNotes;

  const handleSave = async (): Promise<boolean> => {
    if (!activeVisit) return false;
    setSaving(true);
    try {
      await fetchApi(`/visits/${activeVisit.id}/notes`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      });
      setDraft(null);
      toast.success('Visit notes updated');
      refetchVisits();
      return true;
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save notes');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveRef = useRef(handleSave);
  useEffect(() => {
    saveRef.current = handleSave;
  });
  useEffect(() => {
    if (!isDirty) return setGuard(guardId, null);
    setGuard(guardId, { what: 'visit notes', save: () => saveRef.current(), discard: () => setDraft(null) });
    return () => setGuard(guardId, null);
  }, [isDirty, guardId]);

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          title="No active ticket"
          description="Pick someone from the line to read or write notes."
        />
      </SectionCard>
    );
  }

  if (activeVisit.deviceCopy) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader title="Visit & Handoff Notes" />
        <LoadProblem what="the notes for this visit" onRetry={refetchVisits} />
      </SectionCard>
    );
  }


  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        title={formId && formId !== 'default' ? `Notes · ${formId}` : 'Visit & Handoff Notes'}
        actions={
          isDirty ? (
            <span className="text-xs font-medium text-warning">Unsaved</span>
          ) : savedNotes ? (
            <span className="text-xs font-medium text-success">Synced</span>
          ) : null
        }
      />

      <SectionCardBody className="flex-1 min-h-0 flex flex-col">
        <Textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
          }}
          placeholder="Record visit observations, special requests, or shift handoff notes..."
          className="flex-1 min-h-[120px] resize-none"
        />
        <div className="mt-4 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-on-surface-variant">
            Saved directly on {activeVisit.displayId || 'this ticket'}
          </span>
          <Button
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving || !isDirty}
            loading={saving}
          >
            {saving ? 'Saving...' : 'Save Notes'}
          </Button>
        </div>
      </SectionCardBody>
    </SectionCard>
  );
};
