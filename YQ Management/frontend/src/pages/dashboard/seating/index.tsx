import { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, ScanLine } from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '@/components/AdminLayout';
import { useAuth } from '@/components/AuthContext';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { SeatingEditor } from '@/components/seating/SeatingEditor';
import { eventDay, type SeatingRow } from '@/components/seating/types';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Notice,
  PageHeader,
  SectionCard,
  Spinner,
} from '@/components/ui';
import { fetchApi } from '@/lib/api';

/** Guest lists with tables. Guests scan a banner, type their name and see where they sit. */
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
        <LoadProblem what="your guest lists" onRetry={() => void refetch()} retrying={isFetching} />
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
            title="Let guests find their own table"
            description="Add your guest list and tables, then print the banner. Guests scan it, type their name and see where they and their family sit. For weddings, dinners, prize-givings and any event with fixed seats."
            action={
              <Button type="button" onClick={() => setAdding(true)}>
                <Plus className="size-4" />
                Add an event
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
                <span className="mt-0.5 block text-sm text-on-surface-variant">{eventDay(p.eventDate) ?? 'No date yet'}</span>
                <span className="mt-0.5 block text-sm text-on-surface-variant">
                  {p.guests} on the list, {p.tables} {p.tables === 1 ? 'table' : 'tables'}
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
    <AdminLayout pageTitle="Table finder">
      <Head>
        <title>Table finder | Qmova</title>
      </Head>
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {id ? (
          <SeatingEditor key={id} id={id} onClose={() => open()} />
        ) : (
          <>
            <PageHeader
              title="Table finder"
              description="Guests scan the banner, type their name and see where they and their family sit."
              actions={
                data?.length ? (
                  <Button type="button" onClick={() => setAdding(true)}>
                    <Plus className="size-4" />
                    Add an event
                  </Button>
                ) : undefined
              }
            />
            {lists()}
          </>
        )}
      </div>
      {adding && <NewEvent onClose={() => setAdding(false)} onMade={open} />}
    </AdminLayout>
  );
}

function NewEvent({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const [form, setForm] = useState({ title: '', eventDate: '', tables: '10', seats: '10' });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const save = useMutation({
    mutationFn: () =>
      fetchApi<{ id: string }>('/seating', {
        method: 'POST',
        body: JSON.stringify({ title: form.title, eventDate: form.eventDate || null, tables: Number(form.tables) || 0, seats: Number(form.seats) || 10 }),
      }),
    onSuccess: (res) => {
      onClose();
      if (res) onMade(res.id);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Add an event</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <DialogBody className="space-y-4">
          <Field label="Name of the event" hint="Guests see this, for example: Priya and Ravi's wedding." required>
            <Input required autoFocus maxLength={120} value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Day" hint="The page for guests closes by itself a few days later.">
            <Input type="date" value={form.eventDate} onChange={set('eventDate')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tables">
              <Input type="number" min={0} max={300} value={form.tables} onChange={set('tables')} />
            </Field>
            <Field label="Seats at each">
              <Input type="number" min={1} max={500} value={form.seats} onChange={set('seats')} />
            </Field>
          </div>
          <p className="text-[0.8125rem] text-on-surface-variant">You can change every table later, and tables in your guest list are added by themselves.</p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Add event
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
