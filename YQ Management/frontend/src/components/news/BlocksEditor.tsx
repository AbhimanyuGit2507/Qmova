import { useRef, useState } from 'react';
import { NEWS_LIMITS, NEWS_WORDS, type NewsBlock } from '@yq/shared';
import { ArrowDown, ArrowUp, Heading, ImagePlus, Link2, Minus, Text, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Button, Field, Input, Textarea } from '../ui';

const KINDS: { type: NewsBlock['type']; label: string; icon: React.ReactNode }[] = [
  { type: 'heading', label: 'Title', icon: <Heading className="size-4" /> },
  { type: 'text', label: 'Text', icon: <Text className="size-4" /> },
  { type: 'button', label: 'Button', icon: <Link2 className="size-4" /> },
  { type: 'image', label: 'Picture', icon: <ImagePlus className="size-4" /> },
  { type: 'divider', label: 'Line', icon: <Minus className="size-4" /> },
];

const empty = (type: NewsBlock['type'], link: string): NewsBlock => {
  if (type === 'button') return { type, text: 'Book now', url: link };
  if (type === 'image') return { type, url: '', alt: '' };
  if (type === 'divider') return { type };
  return { type, text: '' };
};

/** The parts of an email, in order. */
export function BlocksEditor({
  blocks,
  onChange,
  link,
}: {
  blocks: NewsBlock[];
  onChange: (next: NewsBlock[]) => void;
  /** Where a new button leads. */
  link: string;
}) {
  const set = (i: number, patch: object) =>
    onChange(blocks.map((b, n) => (n === i ? ({ ...b, ...patch } as NewsBlock) : b)));
  const move = (i: number, by: number) => {
    const next = [...blocks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {blocks.map((b, i) => {
          const kind = KINDS.find((k) => k.type === b.type)!;
          return (
            // The place in the email is what the part is; there is no other id.
            <li key={i} className="rounded-xl border border-border bg-surface-container-low/50 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-2 text-sm font-medium text-on-surface">
                  <span className="text-on-surface-variant">{kind.icon}</span>
                  {kind.label}
                </p>
                <div className="flex items-center">
                  <Button type="button" variant="ghost" size="icon" disabled={i === 0} aria-label={`Move ${kind.label.toLowerCase()} up`} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" disabled={i === blocks.length - 1} aria-label={`Move ${kind.label.toLowerCase()} down`} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${kind.label.toLowerCase()}`} onClick={() => onChange(blocks.filter((_, n) => n !== i))}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              {b.type === 'heading' && (
                <Input aria-label="Title" value={b.text} maxLength={NEWS_LIMITS.heading} onChange={(e) => set(i, { text: e.target.value })} />
              )}
              {b.type === 'text' && (
                <TextWithWords value={b.text} onChange={(text) => set(i, { text })} />
              )}
              {b.type === 'button' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Words on the button">
                    <Input value={b.text} maxLength={NEWS_LIMITS.button} onChange={(e) => set(i, { text: e.target.value })} />
                  </Field>
                  <Field label="Opens this web address">
                    <Input type="url" inputMode="url" value={b.url} maxLength={NEWS_LIMITS.url} placeholder="https://" onChange={(e) => set(i, { url: e.target.value })} />
                  </Field>
                </div>
              )}
              {b.type === 'image' && <Picture url={b.url} alt={b.alt} onChange={(patch) => set(i, patch)} />}
            </li>
          );
        })}
      </ol>
      {blocks.length < NEWS_LIMITS.blocks && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-on-surface-variant">Add</span>
          {KINDS.map((k) => (
            <Button key={k.type} type="button" variant="outline" size="sm" onClick={() => onChange([...blocks, empty(k.type, link)])}>
              {k.icon}
              {k.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A text field with buttons that put a name in at the cursor. */
function TextWithWords({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (word: string) => {
    const el = box.current;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? at;
    onChange(`${value.slice(0, at)}{{${word}}}${value.slice(end)}`);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + word.length + 4, at + word.length + 4);
    });
  };
  return (
    <div className="space-y-2">
      <Textarea
        ref={box}
        aria-label="Text"
        rows={Math.min(12, Math.max(4, value.split('\n').length + 1))}
        maxLength={NEWS_LIMITS.text}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
        Put in:
        {NEWS_WORDS.map((w) => (
          <Button key={w.id} type="button" variant="secondary" size="xs" onClick={() => insert(w.id)}>
            {w.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Picture({ url, alt, onChange }: { url: string; alt: string; onChange: (patch: { url?: string; alt?: string }) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (picked?: File) => {
    if (!picked) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(picked.type) || picked.size > 5 * 1024 * 1024) {
      toast.error('Choose a PNG or JPG picture of at most 5 MB.');
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', picked);
      const res = await fetchApi<{ url?: string }>('/upload?visibility=public', { method: 'POST', body });
      if (res?.url) onChange({ url: res.url });
    } catch (err) {
      toast.error((err as Error).message || 'Not uploaded. Please try again.');
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  };
  return (
    <div className="space-y-3">
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void upload(e.target.files?.[0])} />
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- any address the business gives
        <img src={url} alt={alt} className="max-h-48 rounded-lg border border-border object-contain" />
      )}
      <Button type="button" variant="outline" size="sm" loading={busy} onClick={() => file.current?.click()}>
        <ImagePlus className="size-4" />
        {url ? 'Choose another picture' : 'Choose a picture'}
      </Button>
      <Field label="What the picture shows" hint="Read out to people who cannot see it, and shown when pictures are off.">
        <Input value={alt} maxLength={NEWS_LIMITS.alt} onChange={(e) => onChange({ alt: e.target.value })} />
      </Field>
    </div>
  );
}
