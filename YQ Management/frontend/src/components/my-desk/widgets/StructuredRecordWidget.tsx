import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ClipboardList,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  recordTemplate,
  type RecordTemplateKey,
  type StationFieldSpec,
} from '@yq/shared';
import type { LoadedRecord } from '@/lib/clinical-record';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { useBusinessType } from '@/hooks/useIndustry';
import { useSafeRecord } from '@/hooks/useSafeRecord';
import { RecordGuard } from '../../visit-sheet/RecordGuard';
import {
  Button,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Textarea,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface StructuredRecordWidgetProps {
  config?: {
    templateKey?: RecordTemplateKey;
    quickNoteChips?: string[];
  };
}

interface RecordForm {
  data: Record<string, string | boolean>;
  rows: string[];
}
interface SavedRecord extends Partial<RecordForm> {
  templateKey: string;
  updatedAt?: string;
}
const recordToForm = (r: SavedRecord | null | undefined): LoadedRecord<RecordForm> => ({
  form: { data: r?.data ?? {}, rows: Array.isArray(r?.rows) ? r.rows : [] },
  updatedAt: r?.updatedAt ? new Date(r.updatedAt).toISOString() : null,
});
const EMPTY_RECORD: RecordForm = { data: {}, rows: [] };

export const StructuredRecordWidget = ({ config }: StructuredRecordWidgetProps) => {
  const { activeVisit, refetchVisits } = useMyDesk();
  const queryClient = useQueryClient();
  const visitId = activeVisit?.id as string | undefined;
  const templateKey: RecordTemplateKey = config?.templateKey || 'general_note';
  const spec = recordTemplate(templateKey, useBusinessType());

  const record = useSafeRecord<RecordForm>({
    recordKey: visitId ? `${visitId}:record:${templateKey}` : null,
    empty: EMPTY_RECORD,
    what: spec.title.toLowerCase(),
    load: async () => {
      const list = await fetchApi<SavedRecord[]>(`/visits/${visitId}/records`);
      const match = (list ?? []).find((r) => r.templateKey === templateKey);
      return recordToForm(match);
    },
    fromServer: (raw) => recordToForm(raw as SavedRecord),
    save: (form, { expectedUpdatedAt }) =>
      fetchApi(`/visits/${visitId}/records/${templateKey}`, {
        method: 'POST',
        body: JSON.stringify({
          data: form.data,
          rows: form.rows.filter((r) => r.trim()),
          isDraft: false,
          expectedUpdatedAt,
        }),
        expectedStatuses: [409],
      }),
  });
  const { data: values, rows } = record.form;
  const setRows = (change: (rows: string[]) => string[]) =>
    record.edit((form) => ({ ...form, rows: change(form.rows) }));
  const [filesFailed, setFilesFailed] = useState(false);
  const [attachments, setAttachments] = useState<
    Array<{ id: string; url: string; caption?: string | null; kind?: string }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [listeningField, setListeningField] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const uid = useId();
  const openVisitRef = useRef(visitId);
  useEffect(() => {
    openVisitRef.current = visitId;
  }, [visitId]);

  const loadFiles = useCallback(
    (isCurrent: () => boolean) => {
      setAttachments([]);
      setFilesFailed(false);
      if (!visitId) return;
      fetchApi<Array<{ id: string; url: string; caption?: string | null; kind?: string }>>(
        `/visits/${visitId}/attachments`,
      )
        .then((files) => isCurrent() && setAttachments(Array.isArray(files) ? files : []))
        .catch(() => isCurrent() && setFilesFailed(true));
    },
    [visitId],
  );
  useEffect(() => {
    let current = true;
    // Cleared at once, so the previous customer's files never show on this visit.
    queueMicrotask(() => current && loadFiles(() => current));
    // Dictation belongs to the visit it started on.
    recognitionRef.current?.stop();
    return () => {
      current = false;
    };
  }, [loadFiles]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleVoice = (fieldKey: string) => {
    if (typeof window === 'undefined') return;
    if (listeningField === fieldKey) {
      recognitionRef.current?.stop();
      setListeningField(null);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      toast.error('Voice dictation is not supported in this browser.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || 'en-US';
      rec.onresult = (e) => {
        const transcript = Array.from(e.results)
          .map((r) => r[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript) {
          if (openVisitRef.current !== visitId) return;
          record.edit((form) => {
            const cur = String(form.data[fieldKey] || '').trim();
            return { ...form, data: { ...form.data, [fieldKey]: cur ? `${cur} ${transcript}` : transcript } };
          });
        }
      };
      rec.onend = () => setListeningField(null);
      rec.onerror = () => setListeningField(null);
      recognitionRef.current = rec;
      setListeningField(fieldKey);
      rec.start();
    } catch {
      setListeningField(null);
      toast.error('Could not start microphone.');
    }
  };

  const setField = (key: string, val: string | boolean) =>
    record.edit((form) => ({ ...form, data: { ...form.data, [key]: val } }));

  const handleSave = async () => {
    const outcome = await record.save();
    if (outcome === 'saved') {
      toast.success(`${spec.title} saved`);
      void queryClient.invalidateQueries({ queryKey: ['visit-records', visitId] });
      refetchVisits();
    } else if (outcome === 'failed') {
      toast.error(`${spec.title} was not saved. Your text is still here, please try again.`);
    }
  };

  const describe = (form: RecordForm) => [
    ...spec.fields.map((f) => {
      const v = form.data[f.key];
      return { label: f.label, text: typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v ?? '') };
    }),
    ...(spec.repeatableRowsLabel ? [{ label: spec.repeatableRowsLabel, text: form.rows.join('\n') }] : []),
  ];

  const handleUploadProof = async (file: File) => {
    if (!visitId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const uploaded = await fetchApi<{ url?: string; fileUrl?: string }>('/upload', {
        method: 'POST',
        body: fd,
      });
      const url = uploaded?.url || uploaded?.fileUrl;
      if (!url) throw new Error('Upload failed');
      const created = await fetchApi<{ id: string; url: string; caption?: string | null; kind?: string }>(
        `/visits/${visitId}/attachments`,
        {
          method: 'POST',
          body: JSON.stringify({
            url,
            kind: file.type === 'application/pdf' ? 'PDF' : 'PHOTO',
            caption: file.name.slice(0, 100),
          }),
        },
      );
      if (created) setAttachments((prev) => [created, ...prev]);
      void queryClient.invalidateQueries({ queryKey: ['visit-files', visitId] });
      toast.success('File added');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAttachment = async (attachmentId: string) => {
    if (!visitId) return;
    try {
      await fetchApi(`/visits/${visitId}/attachments/${attachmentId}`, {
        method: 'DELETE',
      });
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      void queryClient.invalidateQueries({ queryKey: ['visit-files', visitId] });
      toast.success('File removed');
    } catch {
      toast.error('Could not remove the file');
    }
  };

  const fieldId = (key: string) => `${uid}-${key}`;

  const renderField = (field: StationFieldSpec) => {
    const val = values[field.key];
    if (field.type === 'boolean') {
      const checked = Boolean(val);
      return (
        <button
          key={field.key}
          type="button"
          aria-pressed={checked}
          onClick={() => setField(field.key, !checked)}
          className={cn(
            'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer min-h-10',
            checked
              ? 'border-success/40 bg-success-soft text-success'
              : 'border-border bg-surface-container-low text-on-surface-variant',
          )}
        >
          <span>{field.label}</span>
          <span className="font-bold">{checked ? 'Yes' : 'No'}</span>
        </button>
      );
    }

    if (field.type === 'tri_state') {
      const cur = String(val || '');
      return (
        <div key={field.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
          <span className="text-xs font-medium text-on-surface">{field.label}</span>
          <div className="flex gap-1">
            {([
              { id: 'PASS', label: 'Good', active: 'bg-success text-white border-success' },
              { id: 'WATCH', label: 'Soon', active: 'bg-warning text-white border-warning' },
              { id: 'FAIL', label: 'Now', active: 'bg-danger text-white border-danger' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={cur === opt.id}
                aria-label={`${field.label}: ${opt.label}`}
                onClick={() => setField(field.key, cur === opt.id ? '' : opt.id)}
                className={cn(
                  'min-h-10 min-w-12 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer',
                  cur === opt.id
                    ? opt.active
                    : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (field.type === 'select') {
      return (
        <div key={field.key} className="space-y-1">
          <span id={`${fieldId(field.key)}-label`} className="text-xs font-semibold text-on-surface-variant">{field.label}</span>
          <div role="group" aria-labelledby={`${fieldId(field.key)}-label`} className="flex flex-wrap gap-1.5">
            {/* A word saved under an older list is still shown. */}
            {[...new Set([...(field.options ?? []), ...(val ? [String(val)] : [])])].map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={val === opt}
                onClick={() => setField(field.key, opt)}
                className={cn(
                  'min-h-9 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  val === opt
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-surface-container-low text-on-surface-variant hover:text-on-surface',
                )}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (field.type === 'textarea') {
      const listening = listeningField === field.key;
      return (
        <div key={field.key} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={fieldId(field.key)} className="text-xs font-semibold text-on-surface-variant">{field.label}</label>
            <button
              type="button"
              onClick={() => toggleVoice(field.key)}
              aria-label={listening ? 'Stop dictation' : `Dictate ${field.label}`}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold transition-colors cursor-pointer',
                listening
                  ? 'bg-danger-soft text-danger animate-pulse'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface',
              )}
            >
              {listening ? <MicOff className="size-3" /> : <Mic className="size-3" />}
              {listening ? 'Listening…' : 'Voice'}
            </button>
          </div>
          <Textarea
            id={fieldId(field.key)}
            rows={2}
            value={String(val || '')}
            onChange={(e) => setField(field.key, e.target.value)}
            placeholder={field.placeholder}
          />
        </div>
      );
    }

    return (
      <div key={field.key} className="space-y-1">
        <label htmlFor={fieldId(field.key)} className="block text-xs font-semibold text-on-surface-variant">
          {field.label} {field.unit && <span className="font-normal">({field.unit})</span>}
        </label>
        <Input
          id={fieldId(field.key)}
          type={field.type === 'number' ? 'number' : 'text'}
          value={String(val || '')}
          onChange={(e) => setField(field.key, e.target.value)}
          placeholder={field.placeholder}
        />
        {field.normalRange && (
          <p className="text-xs text-on-surface-variant">Normal: {field.normalRange}</p>
        )}
      </div>
    );
  };

  const quickChips = config?.quickNoteChips || [];

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        icon={<ClipboardList className="text-primary" />}
        title={spec.title}
        description={record.dirty ? 'Not saved yet' : spec.subtitle}
        actions={
          visitId ? (
            <Button type="button" size="xs" onClick={handleSave} loading={record.saving} disabled={!record.canSave}>
              <Save className="size-3" /> Save
            </Button>
          ) : undefined
        }
      />
      <SectionCardBody className="flex-1 overflow-y-auto space-y-3">
        {!visitId ? (
          <p className="py-8 text-center text-xs text-on-surface-variant">
            Open a customer to fill this in.
          </p>
        ) : (
          <RecordGuard record={record} what={spec.title.toLowerCase()} describe={describe}>
          <div className="space-y-3">
            {quickChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      const target = spec.fields.find((f) => f.type === 'textarea')?.key || spec.fields[0]?.key;
                      if (!target) return;
                      const prev = String(values[target] || '').trim();
                      setField(target, prev ? `${prev}. ${chip}` : chip);
                    }}
                    className="rounded-full border border-border bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface hover:border-primary/40 hover:bg-card transition-colors cursor-pointer"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {spec.fields.map((field) => (
                <div
                  key={field.key}
                  className={
                    field.type === 'textarea' ||
                    field.type === 'tri_state' ||
                    field.type === 'select' ||
                    field.type === 'boolean'
                      ? 'sm:col-span-2'
                      : ''
                  }
                >
                  {renderField(field)}
                </div>
              ))}
            </div>

            {spec.repeatableRowsLabel && (
              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface">
                    {spec.repeatableRowsLabel}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setRows((prev) => [...prev, ''])}
                  >
                    <Plus className="size-3" /> Add
                  </Button>
                </div>
                {rows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <Input
                      value={row}
                      onChange={(e) => {
                        setRows((prev) => prev.map((r, i) => (i === idx ? e.target.value : r)));
                      }}
                      placeholder={spec.repeatableRowPlaceholder}
                    />
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Remove row"
                      onClick={() => {
                        setRows((prev) => prev.filter((_, i) => i !== idx));
                      }}
                    >
                      <Trash2 className="size-3.5 text-danger" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Proof Photos & Documents */}
            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-on-surface">
                  Photos and documents{filesFailed ? '' : ` (${attachments.length})`}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface hover:bg-card">
                  {uploading ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <ImagePlus className="size-3 text-primary" />
                  )}
                  <span>{uploading ? 'Uploading…' : 'Attach'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadProof(f);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
              {filesFailed && (
                <p role="alert" className="flex items-center gap-2 text-xs text-danger">
                  Could not load photos and documents.
                  <Button size="xs" variant="outline" onClick={() => loadFiles(() => openVisitRef.current === visitId)}>
                    Try again
                  </Button>
                </p>
              )}
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-container-low px-2 py-1 text-xs"
                    >
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="max-w-[140px] truncate font-medium text-primary hover:underline"
                      >
                        {att.caption || att.kind || 'File'}
                      </a>
                      <button
                        type="button"
                        aria-label="Remove attachment"
                        onClick={() => void handleRemoveAttachment(att.id)}
                        className="text-on-surface-variant hover:text-danger cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </RecordGuard>
        )}
      </SectionCardBody>
    </SectionCard>
  );
};
