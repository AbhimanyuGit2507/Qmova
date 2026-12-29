import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button, ConfirmDialog, Field, Input, SectionCard, SectionCardBody, SectionCardFooter, Select, SelectItem, Switch, Textarea } from '@/components/ui';
import { fetchApi, getBackendUrl } from '@/lib/api';
import type { TabProps } from './SeatingEditor';

const NONE = 'none';
export const pictureUrl = (url: string) => (url.startsWith('/') ? `${getBackendUrl()}${url}` : url);

export function SettingsTab({ list, send, busy, onDeleted }: TabProps & { onDeleted: () => void }) {
  const saved = {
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
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const { data: services } = useQuery<{ id: string; name: string }[] | null>({ queryKey: ['services', 'names'], queryFn: () => fetchApi('/service') });
  const upload = async (picked?: File) => {
    if (!picked) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(picked.type) || picked.size > 5 * 1024 * 1024) {
      toast.error('Choose a PNG or JPG picture of at most 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', picked);
      const res = await fetchApi<{ url?: string }>('/upload?visibility=public', { method: 'POST', body });
      if (res?.url) set({ mapUrl: res.url });
    } catch (err) {
      toast.error((err as Error).message || 'Not uploaded. Please try again.');
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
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
    { key: 'open', label: 'Guests can use the page', hint: 'Turn this off until your seating is final.' },
    { key: 'checkIn', label: 'Guests can say that they are here', hint: 'You see who has arrived, and who is still on the way.' },
    { key: 'showTablemates', label: 'Show who else sits at the table', hint: 'Names only. Off means that guests see their own family.' },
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
            <Field label="Name of the event" required>
              <Input required maxLength={120} value={form.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Day">
              <Input type="date" value={form.eventDate} onChange={(e) => set({ eventDate: e.target.value })} />
            </Field>
            <Field label="Place or second line" className="sm:col-span-2">
              <Input maxLength={160} value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="The Garden Hall, doors open at 17:00" />
            </Field>
            <Field label="Message to guests" className="sm:col-span-2" hint="Shown before they type their name.">
              <Textarea rows={2} maxLength={300} value={form.welcome} onChange={(e) => set({ welcome: e.target.value })} placeholder="We are so happy you are here." />
            </Field>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {toggles.map((t) => (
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
            <p className="text-sm font-medium text-on-surface">Picture of the room</p>
            <p className="text-[0.8125rem] text-on-surface-variant">A plan with the tables on it. Guests see it under their table.</p>
            {form.mapUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded by the business
              <img src={pictureUrl(form.mapUrl)} alt="The room" className="max-h-56 rounded-lg border border-border object-contain" />
            )}
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void upload(e.target.files?.[0])} />
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" loading={uploading} onClick={() => file.current?.click()}>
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
            <Field label="Show on tickets of" hint="Guests who take a ticket for this service get a button to find their seat.">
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
              Delete this event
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
        The guest list and the tables are deleted, and the banner stops working. This cannot be undone.
      </ConfirmDialog>
    </form>
  );
}
