import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Armchair, Check, Download, MessageCircle, Plus, Search, Upload, Users } from 'lucide-react';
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
import { groupBySurname, readGuests, type ListedGuest } from '@/lib/guest-list';
import { csvCell } from '@/lib/schedule-stats';
import { guestMessage, whatsAppLink } from '@/lib/guest-message';
import { manyOf } from '@yq/shared';
import type { TabProps } from './SeatingEditor';
import { MealFields } from './MealFields';
import { heads, people, wordsOf, type Guest, type ListWords, type SeatingList } from './types';

const SHOW = 60;
const MAX = 3000;
const NONE = 'none';
const shows = (what: string, g: Guest) => {
  switch (what) {
    case 'all':
      return true;
    case NONE:
      return !g.tableId && g.reply !== 'no';
    case 'here':
      return Boolean(g.arrivedAt);
    case 'away':
      return !g.arrivedAt && g.reply !== 'no';
    case 'ready':
      return Boolean(g.readyAt && !g.arrivedAt);
    case 'working':
      return !g.readyAt && !g.arrivedAt;
    case 'silent':
      return !g.reply;
    case 'yes':
    case 'no':
      return g.reply === what;
    default:
      return g.tableId === what;
  }
};
/** What the button on a row does next: an order is ready first, then collected. */
const nextMark = (g: Guest, ready: boolean) => (ready && !g.readyAt && !g.arrivedAt ? { ready: true } : { arrived: !g.arrivedAt });
const markText = (g: Guest, ready: boolean) => (!ready ? 'Check in' : g.arrivedAt ? 'collected, tap to undo' : g.readyAt ? 'Collected' : 'Ready');
/** The list as it is on the screen, for Excel and Google Sheets. It can be read back in. */
function sheetOf(list: SeatingList, rows: Guest[]): string {
  const w = wordsOf(list);
  const tables = new Map(list.tables.map((t) => [t.id, t.name]));
  const columns = (
    [
      [w.Number, (g) => g.ref],
      ['Name', (g) => g.name],
      [w.group ?? 'Group', (g) => g.party],
      [w.Spot, (g) => tables.get(g.tableId ?? '')],
      ['Seat', (g) => g.seat],
      ['Plus', (g) => g.extra || null],
      ['Phone', (g) => g.phone],
      ['Reply', (g) => (g.reply === 'yes' ? 'Coming' : g.reply === 'no' ? 'Not coming' : null)],
      ['Meal', (g) => g.meal],
      ['Meals of the others', (g) => g.extraMeals.filter(Boolean).join(', ')],
      ['Allergies', (g) => g.diet],
      ['Note', (g) => g.note],
      [w.ready ? 'Collected' : 'Arrived', (g) => g.arrivedAt && new Date(g.arrivedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })],
    ] as [string, (g: Guest) => string | number | null | undefined][]
  ).filter(([h, get]) => h === 'Name' || h === w.Spot || rows.some(get));
  return [columns.map(([h]) => h), ...rows.map((g) => columns.map(([, get]) => get(g)))].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
