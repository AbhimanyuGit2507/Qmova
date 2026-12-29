import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button, ConfirmDialog, Field, Input, SectionCard, SectionCardBody, SectionCardFooter, Select, SelectItem, Switch, Textarea } from '@/components/ui';
import { fetchApi, getBackendUrl } from '@/lib/api';
import { FINDER_KINDS, FINDER_WORDS, finderWords, type FindBy, type FinderKind } from '@yq/shared';
import type { TabProps } from './SeatingEditor';
import { wordsOf } from './types';

const NONE = 'none';
type Picture = 'mapUrl' | 'coverUrl';
export const pictureUrl = (url: string) => (url.startsWith('/') ? `${getBackendUrl()}${url}` : url);

export function SettingsTab({ list, send, busy, onDeleted }: TabProps & { onDeleted: () => void }) {
  const saved = {
    kind: list.kind as FinderKind,
    findBy: list.findBy as FindBy,
    tableWord: list.tableWord,
    color: list.ownColor,
    coverUrl: list.coverUrl,
    showBusiness: list.showBusiness,
    title: list.title,
    subtitle: list.subtitle ?? '',
    eventDate: list.eventDate ?? '',
    welcome: list.welcome ?? '',
    showTablemates: list.showTablemates,
    checkIn: list.checkIn,
    open: list.open,
    mapUrl: list.mapUrl,
    serviceId: list.serviceId ?? NONE,
  };
  const [form, setForm] = useState(saved);
  const [removing, setRemoving] = useState(false);
  const [uploading, setUploading] = useState<Picture | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const cover = useRef<HTMLInputElement>(null);
  const w = wordsOf({ ...list, kind: form.kind, findBy: form.findBy, tableWord: form.tableWord });
  const visitors = w.ready ? 'customers' : w.people;
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const { data: services } = useQuery<{ id: string; name: string }[] | null>({ queryKey: ['services', 'names'], queryFn: () => fetchApi('/service') });
  const upload = async (what: Picture, picked?: File) => {
    if (!picked) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(picked.type) || picked.size > 5 * 1024 * 1024) {
      toast.error('Choose a PNG or JPG picture of at most 5 MB.');
      return;
    }
    setUploading(what);
    try {
      const body = new FormData();
      body.append('file', picked);
      const res = await fetchApi<{ url?: string }>('/upload?visibility=public', { method: 'POST', body });
      if (res?.url) set({ [what]: res.url });
    } catch (err) {
      toast.error((err as Error).message || 'Not uploaded. Please try again.');
    } finally {
      setUploading(null);
      for (const input of [file.current, cover.current]) if (input) input.value = '';
    }
  };
  const save = async () => {
    await send('', 'PATCH', {
      ...form,
      subtitle: form.subtitle || null,
      eventDate: form.eventDate || null,
      welcome: form.welcome || null,
      serviceId: form.serviceId === NONE ? null : form.serviceId,
    });
    toast.success('Saved');
  };
  const toggles = [
    { key: 'open', label: `Your ${visitors} can use the page`, hint: 'Turn this off until your list is final.', on: true },
    { key: 'checkIn', label: `Your ${visitors} can say that they are here`, hint: 'You see who has arrived, and who is still on the way.', on: !w.ready },
    { key: 'showTablemates', label: `Show who else has the same ${w.spot}`, hint: `Names only. Off means that they see only ${w.group ? `their own ${w.group.toLowerCase()}` : 'themselves'}.`, on: !w.numbered && !w.ready },
    { key: 'showBusiness', label: 'Show the name and logo of your business', hint: 'Turn this off when the page should be all about the event.', on: true },
  ] as const;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save().catch(() => {});
      }}
    >
      <SectionCard>
        <SectionCardBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="What is it for?">
              <Select
                value={form.kind}
                onValueChange={(v) => {
                  const kind = (v ?? 'other') as FinderKind;
                  // The usual word of the old kind makes room for that of the new one.
                  set({ kind, ...(form.tableWord === finderWords(form.kind).spot && { tableWord: finderWords(kind).spot }) });
                }}
              >
                {FINDER_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {FINDER_WORDS[k].label}
                  </SelectItem>
                ))}
              </Select>
            </Field>
            <Field label={`What your ${visitors} type`} hint={form.findBy === 'name' ? 'Small spelling mistakes are fine.' : form.findBy === 'number' ? 'They see no names, only what belongs to that number.' : 'Everyone gets a code that nobody can guess. For lists that must stay private.'}>
              <Select value={form.findBy} onValueChange={(v) => set({ findBy: (v ?? 'name') as FindBy })}>
                <SelectItem value="name">Their name</SelectItem>
                <SelectItem value="number">{w.number}</SelectItem>
                <SelectItem value="code">A private code</SelectItem>
              </Select>
            </Field>
            <Field label="Name" required>
              <Input required maxLength={120} value={form.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Day" hint="The page closes by itself a few days later. Leave it empty to keep it open.">
              <Input type="date" value={form.eventDate} onChange={(e) => set({ eventDate: e.target.value })} />
            </Field>
            <Field label="Place or second line" className="sm:col-span-2">
              <Input maxLength={160} value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="The Garden Hall, doors open at 17:00" />
            </Field>
            <Field label={`Message to your ${visitors}`} className="sm:col-span-2" hint="Shown at the top of the page.">
              <Textarea rows={2} maxLength={300} value={form.welcome} onChange={(e) => set({ welcome: e.target.value })} placeholder="We are so happy you are here." />
            </Field>
            <Field label="What a place is called" hint="Table, Row, Hall, Gate. The ones you have keep their name.">
              <Input required maxLength={20} value={form.tableWord} onChange={(e) => set({ tableWord: e.target.value })} />
            </Field>
            <Field label="Colour" hint={form.color ? undefined : 'The colour of your business is used now.'}>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Colour of this page" value={form.color ?? list.color} onChange={(e) => set({ color: e.target.value })} className="h-11 w-16 cursor-pointer rounded-lg border border-input bg-surface-container-lowest p-1" />
                {form.color && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => set({ color: null })}>
                    Use the colour of my business
                  </Button>
                )}
              </div>
            </Field>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {toggles.filter((t) => t.on).map((t) => (
              <label key={t.key} className="flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium text-on-surface">{t.label}</span>
                  <span className="block text-[0.8125rem] text-on-surface-variant">{t.hint}</span>
                </span>
                <Switch checked={form[t.key]} onCheckedChange={(v) => set({ [t.key]: v })} aria-label={t.label} />
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-on-surface">Photo at the top</p>
            <p className="text-[0.8125rem] text-on-surface-variant">On the page and on the banner, for example the couple. A wide photo fits best.</p>
            {form.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded by the business
              <img src={pictureUrl(form.coverUrl)} alt="The photo at the top" className="h-36 w-full max-w-md rounded-lg border border-border object-cover" />
            )}
            <input ref={cover} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void upload('coverUrl', e.target.files?.[0])} />
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" loading={uploading === 'coverUrl'} onClick={() => cover.current?.click()}>
                <ImagePlus className="size-4" />
                {form.coverUrl ? 'Choose another photo' : 'Choose a photo'}
              </Button>
              {form.coverUrl && (
                <Button type="button" variant="ghost" size="sm" onClick={() => set({ coverUrl: null })}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-on-surface">Plan or map</p>
            <p className="text-[0.8125rem] text-on-surface-variant">A picture that shows where every {w.spot} is. They see it under their own {w.spot}.</p>
            {form.mapUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded by the business
              <img src={pictureUrl(form.mapUrl)} alt="The plan" className="max-h-56 rounded-lg border border-border object-contain" />
            )}
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void upload('mapUrl', e.target.files?.[0])} />
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" loading={uploading === 'mapUrl'} onClick={() => file.current?.click()}>
                <ImagePlus className="size-4" />
                {form.mapUrl ? 'Choose another picture' : 'Choose a picture'}
              </Button>
              {form.mapUrl && (
                <Button type="button" variant="ghost" size="sm" onClick={() => set({ mapUrl: null })}>
                  Remove
                </Button>
              )}
            </div>
          </div>
          {Boolean(services?.length) && (
            <Field label="Show on tickets of" hint="Whoever takes a ticket for this service gets a button to this page.">
              <Select value={form.serviceId} onValueChange={(v) => set({ serviceId: v ?? NONE })}>
                <SelectItem value={NONE}>No service</SelectItem>
                {(services ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </Select>
            </Field>
          )}
        </SectionCardBody>
        <SectionCardFooter
          hint={
            <Button type="button" variant="ghost" className="-ml-3 text-danger" onClick={() => setRemoving(true)}>
              Delete this {w.thing}
            </Button>
          }
        >
          <Button type="submit" loading={busy} disabled={!changed}>
            Save changes
          </Button>
        </SectionCardFooter>
      </SectionCard>
      <ConfirmDialog
        open={removing}
        title={`Delete ${list.title}?`}
        confirmLabel="Delete"
        danger
        loading={busy}
        onClose={() => setRemoving(false)}
        onConfirm={() =>
          void send('', 'DELETE')
            .then(onDeleted)
            .catch(() => {})
        }
      >
        The list and its {w.spots} are deleted, and the banner stops working. This cannot be undone.
      </ConfirmDialog>
    </form>
  );
}
