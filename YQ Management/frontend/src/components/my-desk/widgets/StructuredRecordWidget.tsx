import React, { useEffect, useRef, useState } from 'react';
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
import { toast } from 'sonner';
import {
  RECORD_TEMPLATES,
  type RecordTemplateKey,
  type StationFieldSpec,
} from '@yq/shared';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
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

export const StructuredRecordWidget = ({ config }: StructuredRecordWidgetProps) => {
  const { activeVisit, refetchVisits } = useMyDesk();
  const visitId = activeVisit?.id as string | undefined;
  const templateKey: RecordTemplateKey = config?.templateKey || 'general_note';
  const spec = RECORD_TEMPLATES[templateKey] || RECORD_TEMPLATES.general_note;

  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [rows, setRows] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [attachments, setAttachments] = useState<
    Array<{ id: string; url: string; caption?: string | null; kind?: string }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [listeningField, setListeningField] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Hydrate cleanly per visit & clear immediately so previous customer data never leaks
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setDirty(false);
      setValues({});
      setRows([]);
      setAttachments([]);
    });
    if (!visitId) {
      return () => {
        cancelled = true;
      };
    }
    Promise.all([
      fetchApi<Array<{ templateKey: string; data?: Record<string, string | boolean>; rows?: string[] }>>(
        `/visits/${visitId}/records`,
      ).catch(() => []),
      fetchApi<Array<{ id: string; url: string; caption?: string | null; kind?: string }>>(
        `/visits/${visitId}/attachments`,
      ).catch(() => []),
    ]).then(([records, files]) => {
      if (cancelled) return;
      const match = Array.isArray(records)
        ? records.find((r) => r.templateKey === templateKey)
        : undefined;
      if (match) {
        setValues(match.data || {});
        setRows(Array.isArray(match.rows) ? match.rows : []);
      }
      setAttachments(Array.isArray(files) ? files : []);
    });
    return () => {
      cancelled = true;
    };
  }, [visitId, templateKey]);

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
          setValues((prev) => {
            const cur = String(prev[fieldKey] || '').trim();
            return { ...prev, [fieldKey]: cur ? `${cur} ${transcript}` : transcript };
          });
          setDirty(true);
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

  const setField = (key: string, val: string | boolean) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!visitId) return;
    setSaving(true);
    try {
      await fetchApi(`/visits/${visitId}/records/${templateKey}`, {
        method: 'POST',
        body: JSON.stringify({
          data: values,
          rows: rows.filter((r) => r.trim()),
          isDraft: false,
        }),
      });
      setDirty(false);
      toast.success(`${spec.title} saved`);
      refetchVisits();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSaving(false);
    }
  };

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
      toast.success('Attachment added');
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
      toast.success('Attachment removed');
    } catch {
      toast.error('Could not remove attachment');
    }
  };

  const renderField = (field: StationFieldSpec) => {
    const val = values[field.key];
    if (field.type === 'boolean') {
      const checked = Boolean(val);
      return (
        <button
          key={field.key}
          type="button"
          onClick={() => setField(field.key, !checked)}
          className={cn(
            'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer min-h-10',
            checked
              ? 'border-success/40 bg-success-soft text-success'
              : 'border-border bg-surface-container-low text-on-surface-variant',
          )}
        >
          <span>{field.label}</span>
          <span className="font-bold">{checked ? 'YES' : 'NO'}</span>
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
              { id: 'PASS', label: 'Pass', active: 'bg-success text-white border-success' },
              { id: 'WATCH', label: 'Watch', active: 'bg-warning text-white border-warning' },
              { id: 'FAIL', label: 'Fail', active: 'bg-danger text-white border-danger' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setField(field.key, cur === opt.id ? '' : opt.id)}
                className={cn(
                  'min-h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer',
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
          <label className="text-[11px] font-semibold text-on-surface-variant">{field.label}</label>
          <div className="flex flex-wrap gap-1.5">
            {(field.options || []).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setField(field.key, opt)}
                className={cn(
                  'min-h-8 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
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
            <label className="text-[11px] font-semibold text-on-surface-variant">{field.label}</label>
            <button
              type="button"
              onClick={() => toggleVoice(field.key)}
              aria-label={listening ? 'Stop dictation' : `Dictate ${field.label}`}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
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
        <div className="flex items-center justify-between gap-1">
          <label className="text-[11px] font-semibold text-on-surface-variant">
            {field.label} {field.unit && <span className="font-normal opacity-75">({field.unit})</span>}
          </label>
          {field.normalRange && (
            <span className="text-[10px] text-on-surface-variant/80">Ref: {field.normalRange}</span>
          )}
        </div>
        <Input
          type={field.type === 'number' ? 'number' : 'text'}
          value={String(val || '')}
          onChange={(e) => setField(field.key, e.target.value)}
          placeholder={field.placeholder}
        />
      </div>
    );
  };

  const quickChips = config?.quickNoteChips || [];

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        icon={<ClipboardList className="text-primary" />}
        title={spec.title}
        description={dirty ? 'Unsaved changes' : spec.subtitle}
        actions={
          visitId ? (
            <Button type="button" size="xs" onClick={handleSave} loading={saving} disabled={!dirty}>
              <Save className="size-3" /> Save
            </Button>
          ) : undefined
        }
      />
      <SectionCardBody className="flex-1 overflow-y-auto space-y-3">
        {!visitId ? (
          <p className="py-8 text-center text-xs text-on-surface-variant">
            Select an active visit to record {spec.title.toLowerCase()}.
          </p>
        ) : (
          <>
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
                      setField(target, prev ? `${prev} · ${chip}` : chip);
                    }}
                    className="rounded-full border border-border bg-surface-container-low px-2.5 py-1 text-[10px] font-medium text-on-surface hover:border-primary/40 hover:bg-card transition-colors cursor-pointer"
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
                  <span className="text-[11px] font-semibold text-on-surface">
                    {spec.repeatableRowsLabel}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setRows((prev) => [...prev, '']);
                      setDirty(true);
                    }}
                  >
                    <Plus className="size-3" /> Add Row
                  </Button>
                </div>
                {rows.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <Input
                      value={row}
                      onChange={(e) => {
                        setRows((prev) => prev.map((r, i) => (i === idx ? e.target.value : r)));
                        setDirty(true);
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
                        setDirty(true);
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
                <span className="text-[11px] font-semibold text-on-surface">
                  Photos &amp; Documents ({attachments.length})
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface hover:bg-card">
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
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-container-low px-2 py-1 text-[11px]"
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
          </>
        )}
      </SectionCardBody>
    </SectionCard>
  );
};
