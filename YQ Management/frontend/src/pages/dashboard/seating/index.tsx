import { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, ScanLine } from 'lucide-react';
import AdminLayout from '@/components/AdminLayout';
import { useAuth } from '@/components/AuthContext';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { NewFinder } from '@/components/seating/NewFinder';
import { SeatingEditor } from '@/components/seating/SeatingEditor';
import { eventDay, wordsOf, type SeatingRow } from '@/components/seating/types';
import {
  Badge,
  Button,
  EmptyState,
  Notice,
  PageHeader,
  SectionCard,
  Spinner,
} from '@/components/ui';
import { fetchApi } from '@/lib/api';

/** Lists where people look themselves up: guests and tables, students and rooms, orders and counters. */
export default function SeatingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof router.query.list === 'string' ? router.query.list : null;
  const [adding, setAdding] = useState(false);
  const open = (list?: string) => void router.push({ pathname: router.pathname, query: list ? { list } : {} }, undefined, { shallow: true });
  const { data, error, refetch, isFetching } = useQuery<SeatingRow[] | null>({
    queryKey: ['seating', 'lists'],
    queryFn: () => fetchApi('/seating', { expectedStatuses: [403] }),
    enabled: Boolean(user) && !id,
    retry: false,
  });

  const lists = () => {
    if (error)
      return (error as { status?: number }).status === 403 ? (
        <Notice tone="info" title="You cannot open this page">
          {(error as Error).message}
        </Notice>
      ) : (
        <LoadProblem what="your lists" onRetry={() => void refetch()} retrying={isFetching} />
      );
    if (!data)
      return (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      );
    if (!data.length)
      return (
        <SectionCard>
          <EmptyState
            className="py-14"
            icon={<ScanLine />}
            title="Let people find their own place"
            description="Add a list and print the banner. People scan it, type their name or number, and see only what is theirs: a table at a wedding, a room and seat for an exam, a bus for a trip, or an order that is ready."
            action={
              <Button type="button" onClick={() => setAdding(true)}>
                <Plus className="size-4" />
                Make a finder
              </Button>
            }
          />
        </SectionCard>
      );
    return (
      <ul className="grid gap-3 lg:grid-cols-2">
        {data.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => open(p.id)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40 hover:bg-surface-container-low"
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-base font-semibold text-on-surface">{p.title}</span>
                  {!p.open && <Badge size="sm">Closed</Badge>}
                </span>
                <span className="mt-0.5 block text-sm text-on-surface-variant">{[wordsOf({ ...p, findBy: 'name' }).label, eventDay(p.eventDate)].filter(Boolean).join(', ')}</span>
                <span className="mt-0.5 block text-sm text-on-surface-variant">
                  {p.guests.toLocaleString()} on the list, {wordsOf({ ...p, findBy: 'name' }).spotCountText(p.tables)}
                  {p.location ? `, ${p.location.name}` : ''}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-outline" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <AdminLayout pageTitle="Finder">
      <Head>
        <title>Finder | Qmova</title>
      </Head>
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {id ? (
          <SeatingEditor key={id} id={id} onClose={() => open()} onOpen={open} />
        ) : (
          <>
            <PageHeader
              title="Finder"
              description="People scan your banner, type their name or number, and see their own table, room, bus or order."
              actions={
                data?.length ? (
                  <Button type="button" onClick={() => setAdding(true)}>
                    <Plus className="size-4" />
                    Make a finder
                  </Button>
                ) : undefined
              }
            />
            {lists()}
          </>
        )}
      </div>
      {adding && <NewFinder onClose={() => setAdding(false)} onMade={open} />}
    </AdminLayout>
  );
}
