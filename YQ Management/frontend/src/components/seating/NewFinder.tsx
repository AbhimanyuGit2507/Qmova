import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Bus, ChevronRight, GraduationCap, HeartHandshake, MapPin, PackageCheck, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { FINDER_KINDS, FINDER_WORDS, manyOf, type FinderKind } from '@yq/shared';
import { Button, Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, Field, Input } from '@/components/ui';
import { fetchApi } from '@/lib/api';

const ICON: Record<FinderKind, typeof Bus> = { wedding: HeartHandshake, conference: Presentation, exam: GraduationCap, travel: Bus, pickup: PackageCheck, other: MapPin };

/** First what it is for, then only the questions that fit. */
export function NewFinder({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const [kind, setKind] = useState<FinderKind | null>(null);
  const [form, setForm] = useState({ title: '', eventDate: '', tables: '', seats: '' });
  const w = kind && FINDER_WORDS[kind];
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });
  const choose = (next: FinderKind) => {
    setKind(next);
    setForm({ ...form, tables: String(FINDER_WORDS[next].spotCount), seats: String(FINDER_WORDS[next].seats ?? '') });
  };
  const save = useMutation({
    mutationFn: () =>
      fetchApi<{ id: string }>('/seating', {
        method: 'POST',
        body: JSON.stringify({ kind, title: form.title, eventDate: form.eventDate || null, tables: Number(form.tables) || 0, ...(Number(form.seats) > 0 && { seats: Number(form.seats) }) }),
      }),
    onSuccess: (res) => {
      onClose();
      if (res) onMade(res.id);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  if (!w)
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()} flush>
        <DialogHeader onClose={onClose}>
          <DialogTitle>What do people look up?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <ul className="grid gap-2">
            {FINDER_KINDS.map((k) => {
              const Icon = ICON[k];
              return (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => choose(k)}
                    className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-surface-container-low"
                  >
                    <Icon className="size-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-on-surface">{FINDER_WORDS[k].label}</span>
                      <span className="block text-[0.8125rem] text-on-surface-variant">{FINDER_WORDS[k].about}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-outline" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </DialogBody>
      </Dialog>
    );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{w.label}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <DialogBody className="space-y-4">
          <Field label="Name" hint={`Shown at the top, for example: ${w.titleExample}.`} required>
            <Input required autoFocus maxLength={120} value={form.title} onChange={set('title')} />
          </Field>
          {!w.ready && (
            <Field label="Day" hint="The page closes by itself a few days later.">
              <Input type="date" value={form.eventDate} onChange={set('eventDate')} />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={manyOf(w.spot)}>
              <Input type="number" min={0} max={300} value={form.tables} onChange={set('tables')} />
            </Field>
            {w.seats !== null && (
              <Field label="Seats in each">
                <Input type="number" min={1} max={500} value={form.seats} onChange={set('seats')} />
              </Field>
            )}
          </div>
          <p className="text-[0.8125rem] text-on-surface-variant">You can change all of this later. {manyOf(w.spot)} that are only in your list are added by themselves.</p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" className="mr-auto" onClick={() => setKind(null)}>
            <ArrowLeft className="size-4" />
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            Make it
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
