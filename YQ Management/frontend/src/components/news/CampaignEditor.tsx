import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NEWS_LIMITS, type NewsBlock } from '@yq/shared';
import { ArrowLeft, Check, Clock, Copy, Lightbulb, Send, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { ConfirmModal } from '../modals/ConfirmModal';
import { LoadProblem } from '../offline/LoadProblem';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  MetricTile,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '../ui';
import { AudienceFields } from './AudienceFields';
import { BlocksEditor } from './BlocksEditor';
import { CAMPAIGN_STATUS, EDITABLE, share, when, type Campaign } from './types';

type Draft = Pick<Campaign, 'name' | 'subject' | 'preheader' | 'blocks' | 'audience'>;

const pick = (c: Campaign): Draft => ({
  name: c.name,
  subject: c.subject,
  preheader: c.preheader ?? '',
  blocks: c.blocks,
  audience: c.audience,
});

/** "2026-05-01T09:00" of the clock on this device, for a date field. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

interface CampaignEditorProps {
  /** /email-news/campaigns for a business, /super-admin/email/news for ours. */
  base: string;
  id: string;
  onClose: (openInstead?: string) => void;
  bookingLink?: string;
  /** Another way to choose who gets it. */
  audience?: (value: Campaign['audience'], onChange: (next: Campaign['audience']) => void) => React.ReactNode;
}

export function CampaignEditor(props: CampaignEditorProps) {
  const { base, id, onClose } = props;
  const { data, isError, refetch, isFetching } = useQuery<Campaign | null>({
    queryKey: ['news', base, id],
    queryFn: () => fetchApi(`${base}/${id}`),
    refetchInterval: (q) => (['SENDING', 'SCHEDULED'].includes(q.state.data?.status ?? '') ? 5000 : false),
  });
  if (isError)
    return (
      <div className="space-y-4">
        <Back onClick={() => onClose()} />
        <LoadProblem what="this email" onRetry={() => void refetch()} retrying={isFetching} />
      </div>
    );
  if (!data)
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  return EDITABLE.includes(data.status) ? (
    <Editor key={data.id} {...props} saved={data} />
  ) : (
    <Results {...props} campaign={data} />
  );
}

const Back = ({ onClick }: { onClick: () => void }) => (
  <Button type="button" variant="ghost" size="sm" onClick={onClick} className="-ml-2">
    <ArrowLeft className="size-4" />
    All emails
  </Button>
);

function usePreview(base: string, id: string, version: unknown) {
  return useQuery<{ subject: string; html: string } | null>({
    queryKey: ['news', base, id, 'preview', version],
    queryFn: () => fetchApi(`${base}/${id}/preview`),
    placeholderData: (before) => before,
  });
}

function Preview({ subject, preheader, html, from }: { subject?: string; preheader?: string | null; html?: string; from?: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white">
      <div className="border-b border-border bg-surface-container-low px-4 py-3">
        {from && <p className="truncate text-xs text-on-surface-variant">{from}</p>}
        <p className="break-words text-sm font-semibold text-on-surface">{subject || 'No subject yet'}</p>
        {preheader && <p className="truncate text-xs text-on-surface-variant">{preheader}</p>}
      </div>
      {/* No scripts and no way out: the email is only looked at here. */}
      <iframe title="How the email looks" sandbox="" srcDoc={html ?? ''} className="h-[620px] w-full bg-white" />
    </div>
  );
}

