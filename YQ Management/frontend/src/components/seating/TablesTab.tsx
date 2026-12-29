import { useMemo, useState } from 'react';
import { Armchair, MapPin, Plus } from 'lucide-react';
import { Button, ConfirmDialog, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, EmptyState, Field, Input, SectionCard } from '@/components/ui';
import type { TabProps } from './SeatingEditor';
import { guestsByTable, heads, wordsOf, type SeatTable } from './types';

export function TablesTab({ list, send, busy, host }: TabProps) {
  const w = wordsOf(list);
  const [editing, setEditing] = useState<SeatTable | 'new' | null>(null);
  const by = useMemo(() => guestsByTable(list), [list]);
  const add = (
    <Button type="button" onClick={() => setEditing('new')}>
      <Plus className="size-4" />
      Add {w.spots}
    </Button>
  );
  return (
    <div className="space-y-4">
      {list.tables.length === 0 ? (
        <SectionCard>
          <EmptyState className="py-14" icon={<Armchair />} title={`No ${w.spots} yet`} description={`Add them here, or give each ${w.person} a ${w.spot} in your list and they are made for you.`} action={add} />
        </SectionCard>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-on-surface-variant">Tap a {w.spot} to change its name{w.seats === null ? '' : ', its seats'} or where people find it.</p>
            {add}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.tables.map((t) => {
              const here = by.get(t.id) ?? [];
              const used = heads(here);
              const over = used - t.seats;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(t)}
                    className={`flex h-full w-full cursor-pointer flex-col gap-2 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-surface-container-low ${over > 0 ? 'border-danger' : 'border-border hover:border-primary/40'}`}
                  >
                    <span className="flex w-full items-baseline justify-between gap-2">
                      <span className="truncate text-[0.9375rem] font-semibold text-on-surface">{t.name}</span>
                      <span className={`shrink-0 text-sm tabular-nums ${over > 0 ? 'font-medium text-danger' : 'text-on-surface-variant'}`}>{w.seats === null ? used : `${used} of ${t.seats}`}</span>
                    </span>
                    {w.seats !== null && (
                      <span className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container" aria-hidden>
                        <span className={`block h-full rounded-full ${over > 0 ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${Math.min(100, (used / t.seats) * 100)}%` }} />
                      </span>
                    )}
                    {over > 0 && <span className="text-sm font-medium text-danger">{over} too many</span>}
                    {t.place && (
                      <span className="flex items-start gap-1.5 text-sm text-on-surface-variant">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        {t.place}
                      </span>
                    )}
                    <span className="line-clamp-3 text-sm text-on-surface-variant">{here.length ? here.map((g) => (g.extra ? `${g.name} +${g.extra}` : g.name)).join(', ') : 'Nobody yet'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {editing === 'new' && <AddTables {...{ list, send, busy, host }} onClose={() => setEditing(null)} />}
      {editing && editing !== 'new' && <TableDialog key={editing.id} table={editing} used={by.get(editing.id)?.length ?? 0} {...{ list, send, busy, host }} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AddTables({ list, send, busy, onClose }: TabProps & { onClose: () => void }) {
  const w = wordsOf(list);
  const [form, setForm] = useState({ count: '1', seats: String(list.tables.at(-1)?.seats ?? w.seats ?? 500), name: '', place: '' });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const one = Number(form.count) === 1;
  const save = async () => {
    await send('/tables', 'POST', {
      seats: Number(form.seats),
      ...(one && form.name.trim() ? { name: form.name } : { count: Number(form.count) }),
      ...(one && form.place.trim() && { place: form.place }),
    });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>Add {w.spots}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save().catch(() => {});
        }}
      >
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="How many">
              <Input type="number" required min={1} max={300} autoFocus value={form.count} onChange={set('count')} />
            </Field>
            {w.seats !== null && (
              <Field label="Seats in each">
                <Input type="number" required min={1} max={500} value={form.seats} onChange={set('seats')} />
              </Field>
            )}
          </div>
          {one ? (
            <>
              <Field label="Name" hint="Leave empty for the next number.">
                <Input maxLength={60} value={form.name} onChange={set('name')} placeholder={w.spot === 'table' ? 'Head table' : `${w.Spot} A`} />
              </Field>
              <Field label="Where people find it">
                <Input maxLength={120} value={form.place} onChange={set('place')} placeholder={w.placeExample} />
              </Field>
            </>
          ) : (
            <p className="text-sm text-on-surface-variant">They get the next free numbers.</p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Add
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function TableDialog({ table, used, list, send, busy, onClose }: TabProps & { table: SeatTable; used: number; onClose: () => void }) {
  const [form, setForm] = useState({ name: table.name, seats: String(table.seats), place: table.place ?? '' });
  const [removing, setRemoving] = useState(false);
  const w = wordsOf(list);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const remove = () =>
    void send(`/tables/${table.id}`, 'DELETE')
      .then(onClose)
      .catch(() => {});
  if (removing)
    return (
      <ConfirmDialog open title={`Remove ${table.name}?`} confirmLabel="Remove" danger loading={busy} onClose={() => setRemoving(false)} onConfirm={remove}>
        Your {w.people} stay on the list, without a {w.spot}.
      </ConfirmDialog>
    );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{table.name}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(`/tables/${table.id}`, 'PATCH', { name: form.name, seats: Number(form.seats), place: form.place || null })
            .then(onClose)
            .catch(() => {});
        }}
      >
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Name" required>
              <Input required maxLength={60} value={form.name} onChange={set('name')} />
            </Field>
            {w.seats !== null && (
              <Field label="Seats">
                <Input type="number" required min={1} max={500} value={form.seats} onChange={set('seats')} />
              </Field>
            )}
          </div>
          <Field label="Where people find it" hint={`Shown under the ${w.spot} on their phone.`}>
            <Input maxLength={120} value={form.place} onChange={set('place')} placeholder={w.placeExample} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" className="mr-auto text-danger" onClick={() => (used ? setRemoving(true) : remove())}>
            Remove
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
