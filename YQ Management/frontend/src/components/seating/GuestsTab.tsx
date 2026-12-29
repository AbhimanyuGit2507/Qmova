import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Armchair, Check, Plus, Search, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  ConfirmDialog,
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
  Select,
  SelectItem,
  Textarea,
} from '@/components/ui';
import { groupBySurname, readGuests } from '@/lib/guest-list';
import type { TabProps } from './SeatingEditor';
import { heads, people, type Guest, type SeatingList } from './types';

const SHOW = 60;
const MAX = 3000;
const NONE = 'none';
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function GuestsTab({ list, send, busy }: TabProps) {
  const [search, setSearch] = useState('');
  const [show, setShow] = useState('all');
  const [most, setMost] = useState(SHOW);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Guest | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [party, setParty] = useState<string | null>(null);
  const typed = useDeferredValue(search);
  const tables = useMemo(() => new Map(list.tables.map((t) => [t.id, t])), [list.tables]);
  const rows = useMemo(() => {
    const words = plain(typed).split(/\s+/).filter(Boolean);
    return list.guests.filter((g) => {
      if (show === NONE ? g.tableId : show === 'here' ? !g.arrivedAt : show === 'away' ? g.arrivedAt : show !== 'all' && g.tableId !== show) return false;
      const text = plain(`${g.name} ${g.party ?? ''} ${tables.get(g.tableId ?? '')?.name ?? ''}`);
      return words.every((w) => text.includes(w));
    });
  }, [list.guests, typed, show, tables]);
  const unseated = list.guests.filter((g) => !g.tableId);
  const chosen = list.guests.filter((g) => picked.has(g.id));
  const ids = chosen.map((g) => g.id);
  const mark = (g: Guest) => void send('/guests/change', 'POST', { ids: [g.id], arrived: !g.arrivedAt }).catch(() => {});
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const many = async (body: object, done: string) => {
    await send('/guests/change', 'POST', { ids, ...body });
    setPicked(new Set());
    toast.success(done);
  };
  const seatAll = async () => {
    const res = await send('/seat-everyone', 'POST');
    if (res.left) toast.warning(`${people(res.left)} did not fit. Add a table or more seats.`);
    else toast.success('Everyone has a table. Families sit together.');
  };

  if (!list.guests.length)
    return (
      <>
        <SectionCard>
          <EmptyState
            className="py-14"
            icon={<Users />}
            title="Add your guests"
            description="Copy the list from Excel, Google Sheets or a message, or choose a file. A column for the family and one for the table are enough."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" onClick={() => setImporting(true)}>
                  <Upload className="size-4" />
                  Add a list
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditing('new')}>
                  <Plus className="size-4" />
                  Add one guest
                </Button>
              </div>
            }
          />
        </SectionCard>
        {importing && <ImportDialog list={list} send={send} busy={busy} onClose={() => setImporting(false)} />}
        {editing && <GuestDialog guest={null} {...{ list, send, busy }} onClose={() => setEditing(null)} />}
      </>
    );

  return (
    <div className="space-y-4">
      {unseated.length > 0 && list.tables.length > 0 && (
        <Notice
          tone="info"
          icon={<Armchair />}
          title={`${people(heads(unseated))} without a table`}
          action={
            <Button type="button" size="sm" loading={busy} onClick={() => void seatAll().catch(() => {})}>
              Seat them for me
            </Button>
          }
        >
          Families stay together, and nobody who has a table is moved.
        </Notice>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" aria-hidden />
          <Input
            type="search"
            aria-label="Search by name, family or table"
            placeholder="Search by name, family or table"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setMost(SHOW);
            }}
          />
        </div>
        <Select aria-label="Show" className="lg:w-56" value={show} onValueChange={(v) => setShow(v ?? 'all')}>
          <SelectItem value="all">{`Everyone (${list.guests.length})`}</SelectItem>
          <SelectItem value={NONE}>{`Without a table (${unseated.length})`}</SelectItem>
          <SelectItem value="away">Not here yet</SelectItem>
          <SelectItem value="here">Here now</SelectItem>
          {list.tables.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name}
            </SelectItem>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setImporting(true)}>
            <Upload className="size-4" />
            Add a list
          </Button>
          <Button type="button" onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Add guest
          </Button>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-col gap-3 rounded-xl border border-primary/30 bg-card p-3 shadow-md sm:flex-row sm:items-center">
          <p className="px-1 text-sm font-medium text-on-surface sm:flex-1" role="status">
            {people(chosen.length)} chosen
          </p>
          <Select
            aria-label="Move to a table"
            className="sm:w-52"
            placeholder="Move to a table"
            value={null}
            onValueChange={(v) => void many({ tableId: v === NONE ? null : v }, 'Moved').catch(() => {})}
          >
            {list.tables.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
            <SelectItem value={NONE}>No table</SelectItem>
          </Select>
          <Button type="button" variant="outline" onClick={() => setParty(chosen.find((g) => g.party)?.party ?? '')}>
            Same family
          </Button>
          <Button type="button" variant="destructive-soft" onClick={() => setRemoving(true)}>
            Remove
          </Button>
          <Button type="button" variant="ghost" onClick={() => setPicked(new Set())}>
            Clear
          </Button>
        </div>
      )}

      <SectionCard>
        {rows.length === 0 ? (
          <EmptyState icon={<Search />} title="Nobody found" description="Try part of the name, or show everyone." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.slice(0, most).map((g) => {
              const table = tables.get(g.tableId ?? '');
              return (
                <li key={g.id} className="flex items-center gap-1 pl-2 pr-3 transition-colors hover:bg-surface-container-low sm:pr-4">
                  <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                    <input type="checkbox" className="size-4 accent-primary" aria-label={`Choose ${g.name}`} checked={picked.has(g.id)} onChange={() => toggle(g.id)} />
                  </label>
                  <button type="button" onClick={() => setEditing(g)} className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-on-surface">
                        {g.name}
                        {g.extra > 0 && <span className="font-normal text-on-surface-variant"> and {g.extra} more</span>}
                      </span>
                      {(g.party || g.note) && <span className="block truncate text-xs text-on-surface-variant">{[g.party, g.note].filter(Boolean).join(', ')}</span>}
                    </span>
                    <span className={`shrink-0 text-right text-sm ${table ? 'text-on-surface' : 'text-warning'}`}>
                      {table?.name ?? 'No table'}
                      {g.seat && <span className="block text-xs text-on-surface-variant">Seat {g.seat}</span>}
                    </span>
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    variant={g.arrivedAt ? 'success' : 'outline'}
                    aria-pressed={Boolean(g.arrivedAt)}
                    aria-label={g.arrivedAt ? `${g.name} is here` : `Check in ${g.name}`}
                    className="ml-2 min-h-11 w-20 sm:w-24"
                    onClick={() => mark(g)}
                  >
                    {g.arrivedAt ? (
                      <>
                        <Check className="size-4" /> Here
                      </>
                    ) : (
                      'Check in'
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > most && (
          <div className="border-t border-border p-3 text-center">
            <Button type="button" variant="ghost" onClick={() => setMost(most + 200)}>
              Show more ({rows.length - most} left)
            </Button>
          </div>
        )}
      </SectionCard>

      {importing && <ImportDialog list={list} send={send} busy={busy} onClose={() => setImporting(false)} />}
      {editing && <GuestDialog key={editing === 'new' ? 'new' : editing.id} guest={editing === 'new' ? null : editing} {...{ list, send, busy }} onClose={() => setEditing(null)} />}
      {party !== null && (
        <Dialog open onOpenChange={(open) => !open && setParty(null)} size="sm">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void many({ party: party || null }, 'Saved')
                .then(() => setParty(null))
                .catch(() => {});
            }}
          >
            <DialogTitle>Put {people(chosen.length)} in one family</DialogTitle>
            <Field label="Name of the family or group" hint="Each of them sees where the others sit.">
              <Input autoFocus maxLength={120} value={party} onChange={(e) => setParty(e.target.value)} placeholder="Patel family" />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setParty(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      <ConfirmDialog
        open={removing}
        title={`Remove ${people(chosen.length)}?`}
        confirmLabel="Remove"
        danger
        loading={busy}
        onClose={() => setRemoving(false)}
        onConfirm={() =>
          void send('/guests/remove', 'POST', { ids })
            .then(() => {
              setPicked(new Set());
              setRemoving(false);
            })
            .catch(() => {})
        }
      >
        They will not find themselves on the page for guests any more.
      </ConfirmDialog>
    </div>
  );
}

function GuestDialog({ guest, list, send, busy, onClose }: TabProps & { guest: Guest | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: guest?.name ?? '',
    party: guest?.party ?? '',
    tableId: guest?.tableId ?? NONE,
    seat: guest?.seat ?? '',
    extra: String(guest?.extra ?? 0),
    note: guest?.note ?? '',
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const families = [...new Set(list.guests.map((g) => g.party).filter(Boolean))] as string[];
  const save = async () => {
    const body = { ...form, extra: Number(form.extra) || 0, tableId: form.tableId === NONE ? null : form.tableId };
    await (guest ? send(`/guests/${guest.id}`, 'PATCH', body) : send('/guests', 'POST', body));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{guest ? guest.name : 'Add a guest'}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => {});
        }}
      >
        <DialogBody className="space-y-4">
          <Field label="Name" required>
            <Input required autoFocus={!guest} maxLength={120} value={form.name} onChange={set('name')} />
          </Field>
          <Field label="Family or group" hint="Guests with the same family see each other's tables.">
            <Input maxLength={120} list="seating-families" value={form.party} onChange={set('party')} />
          </Field>
          <datalist id="seating-families">
            {families.slice(0, 200).map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Table" className="col-span-2 sm:col-span-1">
              <Select value={form.tableId} onValueChange={(v) => setForm({ ...form, tableId: v ?? NONE })}>
                <SelectItem value={NONE}>No table</SelectItem>
                {list.tables.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </Select>
            </Field>
            <Field label="Seat">
              <Input maxLength={20} value={form.seat} onChange={set('seat')} placeholder="Any" />
            </Field>
            <Field label="Brings along">
              <Input type="number" min={0} max={50} value={form.extra} onChange={set('extra')} />
            </Field>
          </div>
          <Field label="Note for your team" hint="Guests never see this.">
            <Input maxLength={300} value={form.note} onChange={set('note')} placeholder="Needs a high chair" />
          </Field>
        </DialogBody>
        <DialogFooter>
          {guest && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto text-danger"
              onClick={() =>
                void send('/guests/remove', 'POST', { ids: [guest.id] })
                  .then(onClose)
                  .catch(() => {})
              }
            >
              Remove
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {guest ? 'Save' : 'Add guest'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

const EXAMPLE = 'Name\tFamily\tTable\nPriya Patel\tPatel family\t1\nRavi Patel\tPatel family\t1\nJohn Smith +2\t\t4';

function ImportDialog({ list, send, busy, onClose }: TabProps & { list: SeatingList; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [bySurname, setBySurname] = useState(false);
  const [replace, setReplace] = useState(false);
  const given = useDeferredValue(text);
  const read = useMemo(() => readGuests(given), [given]);
  const rows = useMemo(() => (bySurname ? groupBySurname(read) : read), [read, bySurname]);
  const families = new Set(rows.map((r) => r.party?.toLowerCase()).filter(Boolean)).size;
  const tables = new Set(rows.map((r) => r.table?.toLowerCase()).filter(Boolean)).size;
  const tooMany = rows.length + (replace ? 0 : list.guests.length) > MAX;
  const pick = async (picked?: File) => {
    if (!picked) return;
    if (/\.(xlsx?|numbers|ods)$/i.test(picked.name)) {
      toast.error('Open the file, choose all cells, copy them and paste them here. Or save it as CSV first.');
      return;
    }
    setText(await picked.text());
  };
  const save = async () => {
    const res = await send('/guests/import', 'POST', { rows, replace });
    toast.success(`${res.added} ${res.added === 1 ? 'guest' : 'guests'} added${res.tables ? `, with ${res.tables} new ${res.tables === 1 ? 'table' : 'tables'}` : ''}`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="lg" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Add a list of guests</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <Field label="Paste your list" hint="From Excel, Google Sheets, Word or WhatsApp. One guest per line, or names under each table.">
          <Textarea rows={7} autoFocus value={text} placeholder={EXAMPLE} onChange={(e) => setText(e.target.value)} className="font-mono text-sm" />
        </Field>
        <input ref={file} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
        <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}>
          <Upload className="size-4" />
          Choose a CSV file
        </Button>
        {given.trim() && !rows.length && <Notice tone="warning" title="No names found">Put one guest on each line, or use a column called Name.</Notice>}
        {rows.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-container-low text-on-surface-variant">
                  <tr>
                    {['Name', 'Family', 'Table', 'Brings'].map((h) => (
                      <th key={h} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2">{r.party ?? '–'}</td>
                      <td className="px-3 py-2">{r.table ?? '–'}</td>
                      <td className="px-3 py-2">{r.extra ? `${r.extra} more` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-on-surface-variant" role="status">
              {rows.length} {rows.length === 1 ? 'guest' : 'guests'}, {families} {families === 1 ? 'family' : 'families'}, {tables} {tables === 1 ? 'table' : 'tables'}. The first few are shown: check that the columns are right.
            </p>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-on-surface">
              <input type="checkbox" checked={bySurname} onChange={(e) => setBySurname(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
              <span>
                People with the same surname are one family
                <span className="block text-on-surface-variant">Only where your list does not say it.</span>
              </span>
            </label>
            {list.guests.length > 0 && (
              <label className="flex cursor-pointer items-start gap-3 text-sm text-on-surface">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
                <span>
                  Take the {list.guests.length} guests I have off the list first
                  <span className="block text-on-surface-variant">For a new version of the same list. Who has arrived is forgotten.</span>
                </span>
              </label>
            )}
            {tooMany && <Notice tone="danger">One list can hold {MAX.toLocaleString()} guests.</Notice>}
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" loading={busy} disabled={!rows.length || tooMany} onClick={() => void save().catch(() => {})}>
          {rows.length ? `Add ${rows.length} ${rows.length === 1 ? 'guest' : 'guests'}` : 'Add guests'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