function Editor({ base, id, onClose, bookingLink, audience, saved }: CampaignEditorProps & { saved: Campaign }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => pick(saved));
  const [version, setVersion] = useState(0);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const kept = useRef(JSON.stringify(pick(saved)));
  /** The same as `kept`, for drawing. */
  const [onServer, setOnServer] = useState(() => JSON.stringify(pick(saved)));
  const asText = JSON.stringify(draft);
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved');
  const running = useRef<Promise<boolean> | null>(null);
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  });

  /** Saves what is on the screen now. False when that did not work. */
  const save = async (): Promise<boolean> => {
    if (running.current) await running.current;
    const body = JSON.stringify(latest.current);
    if (body === kept.current) return true;
    setState('saving');
    running.current = fetchApi<Campaign>(`${base}/${id}`, { method: 'PATCH', body })
      .then((res) => {
        kept.current = body;
        setOnServer(body);
        queryClient.setQueryData(['news', base, id], res);
        setVersion((v) => v + 1);
        setState('saved');
        return true;
      })
      .catch((err: Error) => {
        setState('failed');
        toast.error(err.message || 'Not saved. Please try again.', { id: 'news-save' });
        return false;
      })
      .finally(() => {
        running.current = null;
      });
    return running.current;
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (asText === kept.current) return;
    const timer = setTimeout(() => void saveRef.current(), 900);
    return () => clearTimeout(timer);
  }, [asText]);
  // Leaving the page within that second must not lose the last words.
  useEffect(() => () => void saveRef.current(), []);

  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const { data: preview } = usePreview(base, id, version);
  const test = useMutation({
    mutationFn: async () => {
      if (!(await save())) throw new Error('Not saved yet. Please try again.');
      return fetchApi<{ sentTo: string }>(`${base}/${id}/test`, { method: 'POST' });
    },
    onSuccess: (res) => toast.success(`Example sent to ${res?.sentTo}`),
    onError: (err: Error) => toast.error(err.message),
  });
  const remove = useMutation({
    mutationFn: () => fetchApi(`${base}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      kept.current = JSON.stringify(latest.current);
      toast.success('Email deleted');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Back
          onClick={async () => {
            if (await save()) onClose();
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="mr-1 inline-flex items-center gap-1 text-xs text-on-surface-variant">
            {state === 'saved' && asText === onServer && <Check className="size-3.5" aria-hidden />}
            {state === 'failed' ? 'Not saved' : asText === onServer ? 'Saved' : 'Saving...'}
          </span>
          <Button type="button" variant="ghost" size="icon" aria-label="Delete this email" onClick={() => setDeleting(true)}>
            <Trash2 className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" loading={test.isPending} onClick={() => test.mutate()}>
            Send me an example
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={async () => {
              if (await save()) setSending(true);
            }}
          >
            <Send className="size-4" />
            Send
          </Button>
        </div>
      </div>

      {saved.statusReason && (
        <Notice tone={saved.status === 'REJECTED' ? 'danger' : 'warning'} title={saved.status === 'REJECTED' ? 'Please change something first' : 'This email did not go out'}>
          {saved.statusReason}
        </Notice>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="space-y-5">
          <SectionCard>
            <SectionCardHeader title="The email" />
            <SectionCardBody className="space-y-4">
              <Field label="Name" hint="Only your team sees this.">
                <Input value={draft.name} maxLength={120} onChange={(e) => change({ name: e.target.value })} />
              </Field>
              <Field label="Subject" hint={`${draft.subject.length} letters. Up to about 40 fit on a phone.`} required>
                <Input value={draft.subject} maxLength={NEWS_LIMITS.subject} onChange={(e) => change({ subject: e.target.value })} />
              </Field>
              <Field label="Second line" hint="Shown next to the subject in the inbox.">
                <Input value={draft.preheader ?? ''} maxLength={NEWS_LIMITS.preheader} onChange={(e) => change({ preheader: e.target.value })} />
              </Field>
              <BlocksEditor blocks={draft.blocks} onChange={(blocks: NewsBlock[]) => change({ blocks })} link={bookingLink ?? ''} />
            </SectionCardBody>
          </SectionCard>
          <SectionCard>
            <SectionCardHeader
              title="Who gets it"
              description={audience ? undefined : 'Only people who agreed to your news. Everyone, unless you choose here.'}
            />
            <SectionCardBody className="space-y-5">
              {audience ? (
                audience(draft.audience, (next) => change({ audience: next }))
              ) : (
                <AudienceFields value={draft.audience} onChange={(next) => change({ audience: next })} />
              )}
              <HowMany base={base} audience={draft.audience} />
            </SectionCardBody>
          </SectionCard>
        </div>

        <div className="space-y-4 xl:sticky xl:top-4">
          {saved.problems.length > 0 && (
            <Notice tone="warning" title="Before you can send it">
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {saved.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Notice>
          )}
          {saved.tips.length > 0 && (
            <Notice tone="info" icon={<Lightbulb className="size-4" />} title="Tips">
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {saved.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </Notice>
          )}
          <Preview subject={preview?.subject} preheader={draft.preheader} html={preview?.html} />
        </div>
      </div>

      {sending && <SendDialog base={base} campaign={saved} audience={draft.audience} onClose={() => setSending(false)} />}
      <ConfirmModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
        title="Delete this email?"
        description="It has not been sent. You cannot get it back."
        confirmText="Delete email"
        variant="danger"
        isLoading={remove.isPending}
      />
    </div>
  );
}

interface Count {
  people: number;
  tooMuch: number;
  left: number | null;
}

function useCount(base: string, audience: Campaign['audience']) {
  const path = base.endsWith('/campaigns') ? base.replace(/campaigns$/, 'audience') : `${base}/audience`;
  return useQuery<Count | null>({
    queryKey: ['news', base, 'audience', audience],
    queryFn: () => fetchApi(path, { method: 'POST', body: JSON.stringify({ audience }) }),
    placeholderData: (before) => before,
  });
}

const people = (n: number) => (n === 1 ? '1 person' : `${n.toLocaleString()} people`);

function HowMany({ base, audience }: { base: string; audience: Campaign['audience'] }) {
  const { data } = useCount(base, audience);
  if (!data) return null;
  return (
    <p className="rounded-lg bg-surface-container px-3.5 py-2.5 text-sm text-on-surface" aria-live="polite">
      <strong className="font-semibold">{people(data.people)}</strong> would get it now.
      {data.tooMuch > 0 && ` ${people(data.tooMuch)} got enough emails from you this week and are left out.`}
      {data.left !== null && ` You have ${data.left.toLocaleString()} emails left this month.`}
    </p>
  );
}

function SendDialog({ base, campaign, audience, onClose }: { base: string; campaign: Campaign; audience: Campaign['audience']; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: count } = useCount(base, audience);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState('');
  const [soonest] = useState(() => local(new Date(Date.now() + 10 * 60_000)));
  const launch = useMutation({
    mutationFn: () =>
      fetchApi<Campaign>(`${base}/${campaign.id}/send`, {
        method: 'POST',
        body: JSON.stringify(later ? { at: new Date(at).toISOString() } : {}),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['news', base] });
      toast.success(res?.status === 'REVIEW' ? 'Sent to us for a quick check' : later ? 'Your email is planned' : 'Your email is on its way');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const ready = campaign.problems.length === 0 && (count?.people ?? 0) > 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="md" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{ready ? `Send to ${people(count?.people ?? 0)}?` : 'Not ready yet'}</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {campaign.problems.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-on-surface">
            {campaign.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : (count?.people ?? 0) === 0 ? (
          <p className="text-sm text-on-surface">
            {count?.tooMuch
              ? 'Everyone in this group already got enough emails from you this week.'
              : 'Nobody in this group agreed to your news yet.'}
          </p>
        ) : (
          <>
            <p className="text-sm text-on-surface">
              Subject: <strong className="font-medium">{campaign.subject}</strong>
            </p>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium text-on-surface">When</legend>
              {[
                { id: false, label: 'Now' },
                { id: true, label: 'At another time' },
              ].map((o) => (
                <label key={o.label} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3.5 text-sm text-on-surface">
                  <input type="radio" name="when" className="size-4 accent-primary" checked={later === o.id} onChange={() => setLater(o.id)} />
                  {o.label}
                </label>
              ))}
            </fieldset>
            {later && (
              <Field label="Date and time" hint="In the time of this device.">
                <Input type="datetime-local" min={soonest} value={at} onChange={(e) => setAt(e.target.value)} />
              </Field>
            )}
            <p className="text-xs text-on-surface-variant">
              An email that is sent cannot be taken back. Each one has a link to stop your news.
            </p>
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {ready ? 'Not yet' : 'Back to the email'}
        </Button>
        {ready && (
          <Button type="button" loading={launch.isPending} disabled={later && !at} onClick={() => launch.mutate()}>
            {later ? <Clock className="size-4" /> : <Send className="size-4" />}
            {later ? 'Plan it' : 'Send now'}
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}

function Results({ base, id, onClose, campaign: c }: CampaignEditorProps & { campaign: Campaign }) {
  const queryClient = useQueryClient();
  const [stopping, setStopping] = useState(false);
  const { data: preview } = usePreview(base, id, 0);
  const status = CAMPAIGN_STATUS[c.status];
  const before = ['REVIEW', 'SCHEDULED'].includes(c.status);
  const going = ['SENDING', 'PAUSED'].includes(c.status);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['news', base] });
  const copy = useMutation({
    mutationFn: () => fetchApi<{ id: string }>(`${base}/${id}/copy`, { method: 'POST' }),
    onSuccess: (res) => {
      refresh();
      toast.success('Copied. Change what you like.');
      onClose(res?.id);
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const stop = useMutation({
    mutationFn: () => fetchApi(`${base}/${id}/stop`, { method: 'POST' }),
    onSuccess: () => {
      refresh();
      setStopping(false);
      toast.success(before ? 'Back to your drafts' : 'Stopped');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const s = c.stats;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Back onClick={() => onClose()} />
        <div className="flex flex-wrap gap-2">
          {before && (
            <Button type="button" variant="outline" size="sm" loading={stop.isPending} onClick={() => stop.mutate()}>
              Change it
            </Button>
          )}
          {going && (
            <Button type="button" variant="outline" size="sm" onClick={() => setStopping(true)}>
              <Square className="size-3.5" />
              Stop the rest
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" loading={copy.isPending} onClick={() => copy.mutate()}>
            <Copy className="size-4" />
            Use it again
          </Button>
        </div>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold text-on-surface">{c.name}</h2>
          <Badge tone={status?.tone}>{status?.label ?? c.status}</Badge>
        </div>
        <p className="mt-1 text-sm text-on-surface-variant">
          {c.status === 'SCHEDULED' && c.scheduledAt && (new Date(c.scheduledAt) > new Date() ? `Goes out on ${when(c.scheduledAt)}.` : 'Goes out within a minute.')}
          {c.status === 'REVIEW' && 'We look at a first email or a big list before it goes out, usually within one working day.'}
          {c.startedAt && `Started ${when(c.startedAt)}${c.finishedAt ? `, finished ${when(c.finishedAt)}` : ''}.`}
        </p>
      </div>
      {c.statusReason && <Notice tone="warning">{c.statusReason}</Notice>}
      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile label="Sent" value={s.sent.toLocaleString()} sublabel={s.waiting ? `${s.waiting.toLocaleString()} still to go` : `of ${c.recipients.toLocaleString()}`} />
          <MetricTile label="Arrived" value={share(s.delivered, s.sent) || '0'} sublabel={`${s.delivered.toLocaleString()} emails`} />
          <MetricTile label="Pressed a link" value={share(s.clicked, s.sent) || '0'} sublabel={people(s.clicked)} tone="success" />
          <MetricTile label="Stopped your news" value={share(s.stopped, s.sent) || '0'} sublabel={people(s.stopped)} />
        </div>
      )}
      {s && (
        <SectionCard>
          <SectionCardBody className="space-y-1.5 text-sm text-on-surface">
            <p>
              Opened by about {share(s.opened, s.sent) || '0%'}. Many mail programs open emails by themselves, so look at the
              links people pressed.
            </p>
            {s.bounced > 0 && <p>{people(s.bounced)} did not get it because the address does not work. We do not write to them again.</p>}
            {s.complained > 0 && <p>{people(s.complained)} marked it as spam. We do not write to them again.</p>}
            {c.notSent.map((n) => (
              <p key={n.why}>
                Not sent to {people(n.people)}
                {n.why ? `: ${n.why}` : '.'}
              </p>
            ))}
          </SectionCardBody>
        </SectionCard>
      )}
      <div className="max-w-2xl">
        <Preview subject={preview?.subject} preheader={c.preheader} html={preview?.html} />
      </div>
      <ConfirmModal
        isOpen={stopping}
        onClose={() => setStopping(false)}
        onConfirm={() => stop.mutate()}
        title="Stop the rest?"
        description={`${people(s?.sent ?? 0)} already got it. The others will not, and you cannot start it again.`}
        confirmText="Stop the rest"
        variant="danger"
        isLoading={stop.isPending}
      />
    </div>
  );
}
