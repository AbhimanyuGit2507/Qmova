import { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Building2, Check, Mail, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { CampaignEditor } from '@/components/news/CampaignEditor';
import { CampaignList } from '@/components/news/CampaignList';
import { CAMPAIGN_STATUS, share, when, type CampaignRow } from '@/components/news/types';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { SwitchRow } from '@/components/settings/SwitchRow';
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
  MetricTile,
  Notice,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Select,
  SelectItem,
  Spinner,
  Tabs,
} from '@/components/ui';
import { fetchApi } from '@/lib/api';

const BASE = '/super-admin/email';
const TABS = ['status', 'review', 'businesses', 'blocked', 'news'] as const;
type Tab = (typeof TABS)[number];

interface Record30 {
  sent: number;
  bounced: number;
  complained: number;
}

interface EmailStatus {
  platform: { paused: boolean; pausedReason: string | null; reviewTrials: boolean; quotaShare: number; configSetReady: boolean };
  account: {
    pretend: boolean;
    production: boolean;
    enabled: boolean;
    standing: string;
    perDay: number;
    usedToday: number;
    perSecond: number;
  } | null;
  checks: { keys: boolean; topic: boolean; events: boolean; domain: boolean };
  notReady: string | null;
  from: string;
  configSet: string;
  brevo: boolean;
  day: Record30;
  month: Record30;
  review: number;
  alerts: Record<string, number>;
}

/** What someone is asked for before something happens. */
interface Ask {
  title: string;
  text: string;
  button: string;
  run: (reason: string) => Promise<unknown>;
}

export default function SuperAdminEmailPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tab = TABS.find((t) => t === router.query.tab) ?? 'status';
  const email = typeof router.query.email === 'string' ? router.query.email : null;
  const go = (query: Record<string, string>) => void router.push({ pathname: router.pathname, query }, undefined, { shallow: true });
  const [ask, setAsk] = useState<Ask | null>(null);
  const { data, isError, refetch, isFetching } = useQuery<EmailStatus | null>({
    queryKey: ['sa-email', 'status'],
    queryFn: () => fetchApi(BASE),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['sa-email'] });

  return (
    <SuperAdminLayout pageTitle="Email">
      <Head>
        <title>Email | Super Admin</title>
      </Head>
      <div className="space-y-5">
        {!email && (
          <PageHeader
            title="Email"
            description="Amazon SES, news that businesses send, blocked addresses, and news from Qmova itself."
            badge={
              data &&
              (data.notReady ? (
                <Badge tone="warning">News is closed</Badge>
              ) : (
                <Badge tone="success">{data.account?.pretend ? 'Acted out, no Amazon keys' : 'News is open'}</Badge>
              ))
            }
          />
        )}
        {!email && (
          <Tabs<Tab>
            value={tab}
            onChange={(t) => go(t === 'status' ? {} : { tab: t })}
            items={[
              { id: 'status', label: 'Status' },
              { id: 'review', label: 'Emails', badge: data?.review || undefined },
              { id: 'businesses', label: 'Businesses' },
              { id: 'blocked', label: 'Blocked addresses' },
              { id: 'news', label: 'News from Qmova' },
            ]}
          />
        )}
        {tab === 'status' &&
          (isError ? (
            <LoadProblem what="the email status" onRetry={() => void refetch()} retrying={isFetching} />
          ) : data ? (
            <Status data={data} onAsk={setAsk} onDone={refresh} />
          ) : (
            <Loading />
          ))}
        {tab === 'review' && <Emails onAsk={setAsk} onDone={refresh} />}
        {tab === 'businesses' && <Businesses onAsk={setAsk} onDone={refresh} />}
        {tab === 'blocked' && <Blocked onDone={refresh} />}
        {tab === 'news' &&
          (email ? (
            <CampaignEditor
              key={email}
              base={`${BASE}/news`}
              id={email}
              bookingLink="https://qmova.yqbuddy.com"
              onClose={(next) => go({ tab: 'news', ...(next ? { email: next } : {}) })}
              audience={(value, onChange) => <PlatformAudience value={value.to ?? 'OWNERS'} onChange={(to) => onChange({ to })} />}
            />
          ) : (
            <CampaignList base={`${BASE}/news`} canCreate onOpen={(id) => go({ tab: 'news', email: id })} />
          ))}
      </div>
      {ask && <ReasonDialog ask={ask} onClose={() => setAsk(null)} onDone={refresh} />}
    </SuperAdminLayout>
  );
}

