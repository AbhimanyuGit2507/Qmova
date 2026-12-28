import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALERTS, SAME_DAY_REPORT_FROM, type AlertDelivery, type AlertKind } from '@yq/shared';
import { Bell, Clock, History, Mail, MapPin, Moon } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { canAccessPath } from '@/lib/navigation';
import { useAuth } from '../AuthContext';
import { LoadProblem } from '../offline/LoadProblem';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Select,
  SelectItem,
  Spinner,
  Switch,
  buttonVariants,
} from '../ui';
import { ServicePicker } from './ServicePicker';
import { SwitchRow } from './SwitchRow';

interface RecentEmail {
  id: string;
  kind: string;
  title: string;
  status: string;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
  sendAfter: string;
}

interface AlertSettings {
  person: { id: string; name: string | null; email: string; role: string };
  alerts: { id: AlertKind; delivery: AlertDelivery }[];
  locationIds: string[];
  branches: { id: string; name: string }[];
  reportHour: number;
  quietFrom: number | null;
  quietTo: number | null;
  timezone: string;
  hasWaitLimits: boolean;
  emailBlocked: boolean;
  recent: RecentEmail[];
}

type Change = Partial<Pick<AlertSettings, 'locationIds' | 'reportHour' | 'quietFrom' | 'quietTo'>> & {
  choices?: Partial<Record<AlertKind, AlertDelivery>>;
};

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const clock = (h: number) => `${String(h).padStart(2, '0')}:00`;
const GROUPS = [...new Set(ALERTS.map((a) => a.group))];
const WAITS: AlertKind[] = ['waitTooLong', 'waitWarning'];
const STATUS: Record<string, { label: string; tone: 'success' | 'neutral' | 'danger' | 'info' }> = {
  SENT: { label: 'Sent', tone: 'success' },
  PENDING: { label: 'Waiting', tone: 'info' },
  SENDING: { label: 'Waiting', tone: 'info' },
  SKIPPED: { label: 'Not needed any more', tone: 'neutral' },
  FAILED: { label: 'Not sent', tone: 'danger' },
};

function HourSelect({ label, value, onChange }: { label: string; value: number; onChange: (h: number) => void }) {
  return (
    <Field label={label} className="w-36">
      <Select value={String(value)} onValueChange={(v) => v !== null && onChange(Number(v))}>
        {HOURS.map((h) => (
          <SelectItem key={h} value={String(h)}>
            {clock(h)}
          </SelectItem>
        ))}
      </Select>
    </Field>
  );
}

