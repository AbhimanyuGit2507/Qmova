import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { Badge, Button, MetricTile, Notice, Spinner, Tabs } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { BannerTab } from './BannerTab';
import { GuestsTab } from './GuestsTab';
import { SettingsTab } from './SettingsTab';
import { TablesTab } from './TablesTab';
import { printLists } from './print';
import { eventDay, heads, people, type SeatingList } from './types';

export interface TabProps {
  list: SeatingList;
  /** Sends a change and shows the list as it is afterwards. */
  send: (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) => Promise<AnyFixMe>;
  busy: boolean;
}

const TABS = [
  { id: 'guests', label: 'Guests' },
  { id: 'tables', label: 'Tables' },
  { id: 'banner', label: 'Banner' },
  { id: 'settings', label: 'Settings' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function SeatingEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('guests');
  const key = useMemo(() => ['seating', id], [id]);
  const { data, error, refetch, isFetching } = useQuery<SeatingList | null>({
    queryKey: key,
    queryFn: () => fetchApi(`/seating/${id}`, { expectedStatuses: [403, 404] }),
    retry: false,
  });
  // Guests say "We are here" on their phones: the list keeps up by itself.
  const live = useQuery<{ updatedAt: string; arrived: Record<string, string> } | null>({
    queryKey: ['seating', id, 'arrivals'],
    queryFn: () => fetchApi(`/seating/${id}/arrivals`),
    enabled: Boolean(data),
    refetchInterval: 8000,
  });
  const changedAt = live.data?.updatedAt;
  useEffect(() => {
    // Somebody else at the door changed the list.
    if (changedAt && data && new Date(changedAt) > new Date(data.updatedAt)) void refetch();
  }, [changedAt, data, refetch]);
  const list = useMemo(
    () => (data && live.data ? { ...data, guests: data.guests.map((g) => ({ ...g, arrivedAt: live.data!.arrived[g.id] ?? null })) } : data),
    [data, live.data],
  );

  const change = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: object }) =>
      fetchApi(`/seating/${id}${path}`, { method, ...(body && { body: JSON.stringify(body) }) }),
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ['seating', 'lists'] })]);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const send: TabProps['send'] = (path, method, body) => change.mutateAsync({ path, method, body });

  if (error)
    return (error as { status?: number }).status === 404 ? (
      <Notice tone="info" title="This list does not exist any more" action={<Button onClick={onClose}>All events</Button>} />
    ) : (
      <LoadProblem what="this guest list" onRetry={() => void refetch()} retrying={isFetching} />
    );
  if (!list)
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );

  const total = heads(list.guests);
  const seated = heads(list.guests.filter((g) => g.tableId));
  const here = heads(list.guests.filter((g) => g.arrivedAt));
  const seats = list.tables.reduce((n, t) => n + t.seats, 0);
  const props = { list, send, busy: change.isPending };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Button type="button" variant="ghost" size="sm" className="-ml-3" onClick={onClose}>
          <ArrowLeft className="size-4" />
          All events
        </Button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-on-surface sm:text-2xl">
              {list.title}
              {!list.open && <Badge>Closed</Badge>}
            </h1>
            <p className="mt-0.5 text-sm text-on-surface-variant">{[eventDay(list.eventDate), list.subtitle].filter(Boolean).join(', ') || 'No date yet'}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={!list.guests.length} onClick={() => printLists(list)}>
              <Printer className="size-4" />
              Print guest list
            </Button>
            <Button variant="outline" nativeButton={false} render={<a href={list.url} target="_blank" rel="noreferrer" />}>
              <ExternalLink className="size-4" />
              See what guests see
            </Button>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile label="Guests" value={total.toLocaleString()} sublabel="with everyone they bring" />
        <MetricTile label="Have a table" value={seated.toLocaleString()} sublabel={total > seated ? `${people(total - seated)} without one` : total ? 'everyone has one' : 'add your guests first'} />
        <MetricTile label="Seats left" value={Math.max(0, seats - seated).toLocaleString()} sublabel={`of ${seats.toLocaleString()} at ${list.tables.length} tables`} />
        <MetricTile label="Here now" value={here.toLocaleString()} sublabel={total ? `${Math.round((here / total) * 100)}% of everyone` : 'on the day'} />
      </div>
      <Tabs<Tab> value={tab} onChange={setTab} items={TABS} />
      {tab === 'guests' && <GuestsTab {...props} />}
      {tab === 'tables' && <TablesTab {...props} />}
      {tab === 'banner' && <BannerTab {...props} />}
      {tab === 'settings' && <SettingsTab {...props} onDeleted={onClose} />}
    </div>
  );
}