function download(name: string, text: string) {
  const link = document.createElement('a');
  // Excel reads the letters of other languages right only with this mark in front.
  link.href = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
  link.download = name.replace(/[\\/:*?"<>|]+/g, ' ');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function GuestsTab({ list, send, busy, host }: TabProps) {
  const w = wordsOf(list);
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
      if (!shows(show, g)) return false;
      const text = plain(`${g.name} ${g.ref ?? ''} ${g.party ?? ''} ${tables.get(g.tableId ?? '')?.name ?? ''}`);
      return words.every((w) => text.includes(w));
    });
  }, [list.guests, typed, show, tables]);
  const unseated = list.guests.filter((g) => !g.tableId && g.reply !== 'no');
  const lost = w.numbered ? list.guests.filter((g) => !g.ref) : [];
  const allShown = rows.length > 0 && rows.every((g) => picked.has(g.id));
  const chosen = list.guests.filter((g) => picked.has(g.id));
  const ids = chosen.map((g) => g.id);
  const mark = (g: Guest) => void send('/guests/change', 'POST', { ids: [g.id], ...nextMark(g, w.ready) }).catch(() => {});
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
    const res = await send('/seat-everyone', 'POST', { numbers: list.kind === 'exam' });
    if (res.left) toast.warning(`${w.count(res.left)} did not fit. Add a ${w.spot} or more seats.`);
    else toast.success(`Everyone has a ${w.spot}${list.kind === 'exam' ? ' and a seat number' : ''}.${w.group ? ` Those who belong together are together.` : ''}`);
  };

  if (!list.guests.length)
    return (
      <>
        <SectionCard>
          <EmptyState
            className="py-14"
            icon={<Users />}
            title={`Add your ${w.people}`}
            description={`Copy the list from Excel, Google Sheets or a message, or choose a file. ${
              w.numbered && list.findBy !== 'code' ? `A column for the ${w.number.toLowerCase()} and one for the ${w.spot} are enough.` : w.group ? `A column for the ${w.group.toLowerCase()} and one for the ${w.spot} are enough.` : `One ${w.person} on each line is enough.`
            }`}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" onClick={() => setImporting(true)}>
                  <Upload className="size-4" />
                  Add a list
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditing('new')}>
                  <Plus className="size-4" />
                  Add one {w.person}
                </Button>
              </div>
            }
          />
        </SectionCard>
        {importing && <ImportDialog {...{ list, send, busy, host }} onClose={() => setImporting(false)} />}
        {editing && <GuestDialog guest={null} {...{ list, send, busy, host }} onClose={() => setEditing(null)} />}
      </>
    );

  return (
    <div className="space-y-4">
      {unseated.length > 0 && list.tables.length > 0 && w.seats !== null && (
        <Notice
          tone="info"
          icon={<Armchair />}
          title={`${people(heads(unseated))} without a ${w.spot}`}
          action={
            <Button type="button" size="sm" loading={busy} onClick={() => void seatAll().catch(() => {})}>
              {w.spot === 'table' ? 'Seat them for me' : 'Give them a place for me'}
            </Button>
          }
        >
          {w.group ? 'Those who belong together stay together, and nobody' : 'Nobody'} who has a {w.spot} is moved.
        </Notice>
      )}
      {lost.length > 0 && (
        <Notice tone="warning" title={`${w.count(lost.length)} without a ${w.Number.toLowerCase()}`}>
          They cannot find themselves on the page until you add it.
        </Notice>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" aria-hidden />
          <Input
            type="search"
            aria-label={`Search by name${w.numbered ? ', number' : ''} or ${w.spot}`}
            placeholder={`Search by name${w.numbered ? ', number' : ''} or ${w.spot}`}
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
          <SelectItem value={NONE}>{`Without a ${w.spot} (${unseated.length})`}</SelectItem>
          {list.replies && (
            <>
              <SelectItem value="silent">No answer yet</SelectItem>
              <SelectItem value="yes">Coming</SelectItem>
              <SelectItem value="no">Not coming</SelectItem>
            </>
          )}
          {w.ready && <SelectItem value="working">Not ready yet</SelectItem>}
          {w.ready && <SelectItem value="ready">Ready to collect</SelectItem>}
          {!w.ready && <SelectItem value="away">Not here yet</SelectItem>}
          <SelectItem value="here">{w.ready ? 'Collected' : 'Here now'}</SelectItem>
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
            Add {w.person}
          </Button>
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-col gap-3 rounded-xl border border-primary/30 bg-card p-3 shadow-md sm:flex-row sm:items-center">
          <p className="px-1 text-sm font-medium text-on-surface sm:flex-1" role="status">
            {w.count(chosen.length)} chosen
          </p>
          <Select
            aria-label={`Move to a ${w.spot}`}
            className="sm:w-52"
            placeholder={`Move to a ${w.spot}`}
            value={null}
            onValueChange={(v) => void many({ tableId: v === NONE ? null : v }, 'Moved').catch(() => {})}
          >
            {list.tables.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
            <SelectItem value={NONE}>No {w.spot}</SelectItem>
          </Select>
          {w.ready && (
            <Button type="button" onClick={() => void many({ ready: true }, 'Marked as ready').catch(() => {})}>
              Ready to collect
            </Button>
          )}
          {w.group && (
            <Button type="button" variant="outline" onClick={() => setParty(chosen.find((g) => g.party)?.party ?? '')}>
              Same {w.group.toLowerCase()}
            </Button>
          )}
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
          <>
          <label className="flex min-h-11 cursor-pointer items-center gap-1 whitespace-nowrap border-b border-border pl-2 pr-4 text-sm text-on-surface-variant">
            <span className="flex size-11 shrink-0 items-center justify-center">
              <input type="checkbox" className="size-4 accent-primary" checked={allShown} onChange={() => setPicked(allShown ? new Set() : new Set(rows.map((g) => g.id)))} />
            </span>
            Choose {rows.length === list.guests.length ? 'everyone' : `these ${rows.length}`}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={(e) => {
                e.preventDefault();
                download(`${list.title}.csv`, sheetOf(list, rows));
              }}
            >
              <Download className="size-4" />
              Download
            </Button>
          </label>
          <ul className="divide-y divide-border">
            {rows.slice(0, most).map((g) => {
              const table = tables.get(g.tableId ?? '');
              const spot = table?.name ?? (g.reply === 'no' ? 'Not coming' : `No ${w.spot}`);
              const tone = table ? 'text-on-surface' : g.reply === 'no' || w.seats === null ? 'text-on-surface-variant' : 'text-warning';
              const chat = whatsAppLink(g.phone, guestMessage(list, g));
              const details = [w.numbered && g.name !== g.ref && g.ref, g.party, g.reply === 'yes' && 'Coming', g.meal, g.diet, g.note].filter(Boolean).join(', ');
              return (
                <li key={g.id} className="flex items-center gap-1 pl-2 pr-3 transition-colors hover:bg-surface-container-low sm:pr-4">
                  <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                    <input type="checkbox" className="size-4 accent-primary" aria-label={`Choose ${g.name}`} checked={picked.has(g.id)} onChange={() => toggle(g.id)} />
                  </label>
                  <button type="button" onClick={() => setEditing(g)} className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-on-surface">
                        {g.name}
                        {g.extra > 0 && <span className="font-normal text-on-surface-variant"> +{g.extra}</span>}
                      </span>
                      <span className={`block truncate text-xs text-on-surface-variant ${details ? '' : 'sm:hidden'}`}>
                        {/* A phone has no room for a column of its own. */}
                        <span className={`sm:hidden ${tone}`}>
                          {spot}
                          {g.seat && `, seat ${g.seat}`}
                          {details && ', '}
                        </span>
                        {details}
                      </span>
                    </span>
                    <span className={`hidden shrink-0 text-right text-sm sm:block ${tone}`}>
                      {spot}
                      {g.seat && <span className="block text-xs text-on-surface-variant">Seat {g.seat}</span>}
                    </span>
                  </button>
                  {chat && (
                    <Button
                      variant="ghost"
                      className="ml-1 size-11 shrink-0 p-0"
                      nativeButton={false}
                      render={
                        <a
                          href={chat}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Write to ${g.name} on WhatsApp`}
                          title={g.invitedAt ? 'Written to before' : 'Write on WhatsApp'}
                          onClick={() => void send('/guests/change', 'POST', { ids: [g.id], invited: true }).catch(() => {})}
                        />
                      }
                    >
                      <MessageCircle className={`size-5 ${g.invitedAt ? 'text-on-surface-variant' : 'text-primary'}`} />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={g.arrivedAt ? 'success' : w.ready && g.readyAt ? 'default' : 'outline'}
                    aria-pressed={Boolean(g.arrivedAt)}
                    aria-label={w.ready ? `${g.name}: ${markText(g, true)}` : g.arrivedAt ? `${g.name} is here` : `Check in ${g.name}`}
                    className={`ml-2 min-h-11 ${w.ready ? 'w-24' : 'w-20 sm:w-24'}`}
                    onClick={() => mark(g)}
                  >
                    {g.arrivedAt ? (
                      <>
                        <Check className="size-4" /> {w.ready ? 'Done' : 'Here'}
                      </>
                    ) : (
                      markText(g, w.ready)
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
          </>
        )}
        {rows.length > most && (
          <div className="border-t border-border p-3 text-center">
            <Button type="button" variant="ghost" onClick={() => setMost(most + 200)}>
              Show more ({rows.length - most} left)
            </Button>
          </div>
        )}
      </SectionCard>

      {importing && <ImportDialog {...{ list, send, busy, host }} onClose={() => setImporting(false)} />}
      {editing && <GuestDialog key={editing === 'new' ? 'new' : editing.id} guest={editing === 'new' ? null : editing} {...{ list, send, busy, host }} onClose={() => setEditing(null)} />}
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
            <DialogTitle>Put {w.count(chosen.length)} together</DialogTitle>
            <Field label={`Name of the ${w.group === 'Family' ? 'family or group' : (w.group ?? 'group').toLowerCase()}`} hint="Each of them sees where the others are.">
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
        title={`Remove ${w.count(chosen.length)}?`}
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
        They will not find themselves on the page any more.
      </ConfirmDialog>
    </div>
  );
}

function GuestDialog({ guest, list, send, busy, host, onClose }: TabProps & { guest: Guest | null; onClose: () => void }) {
  const w = wordsOf(list);
  const [form, setForm] = useState({
    name: guest?.name ?? '',
    party: guest?.party ?? '',
    tableId: guest?.tableId ?? NONE,
    seat: guest?.seat ?? '',
    extra: String(guest?.extra ?? 0),
    note: guest?.note ?? '',
    ref: guest?.ref ?? '',
    phone: guest?.phone ?? '',
  });
  const [answer, setAnswer] = useState({ reply: guest?.reply ?? null, meal: guest?.meal ?? null, extraMeals: guest?.extraMeals ?? [], diet: guest?.diet ?? '' });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const families = [...new Set(list.guests.map((g) => g.party).filter(Boolean))] as string[];
  const save = async () => {
    const { note, ...rest } = form;
    const body = {
      ...rest,
      name: form.name.trim() || form.ref,
      extra: Number(form.extra) || 0,
      tableId: form.tableId === NONE ? null : form.tableId,
      ...(!host && { note }),
      ...(list.replies && { ...answer, extraMeals: answer.extraMeals.slice(0, Number(form.extra) || 0) }),
    };
    await (guest ? send(`/guests/${guest.id}`, 'PATCH', body) : send('/guests', 'POST', body));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{guest ? guest.name : `Add ${/^[aeiou]/.test(w.person) ? 'an' : 'a'} ${w.person}`}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => {});
        }}
      >
        <DialogBody className="space-y-4">
          {w.numbered && (
            <Field label={w.Number} required={list.findBy === 'number'} hint={list.findBy === 'code' ? 'Leave empty, and we make one that nobody can guess.' : 'This is what they type to find themselves.'}>
              <Input required={list.findBy === 'number'} autoFocus={!guest} maxLength={40} value={form.ref} onChange={set('ref')} />
            </Field>
          )}
          <Field label="Name" required={list.findBy !== 'number'} hint={w.numbered ? 'Only your team sees it.' : undefined}>
            <Input required={list.findBy !== 'number'} autoFocus={!guest && !w.numbered} maxLength={120} value={form.name} onChange={set('name')} />
          </Field>
          {w.group && (
            <Field label={w.group === 'Family' ? 'Family or group' : w.group} hint={w.numbered ? undefined : `Those with the same ${w.group.toLowerCase()} see where the others are.`}>
              <Input maxLength={120} list="seating-families" value={form.party} onChange={set('party')} />
            </Field>
          )}
          <datalist id="seating-families">
            {families.slice(0, 200).map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label={w.Spot} className="col-span-2 sm:col-span-1">
              <Select value={form.tableId} onValueChange={(v) => setForm({ ...form, tableId: v ?? NONE })}>
                <SelectItem value={NONE}>No {w.spot}</SelectItem>
                {list.tables.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </Select>
            </Field>
            {w.seats !== null && (
              <Field label="Seat">
                <Input maxLength={20} value={form.seat} onChange={set('seat')} placeholder="Any" />
              </Field>
            )}
            {w.group && (
              <Field label="Brings along">
                <Input type="number" min={0} max={50} value={form.extra} onChange={set('extra')} />
              </Field>
            )}
          </div>
          <Field label="Phone" hint="To write to them on WhatsApp. Nobody else sees it.">
            <Input type="tel" maxLength={30} value={form.phone} onChange={set('phone')} />
          </Field>
          {list.replies && <MealFields list={list} extra={Number(form.extra) || 0} value={answer} onChange={setAnswer} />}
          {!host && (
            <Field label="Note for your team" hint={`Your ${w.people === 'orders' ? 'customers' : w.people} never see this.`}>
              <Input maxLength={300} value={form.note} onChange={set('note')} />
            </Field>
          )}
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
            {guest ? 'Save' : `Add ${w.person}`}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

const example = (w: ListWords, code: boolean) =>
  w.numbered && !code
    ? `${w.number}\tName\t${w.Spot}\n20261041\tPriya Patel\t1\n20261042\tJohn Smith\t2`
    : w.group
      ? `Name\t${w.group}\t${w.Spot}\nPriya Patel\tPatel${w.group === 'Family' ? ' family' : ''}\t1\nRavi Patel\tPatel${w.group === 'Family' ? ' family' : ''}\t1\nJohn Smith +2\t\t4`
      : `Name\t${w.Spot}\nPriya Patel\t1\nJohn Smith\t2`;

function ImportDialog({ list, send, busy, onClose }: TabProps & { list: SeatingList; onClose: () => void }) {
  const w = wordsOf(list);
  const numbers = list.findBy === 'number';
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [bySurname, setBySurname] = useState(false);
  const [replace, setReplace] = useState(false);
  const given = useDeferredValue(text);
  const read = useMemo(() => readGuests(given, numbers), [given, numbers]);
  const rows = useMemo(() => (bySurname ? groupBySurname(read) : read), [read, bySurname]);
  const families = new Set(rows.map((r) => r.party?.toLowerCase()).filter(Boolean)).size;
  const tables = new Set(rows.map((r) => r.table?.toLowerCase()).filter(Boolean)).size;
  const missing = rows.filter((r) => !r.ref).length;
  const columns = (
    [
      [w.number, (r) => r.ref],
      ['Name', (r) => r.name],
      [w.group ?? 'Group', (r) => r.party],
      [w.Spot, (r) => r.table],
      ['Seat', (r) => r.seat],
      ['Brings', (r) => (r.extra ? `${r.extra} more` : '')],
      ['Phone', (r) => r.phone],
      ['Meal', (r) => r.meal],
      ['Allergies', (r) => r.diet],
    ] as [string, (r: ListedGuest) => string | undefined][]
  ).filter(([h, get]) => h === 'Name' || h === w.Spot || rows.some(get));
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
    toast.success(`${w.count(res.added)} added${res.tables ? `, with ${w.spotCountText(res.tables)} that ${res.tables === 1 ? 'is' : 'are'} new` : ''}`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="lg" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Add a list of {w.people}</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <Field label="Paste your list" hint={`From Excel, Google Sheets, Word or WhatsApp. One ${w.person} on each line. Columns called ${list.replies ? 'Phone, Meal and Allergies' : 'Phone and Note'} are read too.`}>
          <Textarea rows={7} autoFocus value={text} placeholder={example(w, list.findBy === 'code')} onChange={(e) => setText(e.target.value)} className="font-mono text-sm" />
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
                    {columns.map(([h]) => (
                      <th key={h} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {columns.map(([h, get]) => (
                        <td key={h} className="px-3 py-2">
                          {get(r) || '–'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-on-surface-variant" role="status">
              {[w.count(rows.length), w.group && `${families} ${(families === 1 ? w.group : manyOf(w.group)).toLowerCase()}`, w.spotCountText(tables)].filter(Boolean).join(', ')}. The first few are shown: check that the columns are right.
            </p>
            {w.group === 'Family' && (
              <label className="flex cursor-pointer items-start gap-3 text-sm text-on-surface">
                <input type="checkbox" checked={bySurname} onChange={(e) => setBySurname(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
                <span>
                  People with the same surname are one family
                  <span className="block text-on-surface-variant">Only where your list does not say it.</span>
                </span>
              </label>
            )}
            {numbers && missing > 0 && <Notice tone="warning">{`${w.count(missing)} without a ${w.number.toLowerCase()}. They cannot find themselves until you add it.`}</Notice>}
            {list.guests.length > 0 && (
              <label className="flex cursor-pointer items-start gap-3 text-sm text-on-surface">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
                <span>
                  Take the {w.count(list.guests.length)} I have off the list first
                  <span className="block text-on-surface-variant">For a new version of the same list. Who has {w.ready ? 'collected' : 'arrived'}{list.replies ? ', and every answer,' : ''} is forgotten.</span>
                </span>
              </label>
            )}
            {tooMany && <Notice tone="danger">One list can hold {MAX.toLocaleString()} {w.people}.</Notice>}
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" loading={busy} disabled={!rows.length || tooMany} onClick={() => void save().catch(() => {})}>
          {rows.length ? `Add ${w.count(rows.length)}` : `Add ${w.people}`}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