/** Which emails someone gets about the business, and when. Every choice is saved at once. */
export default function AlertsAndReports() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const leads = ['OWNER', 'ADMIN'].includes(user?.role || '');
  const [personId, setPersonId] = useState<string | null>(null);
  const other = personId && personId !== user?.id ? personId : null;
  const path = other ? `/team-alerts/people/${other}` : '/team-alerts';
  const key = ['team-alerts', other ?? 'me'];

  const { data, isLoading, isError, refetch, isFetching } = useQuery<AlertSettings | null>({
    queryKey: key,
    queryFn: () => fetchApi(path),
  });
  const { data: people } = useQuery<{ id: string; name: string | null; email: string }[] | null>({
    queryKey: ['team-alerts', 'people'],
    queryFn: () => fetchApi('/team-alerts/people'),
    enabled: leads,
  });

  const save = useMutation({
    mutationFn: (change: Change) => fetchApi<AlertSettings>(path, { method: 'PATCH', body: JSON.stringify(change) }),
    onMutate: async ({ choices, ...rest }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<AlertSettings>(key);
      if (before)
        queryClient.setQueryData<AlertSettings>(key, {
          ...before,
          ...rest,
          alerts: before.alerts.map((a) => ({ ...a, delivery: choices?.[a.id] ?? a.delivery })),
        });
      return { before };
    },
    onSuccess: () => toast.success('Saved', { id: 'alerts-saved' }),
    onError: (err: Error, _change, context) => {
      queryClient.setQueryData(key, context?.before);
      toast.error(err.message || 'Not saved. Please try again.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const example = useMutation({
    mutationFn: (kind: AlertKind) => fetchApi('/team-alerts/test', { method: 'POST', body: JSON.stringify({ kind }) }),
    onSuccess: () => {
      toast.success(`Example sent to ${data?.person.email}`);
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (isError) return <LoadProblem what="the alerts" onRetry={() => void refetch()} retrying={isFetching} />;
  if (isLoading || !data)
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );

  const on = (kind: AlertKind) => (data.alerts.find((a) => a.id === kind)?.delivery ?? 'OFF') !== 'OFF';
  const canSetLimits = canAccessPath(user, '/dashboard/settings/sla');
  const who = other ? data.person.name || data.person.email : 'you';

  return (
    <div className="space-y-6">
      {data.emailBlocked && (
        <Notice tone="danger" title={`Emails to ${data.person.email} do not arrive`}>
          An earlier email came back. Check the address, then ask support to unblock it.
        </Notice>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<Mail strokeWidth={1.75} />}
          title="Emails"
          description={
            <>
              Sent to <strong className="font-medium text-on-surface">{data.person.email}</strong>. Your changes are saved
              as you make them.
            </>
          }
          actions={
            leads && people && people.length > 1 ? (
              <Select
                value={other ?? user?.id ?? ''}
                onValueChange={(v) => setPersonId(v)}
                aria-label="Whose emails"
                className="w-full sm:w-56"
              >
                {people.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.id === user?.id ? 'You' : p.name || p.email}
                  </SelectItem>
                ))}
              </Select>
            ) : undefined
          }
        />
        <SectionCardBody className="space-y-7">
          {GROUPS.map((group) => {
            const mine = ALERTS.filter((a) => a.group === group && data.alerts.some((x) => x.id === a.id));
            if (!mine.length) return null;
            return (
              <section key={group} aria-label={group}>
                <h3 className="text-sm font-semibold text-on-surface">{group}</h3>
                <ul className="mt-1 divide-y divide-border">
                  {mine.map((a) => {
                    const delivery = data.alerts.find((x) => x.id === a.id)!.delivery;
                    const choose = (next: AlertDelivery) => save.mutate({ choices: { [a.id]: next } });
                    return (
                      <li key={a.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-on-surface">{a.label}</p>
                          <p className="mt-0.5 max-w-xl text-[0.8125rem] text-on-surface-variant">{a.description}</p>
                          {WAITS.includes(a.id) && delivery !== 'OFF' && !data.hasWaitLimits && (
                            <p className="mt-1 text-[0.8125rem] font-medium text-warning">
                              Nobody has said yet how long is too long.{' '}
                              {canSetLimits && (
                                <Link className="underline underline-offset-2" href="/dashboard/settings/sla">
                                  Set the limits
                                </Link>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                          {!other && delivery !== 'OFF' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              loading={example.isPending && example.variables === a.id}
                              disabled={example.isPending}
                              onClick={() => example.mutate(a.id)}
                              aria-label={`Send me an example of: ${a.label}`}
                            >
                              Send example
                            </Button>
                          )}
                          {a.report ? (
                            <Switch
                              aria-label={a.label}
                              checked={delivery !== 'OFF'}
                              onCheckedChange={(next) => choose(next ? 'INSTANT' : 'OFF')}
                            />
                          ) : (
                            <Select
                              value={delivery}
                              onValueChange={(v) => v && choose(v as AlertDelivery)}
                              aria-label={a.label}
                              className="w-44"
                            >
                              <SelectItem value="OFF">Off</SelectItem>
                              <SelectItem value="INSTANT">Right away</SelectItem>
                              <SelectItem value="DAILY">In a daily email</SelectItem>
                            </Select>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </SectionCardBody>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<Clock strokeWidth={1.75} />}
          title="When"
          description={`Times are in the time zone of your branch (${data.timezone.replace(/_/g, ' ')}). Alerts that come close together arrive as one email, at most every ten minutes. A long wait is never held up by other alerts.`}
        />
        <SectionCardBody className="space-y-4">
          <Field
            label="Send the daily email at"
            hint={
              data.reportHour >= SAME_DAY_REPORT_FROM
                ? 'It is about the same day.'
                : `It is about the day before. From ${clock(SAME_DAY_REPORT_FROM)} on it is about the same day.`
            }
          >
            <Select
              value={String(data.reportHour)}
              onValueChange={(v) => v !== null && save.mutate({ reportHour: Number(v) })}
              className="w-36"
            >
              {HOURS.map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {clock(h)}
                </SelectItem>
              ))}
            </Select>
          </Field>
          <SwitchRow
            label="Quiet hours"
            hint="Alerts wait until the quiet hours are over. Those that are solved by then are not sent."
            checked={data.quietFrom !== null}
            onChange={(next) => save.mutate(next ? { quietFrom: 20, quietTo: 7 } : { quietFrom: null, quietTo: null })}
          >
            <div className="flex flex-wrap items-end gap-4">
              <Moon className="mb-3 hidden size-4 text-on-surface-variant sm:block" aria-hidden />
              <HourSelect
                label="From"
                value={data.quietFrom ?? 20}
                onChange={(quietFrom) => save.mutate({ quietFrom, quietTo: data.quietTo })}
              />
              <HourSelect
                label="Until"
                value={data.quietTo ?? 7}
                onChange={(quietTo) => save.mutate({ quietFrom: data.quietFrom, quietTo })}
              />
            </div>
          </SwitchRow>
        </SectionCardBody>
      </SectionCard>

      {data.branches.length > 1 && (
        <SectionCard>
          <SectionCardHeader
            icon={<MapPin strokeWidth={1.75} />}
            title="Branches"
            description={`Leave all empty to hear about every branch ${other ? 'this person looks' : 'you look'} after.`}
          />
          <SectionCardBody>
            <ServicePicker
              label={`Only tell ${who} about`}
              services={data.branches}
              value={data.locationIds}
              onChange={(locationIds) => save.mutate({ locationIds })}
            />
          </SectionCardBody>
        </SectionCard>
      )}

      {canSetLimits && (on('waitTooLong') || on('waitWarning') || !data.hasWaitLimits) && (
        <SectionCard>
          <SectionCardHeader
            icon={<Bell strokeWidth={1.75} />}
            title="How long is too long?"
            description="The limits are for the whole team: the Service Desk, WhatsApp and these emails use the same ones."
            actions={
              <Link href="/dashboard/settings/sla" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                {data.hasWaitLimits ? 'Change the limits' : 'Set the limits'}
              </Link>
            }
          />
        </SectionCard>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<History strokeWidth={1.75} />}
          title="Last emails"
          description="The last 20, so you can see what was sent and why something was not."
        />
        <SectionCardBody className="p-0">
          {data.recent.length === 0 ? (
            <EmptyState icon={<Mail />} title="Nothing sent yet" description="Emails show up here as soon as something happens." />
          ) : (
            <ul className="divide-y divide-border">
              {data.recent.map((r) => {
                const status = STATUS[r.status] ?? STATUS.PENDING;
                return (
                  <li key={r.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm text-on-surface">{r.title}</p>
                      <p className="text-xs text-on-surface-variant">
                        {new Date(r.sentAt ?? r.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        {r.status === 'FAILED' && r.error ? `. ${r.error}` : ''}
                      </p>
                    </div>
                    <Badge tone={status.tone} size="sm" className="shrink-0">
                      {status.label}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>
    </div>
  );
}
