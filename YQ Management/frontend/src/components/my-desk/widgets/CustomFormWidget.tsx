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
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!activeVisit) return;
    setSaving(true);
    try {
      await fetchApi(`/visits/${activeVisit.id}/notes`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      });
      toast.success('Notes saved successfully');
      setNotes('');
      refetchVisits();
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to save notes');
    } finally {
      setSaving(false);
    }
  };

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          title="Form unavailable"
          description="Waiting for active task to enable form..."
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader title={formId ? `Form: ${formId}` : 'Notes / Prescription'} />

      <SectionCardBody className="flex-1 min-h-0 flex flex-col">
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Enter notes, diagnosis, or prescription here..."
          className="flex-1 min-h-[120px] resize-none"
        />
        <div className="mt-4 flex justify-end shrink-0">
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || !notes.trim()}
            loading={saving}
          >
            {saving ? 'Saving...' : 'Save Notes'}
          </Button>
        </div>
      </SectionCardBody>
    </SectionCard>
  );
};
