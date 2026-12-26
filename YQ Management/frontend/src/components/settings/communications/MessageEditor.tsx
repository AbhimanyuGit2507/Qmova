import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, Calendar, RotateCcw } from 'lucide-react';
import {
  MESSAGE_DETAILS,
  fillMessage,
  getContrastForeground,
  ownMessageWords,
  standardWording,
  withoutLink,
  type CustomerMessage,
  type MessageDetail,
  type MessageWording,
} from '@yq/shared';
import { fetchApi } from '@/lib/api';
import { DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import {
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Tabs,
  Textarea,
} from '../../ui';

type Channel = 'whatsapp' | 'email' | 'alert';
const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'Email' },
  { id: 'alert', label: 'Phone alert' },
];
const FIELDS: Record<Channel, { title?: keyof MessageWording; body: keyof MessageWording }> = {
  whatsapp: { body: 'whatsapp' },
  email: { title: 'emailSubject', body: 'emailBody' },
  alert: { title: 'alertTitle', body: 'alertBody' },
};

/** The same words on every channel. An unchanged text keeps the standard version of each channel. */
export function sameEverywhere(message: CustomerMessage, title: string, body: string): MessageWording {
  const standard = standardWording(message);
  const other = body === message.body ? standard.emailBody : body;
  return { whatsapp: body, emailSubject: title, emailBody: other, alertTitle: title, alertBody: other };
}

/** True when the owner has not given the channels different words. */
export function isSameEverywhere(message: CustomerMessage, words: MessageWording): boolean {
  const same = sameEverywhere(message, words.emailSubject, words.whatsapp);
  return (Object.keys(same) as (keyof MessageWording)[]).every((field) => same[field] === words[field]);
}

