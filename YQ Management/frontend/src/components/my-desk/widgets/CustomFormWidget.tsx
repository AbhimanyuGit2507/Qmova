import React, { useState } from 'react';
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

  const notes = visitId && draft?.visitId === visitId ? draft.text : savedNotes;
  const setNotes = (text: string) => {
    if (visitId) setDraft({ visitId, text });
  };

  const handleSave = async () => {
    if (!activeVisit) return;
    setSaving(true);
    try {
      await fetchApi(`/visits/${activeVisit.id}/notes`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      });
      setDraft(null);
      toast.success('Visit notes updated');
      refetchVisits();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSaving(false);
    }
  };

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          title="No active ticket"
          description="Select a visitor to view or record visit notes."
        />
      </SectionCard>
    );
  }

  const isDirty = notes !== savedNotes;

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        title={formId && formId !== 'default' ? `Notes · ${formId}` : 'Visit & Handoff Notes'}
        actions={
          isDirty ? (
            <span className="text-[11px] font-medium text-warning">Unsaved</span>
          ) : savedNotes ? (
            <span className="text-[11px] font-medium text-success">Synced</span>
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
          <span className="text-[11px] text-on-surface-variant">
            Saved directly on {activeVisit.displayId || 'this ticket'}
          </span>
          <Button
            size="sm"
            onClick={handleSave}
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
