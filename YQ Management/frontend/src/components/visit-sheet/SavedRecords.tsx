import { useQuery } from '@tanstack/react-query';
import { outsideNormal, recordTemplate } from '@yq/shared';
import { useBusinessType } from '@/hooks/useIndustry';
import { useVisitFiles, useVisitRecords, type VisitRecord } from '@/hooks/useVisitRecords';
import { fetchApi } from '@/lib/api';
import { describeNote, noteToForm, rxToForm } from '@/lib/clinical-forms';
import { cn } from '@/lib/utils';

const CHECKED: Record<string, string> = { PASS: 'Good', WATCH: 'Needs work soon', FAIL: 'Needs work now' };

const shown = (value: unknown, type: string) =>
  value === true ? 'Yes' : type === 'tri_state' ? (CHECKED[String(value)] ?? String(value)) : String(value);

const isFilled = (value: unknown) => value !== null && value !== undefined && value !== '' && value !== false;

export const hasContent = (r: VisitRecord) =>
  Object.values(r.data ?? {}).some(isFilled) || (r.rows ?? []).some((row) => row.trim());

/** One filled-in form, to read. */
export function SavedRecord({ record, className }: { record: VisitRecord; className?: string }) {
  const spec = recordTemplate(record.templateKey, useBusinessType());
  const filled = spec.fields.filter((f) => isFilled(record.data?.[f.key]));
  const rows = (record.rows ?? []).filter((row) => row.trim());

  return (
    <div className={cn('rounded-lg border border-border bg-surface-container-low p-3 text-sm', className)}>
      <p className="mb-1.5 flex items-baseline justify-between gap-2 font-semibold text-on-surface">
        {spec.title}
        {record.updatedAt && (
          <span className="text-xs font-normal text-on-surface-variant">
            {new Date(record.updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {filled.map((f) => {
          const value = record.data![f.key];
          const unusual = outsideNormal(f, value);
          return (
            <div key={f.key} className={f.type === 'textarea' || f.type === 'boolean' ? 'col-span-2' : undefined}>
              <dt className="text-xs text-on-surface-variant">{f.label}</dt>
              <dd className={cn('whitespace-pre-wrap break-words text-on-surface', unusual && 'font-semibold text-danger')}>
                {shown(value, f.type)}
                {f.unit ? ` ${f.unit}` : ''}
                {unusual && <span className="block text-xs font-normal">Normal: {f.normalRange}</span>}
              </dd>
            </div>
          );
        })}
        {rows.length > 0 && (
          <div className="col-span-2">
            <dt className="text-xs text-on-surface-variant">{spec.repeatableRowsLabel ?? 'List'}</dt>
            {rows.map((row, i) => (
              <dd key={i} className="break-words text-on-surface">
                {row}
              </dd>
            ))}
          </div>
        )}
      </dl>
    </div>
  );
}

/** The medicine a doctor prescribed on a visit. For people who may read patient records. */
export function SavedPrescription({ visitId }: { visitId: string }) {
  const { data } = useQuery({
    queryKey: ['visit-prescription', visitId],
    queryFn: async () => rxToForm(await fetchApi(`/visits/${visitId}/prescription`, { expectedStatuses: [403] })).form,
    retry: false,
  });
  if (!data || (data.medications.length === 0 && !data.notes)) return null;
  return (
    <div className="rounded-lg border border-border bg-surface-container-low p-3 text-sm">
      <p className="mb-1.5 font-semibold text-on-surface">Prescription</p>
      <ul className="space-y-1.5">
        {data.medications.map((m, i) => (
          <li key={i} className="text-on-surface">
            <span className="font-medium">{[m.name, m.dosage].filter(Boolean).join(' ')}</span>
            <span className="block text-on-surface-variant">
              {[m.frequency, m.duration && `for ${m.duration}`, m.instructions].filter(Boolean).join(', ')}
            </span>
          </li>
        ))}
      </ul>
      {data.notes && <p className="mt-1.5 text-on-surface-variant">{data.notes}</p>}
    </div>
  );
}

/** What the doctor wrote on an earlier visit. */
function SavedNote({ visitId }: { visitId: string }) {
  const { data } = useQuery({
    queryKey: ['visit-note', visitId],
    queryFn: async () => noteToForm(await fetchApi(`/visits/${visitId}/clinical-note`, { expectedStatuses: [403] })).form,
    retry: false,
  });
  const parts = data ? describeNote(data).filter((p) => p.text) : [];
  if (parts.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-surface-container-low p-3 text-sm">
      <p className="mb-1.5 font-semibold text-on-surface">Consultation note</p>
      <dl className="space-y-1.5">
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="text-xs text-on-surface-variant">{p.label}</dt>
            <dd className="whitespace-pre-wrap break-words text-on-surface">{p.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Everything the team wrote and attached on a visit. Nothing at all when there is nothing. */
export function SavedRecords({
  visitId,
  empty,
  clinical,
}: {
  visitId: string;
  empty?: string;
  /** Also the doctor's note and prescription, for those who may read them. */
  clinical?: boolean;
}) {
  const records = useVisitRecords(visitId);
  const files = useVisitFiles(visitId);
  const written = (records.data ?? []).filter(hasContent);
  const attached = files.data ?? [];
  if (records.isPending || files.isPending) return null;
  if (!clinical && written.length === 0 && attached.length === 0) {
    return empty ? <p className="text-sm text-on-surface-variant">{empty}</p> : null;
  }
  return (
    <div className="flex flex-col gap-2">
      {clinical && <SavedNote visitId={visitId} />}
      {clinical && <SavedPrescription visitId={visitId} />}
      {written.map((r) => (
        <SavedRecord key={r.id} record={r} />
      ))}
      {attached.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {attached.map((f) => (
            <li key={f.id}>
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 max-w-52 items-center rounded-lg border border-border px-3 text-sm font-medium text-primary hover:underline"
              >
                <span className="truncate">{f.caption || (f.kind === 'PDF' ? 'Document' : 'Photo')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
