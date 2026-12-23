import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@/components/LocationContext';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { SectionCard, SectionCardBody, SectionCardHeader, Skeleton } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { change, hourRange, weekLabel, type WeeklyReport } from '@/lib/weekly-report';

/** Last full week against the week before: the same numbers as the Monday email. */
export function LastWeek() {
  const { activeLocationId } = useLocation();
  const branch = activeLocationId && activeLocationId !== 'all' ? activeLocationId : null;
  const { data, isError, isFetching, refetch } = useQuery<WeeklyReport | null>({
    queryKey: ['analytics', 'weekly-report', branch],
    queryFn: () => fetchApi(`/analytics/weekly-report${branch ? `?locationId=${encodeURIComponent(branch)}` : ''}`),
    staleTime: 10 * 60_000,
  });

  if (isError && !data) return <LoadProblem what="last week" onRetry={() => void refetch()} retrying={isFetching} />;
  if (!data) return <Skeleton className="h-40 rounded-xl" />;

  const { current, previous } = data;
  const quiet = !current.served && !current.noShows;
  const minutes = (n: number | null) => (n === null ? 'Not measured' : `${n} min`);
  const facts = [
    { label: 'Served', value: String(current.served), note: change(current.served, previous.served) },
    { label: 'Typical wait', value: minutes(current.typicalWait), note: change(current.typicalWait, previous.typicalWait, 'min') },
    { label: 'Longest waits', value: minutes(current.longWait), note: '9 in 10 people waited less' },
    { label: 'No-shows', value: String(current.noShows), note: change(current.noShows, previous.noShows) },
    {
      label: 'Rating',
      value: current.rating === null ? 'No ratings' : `${current.rating} out of 5`,
      note: current.ratings ? `From ${current.ratings} rating${current.ratings === 1 ? '' : 's'}` : '',
    },
  ];

  return (
    <SectionCard>
      <SectionCardHeader title="Last week" description={weekLabel(data)} />
      <SectionCardBody>
        {quiet ? (
          <p className="text-sm text-on-surface-variant">No visits last week.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs font-medium text-on-surface-variant">{f.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-on-surface">{f.value}</dd>
                  {f.note && <dd className="mt-0.5 text-xs text-on-surface-variant">{f.note}</dd>}
                </div>
              ))}
            </dl>
            {(current.busiest || current.slowestService) && (
              <p className="mt-4 text-sm text-on-surface">
                {current.busiest &&
                  `Busiest: ${current.busiest.day}, ${hourRange(current.busiest.hour)} (${current.busiest.people} ${current.busiest.people === 1 ? 'person' : 'people'}). `}
                {current.slowestService &&
                  `Longest wait: ${current.slowestService.name}, typically ${current.slowestService.typicalWait} min.`}
              </p>
            )}
          </>
        )}
      </SectionCardBody>
    </SectionCard>
  );
}
