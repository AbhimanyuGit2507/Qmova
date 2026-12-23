import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { describeSnapshot, recordName, type EarlierVersion } from '@/lib/clinical-forms';
import { useStaffNames } from '@/hooks/useStaffNames';
import { LoadProblem } from '../offline/LoadProblem';
import { formatDateTime } from '../visit-sheet/helpers';
import { Section } from '../visit-sheet/parts';

/** What the clinical records of this visit said before each change. */
export function EarlierVersions({ visitId }: { visitId: string }) {
  const [open, setOpen] = useState(false);
  const { data, isPending, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['clinical-history', visitId],
    queryFn: () => fetchApi<EarlierVersion[]>(`/clinical/visits/${visitId}/clinical-history`),
    enabled: open,
    staleTime: 0,
  });
  const nameOf = useStaffNames(open);
  if ((error as { status?: number } | null)?.status === 403) return null;
  const versions = Array.isArray(data) ? data : [];

  return (
    <Section
      title="Earlier versions"
      action={
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'Show'}
        </Button>
      }
    >
      {open &&
        (isError ? (
          <LoadProblem what="earlier versions" onRetry={() => void refetch()} retrying={isFetching} />
        ) : isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : versions.length === 0 ? (
          <p className="text-sm text-on-surface-variant">Nothing was changed after it was first saved.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {versions.map((v, i) => (
              <li key={v.id ?? `${v.createdAt}-${i}`}>
                <details className="rounded-lg border border-border px-3 py-1">
                  <summary className="flex min-h-10 cursor-pointer flex-wrap items-center gap-x-2 text-sm font-medium text-on-surface">
                    {recordName(v.recordType)}
                    <span className="font-normal text-on-surface-variant">
                      {formatDateTime(v.createdAt)} · {nameOf(v.authorUserId, v.authorStaffId)}
                    </span>
                  </summary>
                  <dl className="space-y-2 pb-2 text-sm">
                    {describeSnapshot(v).map((p) => (
                      <div key={p.label}>
                        <dt className="font-semibold text-on-surface-variant">{p.label}</dt>
                        <dd className="whitespace-pre-wrap break-words text-on-surface">{p.text}</dd>
                      </div>
                    ))}
                    {describeSnapshot(v).length === 0 && <p>This version was empty.</p>}
                  </dl>
                </details>
              </li>
            ))}
          </ul>
        ))}
    </Section>
  );
}