const people = (n: number) => (n === 1 ? '1 person' : `${n.toLocaleString()} people`);

const Loading = () => (
  <div className="flex justify-center py-12">
    <Spinner />
  </div>
);

function ReasonDialog({ ask, onClose, onDone }: { ask: Ask; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const run = useMutation({
    mutationFn: () => ask.run(reason.trim()),
    onSuccess: () => {
      onDone();
      toast.success('Done');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="md" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{ask.title}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate();
        }}
      >
        <DialogBody className="space-y-4">
          <p className="text-sm text-on-surface">{ask.text}</p>
          <Field label="Reason" hint="The business reads this." required>
            <Input required autoFocus minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="destructive" loading={run.isPending}>
            {ask.button}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/** Green when it holds, with what to do when it does not. */
function CheckRow({ ok, label, todo }: { ok: boolean; label: string; todo: string }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className={ok ? 'text-success' : 'text-danger'}>
        {ok ? <Check className="size-5" aria-label="Done" /> : <X className="size-5" aria-label="To do" />}
      </span>
      <div className="min-w-0 text-sm">
        <p className="font-medium text-on-surface">{label}</p>
        {!ok && <p className="text-on-surface-variant">{todo}</p>}
      </div>
    </li>
  );
}

function Status({ data, onAsk, onDone }: { data: EmailStatus; onAsk: (a: Ask) => void; onDone: () => void }) {
  const { platform, account, checks, day, month } = data;
  const patch = (body: object) => fetchApi(BASE, { method: 'PATCH', body: JSON.stringify(body) });
  const save = useMutation({
    mutationFn: patch,
    onSuccess: () => {
      onDone();
      toast.success('Saved', { id: 'sa-email' });
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const setUp = useMutation({
    mutationFn: () => fetchApi(`${BASE}/set-up`, { method: 'POST' }),
    onSuccess: () => {
      onDone();
      toast.success('Amazon is set up for news');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const pretend = account?.pretend === true;
  return (
    <div className="space-y-5">
      {data.notReady && (
        <Notice tone="warning" title="Businesses cannot send news now">
          {data.notReady} They can still collect people and write emails.
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Amazon, last 24 hours"
          value={account ? account.usedToday.toLocaleString() : 'No answer'}
          sublabel={account ? `of ${account.perDay.toLocaleString()}` : 'Emails with codes may use Brevo'}
        />
        <MetricTile label="News, last 24 hours" value={day.sent.toLocaleString()} sublabel={`${month.sent.toLocaleString()} in 30 days`} />
        <MetricTile
          label="Came back, 30 days"
          value={share(month.bounced, month.sent) || '0%'}
          sublabel="Keep it under 2%"
          tone={month.sent > 100 && month.bounced / month.sent > 0.02 ? 'danger' : 'default'}
        />
        <MetricTile
          label="Marked as spam, 30 days"
          value={month.sent ? `${((month.complained / month.sent) * 100).toFixed(2)}%` : '0%'}
          sublabel="Keep it under 0.1%"
          tone={month.sent > 100 && month.complained / month.sent > 0.001 ? 'danger' : 'default'}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <SectionCard>
          <SectionCardHeader title="Set-up at Amazon" description={`From ${data.from}, configuration set ${data.configSet}`} />
          <SectionCardBody>
            {pretend ? (
              <p className="text-sm text-on-surface">This server has no Amazon keys, so sending is only acted out. Nothing leaves it.</p>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  <CheckRow ok={checks.keys} label="Keys on the server" todo="Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and AWS_REGION on the server." />
                  <CheckRow ok={account?.production === true} label="Out of the test mode" todo="Ask Amazon for production access: SES console, Account dashboard, Request production access." />
                  <CheckRow ok={checks.domain} label="Our address for news is confirmed" todo="Add the domain as an identity in SES and put its three DKIM records in the DNS." />
                  <CheckRow ok={checks.topic} label="A topic for what becomes of emails" todo="Make an SNS topic with an HTTPS subscription to /notifications/webhooks/ses-sns and set SES_SNS_TOPIC_ARNS." />
                  <CheckRow ok={checks.events && platform.configSetReady} label="News has its own channel with reports" todo="Press the button below once the lines above are green." />
                  <CheckRow ok={account?.enabled === true && account.standing === 'HEALTHY'} label="Good standing" todo={account ? `Amazon says: ${account.standing}. Look at the reputation page in SES.` : 'Amazon does not answer.'} />
                </ul>
                <Button type="button" className="mt-4" variant={platform.configSetReady ? 'outline' : 'default'} disabled={!checks.keys || !checks.topic} loading={setUp.isPending} onClick={() => setUp.mutate()}>
                  {platform.configSetReady ? 'Set it up again' : 'Set up the channel for news'}
                </Button>
              </>
            )}
          </SectionCardBody>
        </SectionCard>

        <SectionCard>
          <SectionCardHeader title="Controls" description="These are only about news. Codes, tickets and reminders always go out." />
          <SectionCardBody className="space-y-4">
            <SwitchRow
              label="News is open for everybody"
              hint={platform.paused ? `Paused: ${platform.pausedReason}` : 'Turn it off to hold all news at once. What is on its way waits.'}
              checked={!platform.paused}
              onChange={(open) =>
                open
                  ? save.mutate({ paused: false })
                  : onAsk({
                      title: 'Pause all news?',
                      text: 'No business can send news until you open it again.',
                      button: 'Pause all news',
                      run: (pausedReason) => patch({ paused: true, pausedReason }),
                    })
              }
            />
            <SwitchRow
              label="Look at emails of trial businesses first"
              hint="Big lists from a file are always looked at."
              checked={platform.reviewTrials}
              onChange={(reviewTrials) => save.mutate({ reviewTrials })}
            />
            <Field label="Part of the Amazon limit that news may use" hint="The rest stays free for codes, tickets and reminders.">
              <Select className="w-32" value={String(platform.quotaShare)} onValueChange={(v) => v && save.mutate({ quotaShare: Number(v) })}>
                {[...new Set([30, 50, 70, 80, 90, platform.quotaShare])]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {`${n}%`}
                    </SelectItem>
                  ))}
              </Select>
            </Field>
            <p className="text-sm text-on-surface-variant">
              Alerts to teams, last 24 hours: {(data.alerts.SENT ?? 0).toLocaleString()} sent
              {data.alerts.FAILED ? `, ${data.alerts.FAILED.toLocaleString()} failed` : ''}
              {data.brevo ? '. Brevo is connected for codes, tickets and alerts.' : '.'}
            </p>
          </SectionCardBody>
        </SectionCard>
      </div>
    </div>
  );
}

interface TheirEmail extends CampaignRow {
  people: number;
  tenant: { name: string } | null;
}

function Emails({ onAsk, onDone }: { onAsk: (a: Ask) => void; onDone: () => void }) {
  const [looking, setLooking] = useState<TheirEmail | null>(null);
  const { data } = useQuery<TheirEmail[] | null>({ queryKey: ['sa-email', 'campaigns'], queryFn: () => fetchApi(`${BASE}/campaigns`) });
  const { data: preview } = useQuery<{ subject: string; html: string } | null>({
    queryKey: ['sa-email', 'preview', looking?.id],
    queryFn: () => fetchApi(`${BASE}/campaigns/${looking!.id}/preview`),
    enabled: Boolean(looking),
  });
  const post = (id: string, what: string, body: object = {}) => fetchApi(`${BASE}/campaigns/${id}/${what}`, { method: 'POST', body: JSON.stringify(body) });
  const approve = useMutation({
    mutationFn: (id: string) => post(id, 'approve'),
    onSuccess: () => {
      setLooking(null);
      onDone();
      toast.success('Approved. The business is told.');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  if (!data) return <Loading />;
  const rows = [...data].sort((a, b) => Number(b.status === 'REVIEW') - Number(a.status === 'REVIEW'));
  const askFor = (c: TheirEmail, what: 'reject' | 'stop') => {
    setLooking(null);
    onAsk({
      title: what === 'reject' ? `Send “${c.name}” back?` : `Stop “${c.name}”?`,
      text: what === 'reject' ? 'The business can change it and send it again.' : 'People who did not get it yet will not get it.',
      button: what === 'reject' ? 'Send it back' : 'Stop it',
      run: (reason) => post(c.id, what, { reason }),
    });
  };
  return (
    <SectionCard>
      <SectionCardBody className="p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<Mail />} title="No emails yet" description="What businesses send, and what waits for your look, shows up here." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-on-surface">{c.subject || c.name}</p>
                  <p className="text-xs text-on-surface-variant">
                    {c.tenant?.name}, {people(c.people)}
                    {c.startedAt ? `, ${when(c.startedAt)}` : ''}
                    {c.stats ? `. ${c.stats.sent.toLocaleString()} sent, ${c.stats.bounced} came back, ${c.stats.complained} spam` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={CAMPAIGN_STATUS[c.status]?.tone} size="sm">
                    {c.status === 'REVIEW' ? 'Waits for you' : (CAMPAIGN_STATUS[c.status]?.label ?? c.status)}
                  </Badge>
                  <Button type="button" variant="outline" size="sm" onClick={() => setLooking(c)}>
                    Look at it
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCardBody>
      {looking && (
        <Dialog open onOpenChange={(open) => !open && setLooking(null)} size="xl" flush>
          <DialogHeader onClose={() => setLooking(null)}>
            <DialogTitle>{preview?.subject ?? looking.subject}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="text-sm text-on-surface">
              {looking.tenant?.name} wants to send this to {people(looking.people)}. Check that it says who they
              are, sells nothing forbidden, and links to where it says.
            </p>
            <iframe title="How the email looks" sandbox="" srcDoc={preview?.html ?? ''} className="h-[55vh] w-full rounded-lg border border-border bg-white" />
          </DialogBody>
          <DialogFooter>
            {looking.status === 'REVIEW' && (
              <>
                <Button type="button" variant="outline" onClick={() => askFor(looking, 'reject')}>
                  Send it back
                </Button>
                <Button type="button" loading={approve.isPending} onClick={() => approve.mutate(looking.id)}>
                  <Send className="size-4" />
                  Approve
                </Button>
              </>
            )}
            {['SENDING', 'SCHEDULED', 'PAUSED'].includes(looking.status) && (
              <Button type="button" variant="destructive" onClick={() => askFor(looking, 'stop')}>
                Stop it
              </Button>
            )}
          </DialogFooter>
        </Dialog>
      )}
    </SectionCard>
  );
}

interface Business {
  id: string;
  name: string;
  status: string;
  statusReason: string | null;
  approvedAt: string | null;
  monthlyLimit: number | null;
  people: number;
  imported: number;
  sent: number;
  bounced: number;
  complained: number;
  stopped: number;
}

function Businesses({ onAsk, onDone }: { onAsk: (a: Ask) => void; onDone: () => void }) {
  const [search, setSearch] = useState('');
  const [limiting, setLimiting] = useState<Business | null>(null);
  const { data } = useQuery<Business[] | null>({
    queryKey: ['sa-email', 'businesses', search],
    queryFn: () => fetchApi(`${BASE}/businesses?search=${encodeURIComponent(search)}`),
    placeholderData: (before) => before,
  });
  const patch = (id: string, body: object) => fetchApi(`${BASE}/businesses/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  const open = useMutation({
    mutationFn: (id: string) => patch(id, { paused: false }),
    onSuccess: () => {
      onDone();
      toast.success('Open again. The business is told.');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  if (!data) return <Loading />;
  return (
    <div className="space-y-4">
      <Input type="search" aria-label="Search a business" placeholder="Search a business" className="max-w-sm" value={search} onChange={(e) => setSearch(e.target.value)} />
      <SectionCard>
        <SectionCardBody className="p-0">
          {data.length === 0 ? (
            <EmptyState icon={<Building2 />} title="No business found" description="Businesses show up once they open Email news." />
          ) : (
            <ul className="divide-y divide-border">
              {data.map((b) => (
                <li key={b.id} className="flex flex-col gap-3 px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-on-surface">
                      {b.name}
                      {b.status !== 'ACTIVE' && (
                        <Badge tone="danger" size="sm">
                          {b.status === 'PAUSED_AUTO' ? 'Paused by itself' : 'Paused by you'}
                        </Badge>
                      )}
                    </p>
                    {b.statusReason && <p className="text-xs text-danger">{b.statusReason}</p>}
                    <p className="text-xs text-on-surface-variant">
                      {people(b.people)}{b.imported ? ` (${b.imported.toLocaleString()} from lists)` : ''}. In 30 days{' '}
                      {b.sent.toLocaleString()} sent, {share(b.bounced, b.sent) || '0%'} came back, {b.complained} spam, {b.stopped} stopped.
                      {b.monthlyLimit !== null && ` Own limit: ${b.monthlyLimit.toLocaleString()} a month.`}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setLimiting(b)}>
                      Limit
                    </Button>
                    {b.status === 'ACTIVE' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onAsk({
                            title: `Pause news from ${b.name}?`,
                            text: 'Their tickets, reminders and codes still go out.',
                            button: 'Pause news',
                            run: (reason) => patch(b.id, { paused: true, reason }),
                          })
                        }
                      >
                        Pause
                      </Button>
                    ) : (
                      <Button type="button" size="sm" loading={open.isPending} onClick={() => open.mutate(b.id)}>
                        Open again
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>
      {limiting && (
        <LimitDialog
          business={limiting}
          onClose={() => setLimiting(null)}
          save={(monthlyLimit) => patch(limiting.id, { monthlyLimit })}
          onDone={onDone}
        />
      )}
    </div>
  );
}

function LimitDialog({ business, onClose, save, onDone }: { business: Business; onClose: () => void; save: (n: number | null) => Promise<unknown>; onDone: () => void }) {
  const [value, setValue] = useState(business.monthlyLimit === null ? '' : String(business.monthlyLimit));
  const run = useMutation({
    mutationFn: () => save(value.trim() ? Number(value) : null),
    onSuccess: () => {
      onDone();
      toast.success('Saved');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="sm" flush>
      <DialogHeader onClose={onClose}>
        <DialogTitle>{business.name}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run.mutate();
        }}
      >
        <DialogBody>
          <Field label="Emails with news a month" hint="Leave empty to use the number of their plan.">
            <Input type="number" min={0} max={1000000} value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={run.isPending}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

const BLOCK_REASON: Record<string, string> = {
  HARD_BOUNCE: 'Address does not work',
  MARKETING_COMPLAINT: 'Marked news as spam, still gets codes and tickets',
  COMPLAINT: 'Marked an email as spam',
};

function Blocked({ onDone }: { onDone: () => void }) {
  const [search, setSearch] = useState('');
  const { data } = useQuery<{ rows: { id: string; email: string; reason: string; createdAt: string }[]; total: number } | null>({
    queryKey: ['sa-email', 'blocked', search],
    queryFn: () => fetchApi(`${BASE}/blocked?search=${encodeURIComponent(search)}`),
    placeholderData: (before) => before,
  });
  const remove = useMutation({
    mutationFn: (email: string) => fetchApi(`${BASE}/blocked/remove`, { method: 'POST', body: JSON.stringify({ email }) }),
    onSuccess: () => {
      onDone();
      toast.success('We write to this address again');
    },
    onError: (err: Error) => toast.error(err.message),
  });
  if (!data) return <Loading />;
  return (
    <div className="space-y-4">
      <Input type="search" aria-label="Search an address" placeholder="Search an address" className="max-w-sm" value={search} onChange={(e) => setSearch(e.target.value)} />
      <SectionCard>
        <SectionCardHeader
          title={`${data.total.toLocaleString()} blocked`}
          description="Emails to these addresses came back or were called spam. Unblock one only when its owner says it works again."
        />
        <SectionCardBody className="p-0">
          {data.rows.length === 0 ? (
            <EmptyState icon={<Ban />} title="Nothing here" description={search ? 'This address is not blocked.' : 'No address is blocked.'} />
          ) : (
            <ul className="divide-y divide-border">
              {data.rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-on-surface">{r.email}</p>
                    <p className="text-xs text-on-surface-variant">
                      {BLOCK_REASON[r.reason] ?? r.reason}, {when(r.createdAt)}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" loading={remove.isPending && remove.variables === r.email} onClick={() => remove.mutate(r.email)}>
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>
    </div>
  );
}

function PlatformAudience({ value, onChange }: { value: string; onChange: (to: string) => void }) {
  const { data: plans } = useQuery<{ name: string }[] | null>({ queryKey: ['billing-plans', 'names'], queryFn: () => fetchApi('/billing/plans') });
  return (
    <Field label="Send it to" hint="People who stopped news from Qmova are always left out.">
      <Select value={value} onValueChange={(v) => v && onChange(v)} className="max-w-sm">
        <SelectItem value="OWNERS">Owners of all businesses</SelectItem>
        <SelectItem value="SUBSCRIBERS">People who signed up for our news</SelectItem>
        <SelectItem value="ALL">Both</SelectItem>
        {(plans ?? []).map((p) => (
          <SelectItem key={p.name} value={`PLAN_${p.name}`}>
            {`Owners on the ${p.name} plan`}
          </SelectItem>
        ))}
      </Select>
    </Field>
  );
}