/** *Bold* the way WhatsApp and our emails show it. */
const bold = (text: string): ReactNode[] =>
  text.split(/\*(\S(?:.*?\S)?)\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

export function MessageEditor({
  message,
  own,
  business,
  onClose,
}: {
  message: CustomerMessage;
  own: Partial<MessageWording>;
  business: { name?: string; color?: string };
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [words, setWords] = useState<MessageWording>(() => ({ ...standardWording(message), ...own }));
  const [same, setSame] = useState(() => isSameEverywhere(message, { ...standardWording(message), ...own }));
  const [channel, setChannel] = useState<Channel>('whatsapp');
  const [caret, setCaret] = useState<{ part: 'title' | 'body'; at: number } | null>(null);

  const shown = same ? sameEverywhere(message, words.emailSubject, words.whatsapp) : words;
  const fields = same ? { title: 'emailSubject' as const, body: 'whatsapp' as const } : FIELDS[channel];

  const change = (part: 'title' | 'body', text: string) =>
    setWords((now) => {
      if (!same) return { ...now, [fields[part]!]: text };
      const [title, body] = part === 'title' ? [text, now.whatsapp] : [now.emailSubject, text];
      return sameEverywhere(message, title, body);
    });

  const remember = (part: 'title' | 'body') => (e: SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setCaret({ part, at: e.currentTarget.selectionEnd ?? e.currentTarget.value.length });
  };
  const insert = (detail: MessageDetail) => {
    const part = caret?.part === 'title' && fields.title ? 'title' : 'body';
    const text = words[fields[part]!];
    const at = Math.min(caret?.at ?? text.length, text.length);
    const token = `{{${detail}}}`;
    change(part, text.slice(0, at) + token + text.slice(at));
    setCaret({ part, at: at + token.length });
  };

  const save = useMutation({
    mutationFn: (wording: Partial<MessageWording>) =>
      fetchApi(`/communication/messages/${message.event}`, { method: 'PUT', body: JSON.stringify(wording) }),
    onSuccess: (_, wording) => {
      queryClient.invalidateQueries({ queryKey: ['communication', 'messages'] });
      toast.success(Object.keys(wording).length ? `${message.label}: saved` : `${message.label}: standard message`);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Could not save the message. Try again.'),
  });

  const facts = {
    customerName: 'Lerato',
    ticketNumber: 'A042',
    serviceName: 'Consultation',
    businessName: business.name || 'Your business',
    dateTime: 'Fri 18 Dec at 10:30',
    roomName: 'Room 3',
    staffName: 'Naledi',
    queuePosition: 3,
    etaMinutes: 20,
    amountPaid: 'R250.00',
    stepName: 'Check-up',
    trackingUrl: 'https://…',
  };
  const color = business.color || DEFAULT_BRAND_COLOR;
  const title = fillMessage(channel === 'alert' ? shown.alertTitle : shown.emailSubject, facts);
  const body = fillMessage(
    channel === 'whatsapp' ? shown.whatsapp : withoutLink(channel === 'email' ? shown.emailBody : shown.alertBody),
    facts,
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="2xl" flush>
      <DialogHeader>
        <div className="min-w-0 pr-6">
          <DialogTitle>{message.label}</DialogTitle>
          <DialogDescription>{message.hint}</DialogDescription>
        </div>
        <DialogClose />
      </DialogHeader>

      <DialogBody className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Tabs
            variant="pills"
            aria-label="Text per channel"
            value={same ? 'same' : 'different'}
            onChange={(v) => setSame(v === 'same')}
            items={[
              { id: 'same', label: 'Same text everywhere' },
              { id: 'different', label: 'Different per channel' },
            ]}
          />
          {!same && (
            <Tabs variant="underline" aria-label="Channel" value={channel} onChange={setChannel} items={CHANNELS} />
          )}
          {fields.title && (
            <Field
              label={same ? 'Title' : channel === 'email' ? 'Email subject' : 'Title'}
              hint={same ? 'The subject of the email and the first line of a phone alert.' : undefined}
            >
              <Input
                maxLength={200}
                value={words[fields.title]}
                onChange={(e) => change('title', e.target.value)}
                onSelect={remember('title')}
              />
            </Field>
          )}
          <Field
            label="Message"
            hint={
              same || channel !== 'whatsapp'
                ? 'Put *stars* around words for bold. In emails and phone alerts the ticket link at the end becomes a button or a tap.'
                : 'Put *stars* around words for bold.'
            }
          >
            <Textarea
              rows={8}
              maxLength={2000}
              value={words[fields.body]}
              onChange={(e) => change('body', e.target.value)}
              onSelect={remember('body')}
            />
          </Field>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-on-surface-variant">Add a detail</p>
            <div className="flex flex-wrap gap-1.5">
              {message.details.map((detail) => (
                <button
                  key={detail}
                  type="button"
                  onClick={() => insert(detail)}
                  className="min-h-9 cursor-pointer rounded-md border border-border bg-surface-container-low px-2.5 text-xs text-primary hover:bg-primary/10"
                >
                  {MESSAGE_DETAILS[detail]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-4 lg:col-span-5">
          <p className="text-sm font-medium text-on-surface">What the customer sees</p>
          <Tabs variant="pills" aria-label="Example for" value={channel} onChange={setChannel} items={CHANNELS} />
          {channel === 'whatsapp' && (
            <div className="rounded-xl border border-border bg-[#efeae2] p-3.5 dark:bg-zinc-900">
              <p className="max-w-[92%] whitespace-pre-wrap break-words rounded-xl rounded-tl-xs bg-white p-3 text-sm leading-relaxed text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100">
                {bold(body)}
              </p>
            </div>
          )}
          {channel === 'email' && (
            <div className="space-y-3 overflow-hidden rounded-xl border border-border border-t-4 bg-card p-4" style={{ borderTopColor: color }}>
              <p className="text-base font-semibold text-on-surface">{title.replace(/\*/g, '')}</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface-variant">
                {bold(body)}
              </p>
              <p
                className="w-fit rounded-lg px-3.5 py-2 text-sm font-semibold"
                style={{ backgroundColor: color, color: getContrastForeground(color) }}
              >
                {message.event === 'VISIT_COMPLETED_REVIEW' ? '★ 1  ★ 2  ★ 3  ★ 4  ★ 5' : message.button}
              </p>
              {message.calendarInvite && (
                <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                  <Calendar className="size-3.5" aria-hidden /> With a calendar invite
                </p>
              )}
            </div>
          )}
          {channel === 'alert' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5">
              <Bell className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-on-surface">{title.replace(/\*/g, '')}</p>
                <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap text-sm text-on-surface-variant">
                  {body.replace(/\*/g, '')}
                </p>
              </div>
            </div>
          )}
        </div>
      </DialogBody>

      <DialogFooter className="justify-between">
        <Button
          type="button"
          variant="ghost"
          disabled={save.isPending || !Object.keys(own).length}
          onClick={() => save.mutate({})}
        >
          <RotateCcw className="size-4" />
          Use the standard message
        </Button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={save.isPending}
            disabled={!shown.whatsapp.trim()}
            onClick={() => save.mutate(ownMessageWords(message, shown))}
          >
            Save message
          </Button>
        </div>
      </DialogFooter>
    </Dialog>
  );
}
