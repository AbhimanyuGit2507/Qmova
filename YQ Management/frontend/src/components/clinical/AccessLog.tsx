import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Skeleton } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { accessLine, type AccessEntry } from '@/lib/clinical-forms';
import { useStaffNames } from '@/hooks/useStaffNames';
import { LoadProblem } from '../offline/LoadProblem';
import { formatDateTime } from '../visit-sheet/helpers';
import { Section } from '../visit-sheet/parts';

/** Who opened or changed this patient's clinical records. Render for owners and admins only. */
export function AccessLog({ customerId }: { customerId: string }) {
  const [all, setAll] = useState(false);
  const { data, isPending, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['clinical-access-log', customerId],
    queryFn: () => fetchApi<AccessEntry[]>(`/clinical/customers/${customerId}/access-log`),
  });
  const entries = Array.isArray(data) ? data : [];
  const nameOf = useStaffNames(entries.length > 0);
  if ((error as { status?: number } | null)?.status === 403) return null;

  return (
    <Section title="Who viewed this">
      {isError ? (
        <LoadProblem what="who viewed this" onRetry={() => void refetch()} retrying={isFetching} />
      ) : isPending ? (
        <Skeleton className="h-10 w-full" />
      ) : entries.length === 0 ? (
        <p className="text-sm text-on-surface-variant">Nobody has opened clinical records for this customer.</p>
      ) : (
        <>
          <ul className="divide-y divide-border rounded-lg border border-border text-sm">
            {(all ? entries : entries.slice(0, 5)).map((e, i) => (
              <li key={e.id ?? `${e.createdAt}-${i}`} className="flex flex-wrap justify-between gap-x-3 px-3 py-2">
                <span className="text-on-surface">
                  <strong className="font-semibold">{nameOf(e.userId, e.staffId)}</strong> {accessLine(e)}
                </span>
                <span className="text-on-surface-variant">{formatDateTime(e.createdAt)}</span>
              </li>
            ))}
          </ul>
          {entries.length > 5 && (
            <Button size="sm" variant="ghost" onClick={() => setAll((a) => !a)}>
              {all ? 'Show fewer' : `Show all ${entries.length}`}
            </Button>
          )}
        </>
      )}
    </Section>
  );
}
