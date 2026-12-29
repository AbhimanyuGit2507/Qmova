import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, ExternalLink, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { Badge, Button, MetricTile, Notice, Spinner, Tabs } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { BannerTab } from './BannerTab';
import { CopyDialog } from './CopyDialog';
import { GuestsTab } from './GuestsTab';
import { RepliesTab } from './RepliesTab';
import { SettingsTab } from './SettingsTab';
import { TablesTab } from './TablesTab';
import { printLists } from './print';
import { eventDay, heads, people, wordsOf, type SeatingList } from './types';

export interface TabProps {
  list: SeatingList;
  /** Sends a change and shows the list as it is afterwards. */
  send: (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) => Promise<AnyFixMe>;
  busy: boolean;
  /** The hosts, on their private link: no settings and no notes of the team. */
  host?: boolean;
}

type Tab = 'guests' | 'tables' | 'replies' | 'banner' | 'settings';

/** One list with its people and places, for the team or, with a key, for the hosts. */
export function SeatingEditor({ id, hostKey, onClose, onOpen }: { id: string; hostKey?: string; onClose?: () => void; onOpen?: (id: string) => void }) {
  const host = Boolean(hostKey);
  const base = host ? '/seat-host' : `/seating/${id}`;
  const headers = useMemo(() => (hostKey ? { 'x-host-key': hostKey } : undefined), [hostKey]);
  const [copying, setCopying] = useState(false);
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('guests');
  const key = useMemo(() => ['seating', id], [id]);
  const { data, error, refetch, isFetching } = useQuery<SeatingList | null>({
    queryKey: key,
    queryFn: () => fetchApi(base, { headers, expectedStatuses: [403, 404] }),
    retry: false,
  });
  // Guests say "We are here" on their phones: the list keeps up by itself.
  const live = useQuery<{ updatedAt: string; arrived: Record<string, string> } | null>({
    queryKey: ['seating', id, 'arrivals'],
    queryFn: () => fetchApi(`${base}/arrivals`, { headers, expectedStatuses: [403, 404] }),
    enabled: Boolean(data),
    refetchInterval: 8000,
  });
  const changedAt = live.data?.updatedAt;
  const stopped = (live.error as { status?: number } | null)?.status === 403;
  useEffect(() => {
    // Somebody else at the door changed the list.
    if (changedAt && data && new Date(changedAt) > new Date(data.updatedAt)) void refetch();
    // Or the link of the hosts was switched off.
    if (stopped) void refetch();
  }, [changedAt, data, stopped, refetch]);
  const list = useMemo(
    () => (data && live.data ? { ...data, guests: data.guests.map((g) => ({ ...g, arrivedAt: live.data!.arrived[g.id] ?? null })) } : data),
    [data, live.data],
  );

  const change = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: object }) =>
      fetchApi(`${base}${path}`, { method, headers, ...(body && { body: JSON.stringify(body) }) }),
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ['seating', 'lists'] })]);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const send: TabProps['send'] = (path, method, body) => change.mutateAsync({ path, method, body });

  if (error && (error as { status?: number }).status === 403) return <Notice tone="info" title={(error as Error).message} />;
  if (error)
    return (error as { status?: number }).status === 404 ? (
      <Notice tone="info" title="This list does not exist any more" action={onClose && <Button onClick={onClose}>All lists</Button>} />
    ) : (
      <LoadProblem what="this list" onRetry={() => void refetch()} retrying={isFetching} />
    );
  if (!list)
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );

  const w = wordsOf(list);
  const total = heads(list.guests);
  const seated = heads(list.guests.filter((g) => g.tableId));
  const here = heads(list.guests.filter((g) => g.arrivedAt));
  const seats = list.tables.reduce((n, t) => n + t.seats, 0);
  const ready = list.guests.filter((g) => g.readyAt && !g.arrivedAt).length;
  const silent = list.guests.filter((g) => !g.reply).length;
  const props = { list, send, busy: change.isPending, host };
  const tabs: { id: Tab; label: string }[] = [
    { id: 'guests', label: w.People },
    { id: 'tables', label: w.Spots },
    ...(w.replies ? [{ id: 'replies' as const, label: 'Replies and meals' }] : []),
    { id: 'banner', label: 'Banner and links' },
    ...(host ? [] : [{ id: 'settings' as const, label: 'Settings' }]),
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {onClose && (
          <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={onClose}>
            <ArrowLeft className="size-4" />
            All lists
          </Button>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-on-surface sm:text-2xl">
              {list.title}
              {!list.open && <Badge>Closed</Badge>}
            </h1>
            <p className="mt-0.5 text-sm text-on-surface-variant">{[eventDay(list.eventDate), list.subtitle].filter(Boolean).join(', ') || (w.ready ? 'Always open' : 'No date yet')}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={!list.guests.length} onClick={() => printLists(list)}>
              <Printer className="size-4" />
              Print the list
            </Button>
            {onOpen && (
              <Button type="button" variant="outline" onClick={() => setCopying(true)}>
                <Copy className="size-4" />
                Copy
              </Button>
            )}
            <Button variant="outline" nativeButton={false} render={<a href={list.url} target="_blank" rel="noreferrer" />}>
              <ExternalLink className="size-4" />
              See what {w.ready ? 'customers' : w.people} see
            </Button>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label={list.replies ? 'Expected' : w.People}
          value={total.toLocaleString()}
          sublabel={list.replies && silent ? `${silent.toLocaleString()} did not answer yet` : w.group ? 'with everyone they bring' : 'on the list'}
        />
        {w.ready ? (
          <>
            <MetricTile label="Not ready yet" value={(list.guests.length - ready - here).toLocaleString()} />
            <MetricTile label="Ready to collect" value={ready.toLocaleString()} />
            <MetricTile label="Collected" value={here.toLocaleString()} />
          </>
        ) : (
          <>
            <MetricTile
              label={`Have a ${w.spot}`}
              value={seated.toLocaleString()}
              sublabel={total > seated ? `${people(total - seated)} without one` : total ? 'everyone has one' : `add your ${w.people} first`}
            />
            <MetricTile label="Seats left" value={Math.max(0, seats - seated).toLocaleString()} sublabel={`of ${seats.toLocaleString()} in ${w.spotCountText(list.tables.length)}`} />
            <MetricTile label="Here now" value={here.toLocaleString()} sublabel={total ? `${Math.round((here / total) * 100)}% of everyone` : 'on the day'} />
          </>
        )}
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} items={tabs} />
      {tab === 'guests' && <GuestsTab {...props} />}
      {tab === 'tables' && <TablesTab {...props} />}
      {tab === 'replies' && <RepliesTab {...props} />}
      {tab === 'banner' && <BannerTab {...props} />}
      {tab === 'settings' && <SettingsTab {...props} onDeleted={() => onClose?.()} />}
      {copying && onOpen && <CopyDialog list={list} send={send} busy={change.isPending} onClose={() => setCopying(false)} onMade={onOpen} />}
    </div>
  );
}
