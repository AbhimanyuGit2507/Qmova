import { useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Search, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { readPeople } from '@/lib/people-list';
import { LoadProblem } from '../offline/LoadProblem';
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
  SectionCard,
  SectionCardBody,
  Select,
  SelectItem,
  Spinner,
  Textarea,
} from '../ui';
import { PERSON_SOURCE, PERSON_STATUS, when, type Person } from './types';

/** The same as the server allows in one go. */
const IMPORT_MAX = 5000;

interface PeoplePage {
  rows: Person[];
  total: number;
  pageSize: number;
  counts: Record<string, number>;
}

const lines = (n: number) => (n === 1 ? '1 line' : `${n.toLocaleString()} lines`);

export function PeopleTab({ canChange }: { canChange: boolean }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState<'one' | 'list' | null>(null);
  const [looking, setLooking] = useState<string | null>(null);
  const query = new URLSearchParams({ search, status: status === 'all' ? '' : status, page: String(page) });
  const { data, isError, refetch, isFetching } = useQuery<PeoplePage | null>({
    queryKey: ['news', 'people', search, status, page],
    queryFn: () => fetchApi(`/email-news/contacts?${query}`),
    placeholderData: keepPreviousData,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['news'] });
  if (isError) return <LoadProblem what="your list" onRetry={() => void refetch()} retrying={isFetching} />;
  const all = Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" aria-hidden />
          <Input
            type="search"
            aria-label="Search by name or email"
            placeholder="Search by name or email"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          aria-label="Show"
          className="lg:w-60"
          value={status}
          onValueChange={(v) => {
            setStatus(v ?? 'all');
            setPage(1);
          }}
        >
          <SelectItem value="all">{`Everyone (${all})`}</SelectItem>
          {Object.entries(PERSON_STATUS).map(([id, s]) => (
            <SelectItem key={id} value={id}>
              {`${s.label} (${data?.counts[id] ?? 0})`}
            </SelectItem>
          ))}
        </Select>
        {canChange && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setAdding('list')}>
              <Upload className="size-4" />
              Add a list
            </Button>
            <Button type="button" onClick={() => setAdding('one')}>
              <Plus className="size-4" />
              Add person
            </Button>
          </div>
        )}
      </div>

      <SectionCard>
        <SectionCardBody className="p-0">
          {!data ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : data.rows.length === 0 ? (
            <EmptyState
              icon={<Users />}
              title={all ? 'Nobody found' : 'Nobody on your list yet'}
              description={
                all
                  ? 'Try another name, or show everyone.'
                  : 'Turn on the box under "Joining", then customers can sign up when they book. You can also add people who said yes to you.'
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {data.rows.map((p) => {
                const s = PERSON_STATUS[p.status];
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setLooking(p.id)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-container-low"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-on-surface">{p.name || p.email}</span>
                        <span className="block truncate text-xs text-on-surface-variant">
                          {p.name ? `${p.email}. ` : ''}
                          {PERSON_SOURCE[p.source] ?? ''}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge tone={s?.tone} size="sm">
                          {s?.label ?? p.status}
                        </Badge>
                        <ChevronRight className="size-4 text-outline" aria-hidden />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-on-surface-variant">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Back
          </Button>
          Page {page} of {pages}
          <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
      {adding === 'one' && <AddPerson onClose={() => setAdding(null)} onDone={refresh} />}
      {adding === 'list' && <AddList onClose={() => setAdding(null)} onDone={refresh} />}
      {looking && <PersonDialog id={looking} canChange={canChange} onClose={() => setLooking(null)} onDone={refresh} />}
    </div>
  );
}

/** How they said yes, and that they did. The law asks a business to be able to show both. */
function Proof({ how, setHow, agreed, setAgreed }: { how: string; setHow: (v: string) => void; agreed: boolean; setAgreed: (v: boolean) => void }) {
  return (
    <>
      <Field label="How did they agree?" hint="We keep this as proof, for example: signed the list at the front desk in May." required>
        <Input required minLength={3} maxLength={500} value={how} onChange={(e) => setHow(e.target.value)} />
      </Field>
      <label className="flex cursor-pointer items-start gap-3 text-sm text-on-surface">
        <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        They agreed to get news and offers from us by email. Being a customer is not enough.
      </label>
    </>
  );
}

function AddPerson({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [how, setHow] = useState('');
  const [agreed, setAgreed] = useState(false);
  const save = useMutation({
    mutationFn: () => fetchApi('/email-news/contacts', { method: 'POST', body: JSON.stringify({ email, name: name || undefined, how, agreed }) }),
    onSuccess: () => {
      onDone();
      toast.success('Added');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="md" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Add a person</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <DialogBody className="space-y-4">
          <Field label="Email" required>
            <Input type="email" required autoFocus maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Name">
            <Input maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Proof {...{ how, setHow, agreed, setAgreed }} />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            Add person
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

interface Imported {
  added: number;
  known: number;
  blocked: number;
  wrong: number;
}

function AddList({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [how, setHow] = useState('');
  const [agreed, setAgreed] = useState(false);
  const { people, without } = readPeople(text);
  const save = useMutation({
    mutationFn: async () => {
      const sum: Imported = { added: 0, known: 0, blocked: 0, wrong: 0 };
      for (let i = 0; i < people.length; i += IMPORT_MAX) {
        const res = await fetchApi<Imported>('/email-news/contacts/import', {
          method: 'POST',
          body: JSON.stringify({ rows: people.slice(i, i + IMPORT_MAX), how, agreed }),
        });
        for (const k of Object.keys(sum) as (keyof Imported)[]) sum[k] += res?.[k] ?? 0;
      }
      return sum;
    },
    onSettled: onDone,
    onError: (err: Error) => toast.error(err.message),
  });
  const done = save.data;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="lg" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{done ? `${done.added.toLocaleString()} added` : 'Add a list'}</DialogTitle>
      </DialogHeader>
      {done ? (
        <>
          <DialogBody className="space-y-1.5 text-sm text-on-surface">
            {done.added > 0 && <p>They get your next email.</p>}
            {done.known > 0 && <p>{done.known.toLocaleString()} were on your list before. Whoever stopped your news stays off.</p>}
            {done.blocked > 0 && <p>{done.blocked.toLocaleString()} left out, because emails to them came back before.</p>}
            {done.wrong + without > 0 && <p>{lines(done.wrong + without)} had no working address.</p>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <DialogBody className="space-y-4">
            <Notice tone="info">Lists that were bought or found online are not allowed. They hurt your name with every mail program.</Notice>
            <input
              ref={file}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                if (picked) setText(await picked.text());
                e.target.value = '';
              }}
            />
            <Button type="button" variant="outline" onClick={() => file.current?.click()}>
              <Upload className="size-4" />
              Choose a CSV file
            </Button>
            <Field label="Or paste addresses" hint="One person on each line. A name next to the address is fine.">
              <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'thandi@example.com, Thandi Mokoena'} />
            </Field>
            {text.trim() && (
              <p className="text-sm text-on-surface" aria-live="polite">
                <strong className="font-semibold">{people.length.toLocaleString()}</strong> addresses found
                {without > 0 ? `, ${lines(without)} without one` : ''}.
                {people[0] && ` The first is ${people[0].name ? `${people[0].name}, ` : ''}${people[0].email}.`}
              </p>
            )}
            <Proof {...{ how, setHow, agreed, setAgreed }} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending} disabled={people.length === 0}>
              Add {people.length ? people.length.toLocaleString() : ''} people
            </Button>
          </DialogFooter>
        </form>
      )}
    </Dialog>
  );
}

const ACTION: Record<string, string> = {
  ASKED: 'Signed up',
  ADDED: 'Added',
  CONFIRMED: 'Confirmed',
  UNSUBSCRIBED: 'Stopped',
  BOUNCED: 'Emails came back',
  COMPLAINED: 'Marked an email as spam',
};

interface History {
  contact: Person;
  events: { id: string; action: string; source: string; wording: string | null; note: string | null; createdAt: string }[];
  emails: { id: string; status: string; sentAt: string | null; campaign: { name: string } | null }[];
}

function PersonDialog({ id, canChange, onClose, onDone }: { id: string; canChange: boolean; onClose: () => void; onDone: () => void }) {
  const { data } = useQuery<History | null>({ queryKey: ['news', 'person', id], queryFn: () => fetchApi(`/email-news/contacts/${id}`) });
  const stop = useMutation({
    mutationFn: () => fetchApi(`/email-news/contacts/${id}/stop`, { method: 'POST' }),
    onSuccess: () => {
      onDone();
      toast.success('They do not get your news any more');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const c = data?.contact;
  const s = c && PERSON_STATUS[c.status];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="md" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{c ? c.name || c.email : 'Loading'}</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-5">
        {!data || !c ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm text-on-surface">
              {c.name && c.email}
              <Badge tone={s?.tone} size="sm">
                {s?.label}
              </Badge>
            </div>
            <section aria-label="What they agreed to">
              <h3 className="mb-2 text-sm font-semibold text-on-surface">What they agreed to</h3>
              <ul className="space-y-2.5">
                {data.events.map((e) => (
                  <li key={e.id} className="text-sm text-on-surface">
                    {ACTION[e.action] ?? e.action}
                    <span className="block text-xs text-on-surface-variant">
                      {when(e.createdAt)}. {PERSON_SOURCE[e.source] ?? ''}
                      {e.wording ? `: "${e.wording}"` : ''}
                      {e.note ? ` (${e.note})` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            {data.emails.length > 0 && (
              <section aria-label="Emails">
                <h3 className="mb-2 text-sm font-semibold text-on-surface">Emails</h3>
                <ul className="space-y-1.5 text-sm text-on-surface">
                  {data.emails.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3">
                      <span className="truncate">{e.campaign?.name}</span>
                      <span className="shrink-0 text-xs text-on-surface-variant">{e.sentAt ? when(e.sentAt) : 'Not sent'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </DialogBody>
      {canChange && c && ['SUBSCRIBED', 'PENDING'].includes(c.status) && (
        <DialogFooter>
          <Button type="button" variant="outline" loading={stop.isPending} onClick={() => stop.mutate()}>
            They asked to stop
          </Button>
        </DialogFooter>
      )}
    </Dialog>
  );
}
